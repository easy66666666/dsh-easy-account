// easy-remote-machines 持久层：机器登记表 + 用户绑定表 + 托管 ssh_config。
//
// 机器行的唯一落点：
//   1) sqlite（执法闸与页面用它裁决 handle↔用户↔root）；
//   2) 托管 ssh_config 文件（~/.ssh/easy-remote-machines.conf）。官方
//      environment-ssh-config 提供方 watch 用户 ssh 配置与其 Include 文件，
//      文件变即再发现并注册/注销环境——页面增删机器因此不用重启宿主。
//      我们在 ~/.ssh/config 里注入一条幂等 Include 行（OpenSSH 用户配置的
//      相对 Include 按 ~/.ssh 解析，官方发现器同口径）。
//
// handle 命名：官方提供方默认 handlePrefix='ssh-'，环境句柄即 `ssh-<别名>`
// （源码核实 @deepseek-ai/dsh-environment-ssh-config 0.2.3-alpha.4）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// 路径可用环境变量覆盖（冒烟测试指向临时目录，不碰真实 ~/.ssh）
const DIR = process.env.EASY_REMOTE_DIR || path.join(os.homedir(), '.dsh', 'easy-remote-machines')
const SSH_FILE = process.env.EASY_REMOTE_SSH_FILE || path.join(os.homedir(), '.ssh', 'easy-remote-machines.conf')
const SSH_CONFIG = process.env.EASY_REMOTE_SSH_CONFIG || path.join(os.homedir(), '.ssh', 'config')
const SSH_INCLUDE_LINE = 'Include easy-remote-machines.conf'
const ALIAS_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const HANDLE_PREFIX = 'ssh-'

export function handleOf(alias) { return HANDLE_PREFIX + alias }
export function assertAlias(alias) {
  if (typeof alias !== 'string' || !ALIAS_RE.test(alias)) {
    throw new Error('别名只能含字母/数字/._- 且以字母数字开头（ssh Host 别名口径）')
  }
  return alias
}
export function assertAbs(p, label = '路径') {
  if (typeof p !== 'string' || !p.startsWith('/') || p.includes('\n')) throw new Error(`${label}必须是绝对路径`)
  return path.posix.normalize(p)
}

export class Store {
  constructor() {
    fs.mkdirSync(DIR, { recursive: true })
    this.db = new DatabaseSync(path.join(DIR, 'easy-remote-machines.db'))
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS machines(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        alias TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL DEFAULT '',
        host_name TEXT NOT NULL, ssh_user TEXT NOT NULL DEFAULT '',
        port INTEGER NOT NULL DEFAULT 22, identity_file TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS bindings(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL, machine_id INTEGER NOT NULL,
        root_path TEXT NOT NULL, UNIQUE(user_id, machine_id)
      );
      CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `)
  }

  // ---- 总开关（远程执行环境是否对非管理员开放）----
  isEnabled() {
    const row = this.db.prepare(`SELECT value FROM settings WHERE key='enabled'`).get()
    return !row || row.value === '1'
  }
  setEnabled(on) {
    this.db.prepare(`INSERT INTO settings(key,value) VALUES('enabled',?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(on ? '1' : '0')
  }

  // ---- 机器 ----
  listMachines() {
    return this.db.prepare(`SELECT * FROM machines ORDER BY alias`).all()
  }
  machine(id) { return this.db.prepare(`SELECT * FROM machines WHERE id=?`).get(Number(id)) || null }
  saveMachine(row) {
    const alias = assertAlias(row.alias)
    const hostName = String(row.hostName || '').trim()
    if (!hostName || hostName.startsWith('-') || /[\s\r\n]/.test(hostName)) throw new Error('主机地址不合法')
    const displayName = String(row.displayName || alias).trim() || alias
    const sshUser = String(row.sshUser || '').trim()
    if (sshUser && /[\s\r\n]/.test(sshUser)) throw new Error('远端账号不合法')
    const port = Number(row.port || 22)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('端口不合法')
    const identityFile = String(row.identityFile || '').trim()
    if (identityFile && !identityFile.startsWith('~') && !identityFile.startsWith('/')) throw new Error('私钥路径必须是绝对路径或 ~ 开头')
    const note = String(row.note || '').replace(/[\r\n]+/g, ' ').slice(0, 200)
    const enabled = row.enabled === false ? 0 : 1
    if (row.id != null) {
      const id = Number(row.id)
      if (!this.machine(id)) throw new Error('机器不存在')
      const clash = this.db.prepare(`SELECT id FROM machines WHERE alias=? AND id!=?`).get(alias, id)
      if (clash) throw new Error(`别名已被其他机器占用：${alias}`)
      this.db.prepare(`UPDATE machines SET alias=?,display_name=?,host_name=?,ssh_user=?,port=?,identity_file=?,note=?,enabled=? WHERE id=?`)
        .run(alias, displayName, hostName, sshUser, port, identityFile, note, enabled, id)
      this.renderSshConfig()
      return this.machine(id)
    }
    const dup = this.db.prepare(`SELECT id FROM machines WHERE alias=?`).get(alias)
    if (dup) throw new Error(`别名已存在：${alias}`)
    const r = this.db.prepare(`INSERT INTO machines(alias,display_name,host_name,ssh_user,port,identity_file,note,enabled) VALUES(?,?,?,?,?,?,?,?)`)
      .run(alias, displayName, hostName, sshUser, port, identityFile, note, enabled)
    this.renderSshConfig()
    return this.machine(r.lastInsertRowid)
  }
  deleteMachine(id) {
    this.db.prepare(`DELETE FROM bindings WHERE machine_id=?`).run(Number(id))
    this.db.prepare(`DELETE FROM machines WHERE id=?`).run(Number(id))
    this.renderSshConfig()
  }

  // ---- 用户绑定（多对多：一台机器可绑多人，各配各的 root；一个用户可绑多台）----
  listBindings() {
    return this.db.prepare(`
      SELECT b.id, b.user_id AS userId, b.machine_id AS machineId, b.root_path AS rootPath,
             m.alias, m.display_name AS displayName, m.enabled
      FROM bindings b JOIN machines m ON m.id=b.machine_id ORDER BY b.id`).all()
  }
  bindingsForUser(userId) {
    return this.db.prepare(`
      SELECT b.user_id AS userId, b.machine_id AS machineId, b.root_path AS rootPath,
             m.alias, m.display_name AS displayName, m.enabled
      FROM bindings b JOIN machines m ON m.id=b.machine_id WHERE b.user_id=?`).all(Number(userId))
      .map(b => ({ ...b, handle: handleOf(b.alias) }))
  }
  saveBinding({ userId, machineId, rootPath }) {
    const machine = this.machine(machineId)
    if (!machine) throw new Error('机器不存在')
    const root = assertAbs(rootPath, '绑定目录')
    const u = Number(userId)
    if (!Number.isInteger(u)) throw new Error('用户不合法')
    this.db.prepare(`INSERT INTO bindings(user_id,machine_id,root_path) VALUES(?,?,?)
      ON CONFLICT(user_id,machine_id) DO UPDATE SET root_path=excluded.root_path`).run(u, machine.id, root)
  }
  deleteBinding(id) { this.db.prepare(`DELETE FROM bindings WHERE id=?`).run(Number(id)) }
  removeUser(userId) { this.db.prepare(`DELETE FROM bindings WHERE user_id=?`).run(Number(userId)) }

  // ---- 托管 ssh_config ----
  // 每台机器渲染成一个 Host 块；文件由本插件全量重写，勿手改。
  renderSshConfig() {
    const machines = this.db.prepare(`SELECT * FROM machines WHERE enabled=1 ORDER BY alias`).all()
    const blocks = machines.map(m => {
      const lines = [`Host ${m.alias}`, `  HostName ${m.host_name}`]
      if (m.port && m.port !== 22) lines.push(`  Port ${m.port}`)
      if (m.ssh_user) lines.push(`  User ${m.ssh_user}`)
      if (m.identity_file) lines.push(`  IdentityFile ${m.identity_file}`)
      return lines.join('\n')
    })
    const body = `# easy-remote-machines 自动维护，勿手改：页面增删机器会整体重写本文件。\n${blocks.join('\n\n')}\n`
    fs.mkdirSync(path.dirname(SSH_FILE), { recursive: true, mode: 0o700 })
    fs.writeFileSync(SSH_FILE, body, { mode: 0o600 })
    // ~/.ssh/config 注入幂等 Include（缺失才追加，从不删除用户内容）
    const cfgPath = SSH_CONFIG
    let cfg = ''
    try { cfg = fs.readFileSync(cfgPath, 'utf8') } catch { /* 允许不存在 */ }
    if (!cfg.split('\n').some(l => l.trim() === SSH_INCLUDE_LINE)) {
      const prefix = cfg && !cfg.endsWith('\n') ? '\n' : ''
      const injectText = `${prefix}\n# easy-remote-machines 注入（远程执行环境的机器清单）\n${SSH_INCLUDE_LINE}\n`
      if (!cfg) fs.mkdirSync(path.dirname(cfgPath), { recursive: true, mode: 0o700 })
      fs.appendFileSync(cfgPath, injectText, { mode: 0o600 })
    }
    return SSH_FILE
  }
}
