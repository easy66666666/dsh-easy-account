// dsh-easy-account 持久层：node:sqlite（Node 22.5+ 内置，本部署 Node 26）。
// 库文件默认 ~/.dsh/dsh-easy-account/dsh-easy-account.db，可用环境变量 DSH_EASY_ACCOUNT_DB 覆盖。
import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 }

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, SCRYPT).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  try {
    const [tag, salt, hash] = String(stored).split('$')
    if (tag !== 'scrypt') return false
    const got = crypto.scryptSync(password, salt, SCRYPT.keylen, SCRYPT)
    const want = Buffer.from(hash, 'hex')
    return got.length === want.length && crypto.timingSafeEqual(got, want)
  } catch {
    return false
  }
}

export function openDb(file) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      pass TEXT NOT NULL,
      role_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS roles(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      builtin INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS points(
      plugin TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      PRIMARY KEY(plugin, code)
    );
    CREATE TABLE IF NOT EXISTS role_access(
      role_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      level TEXT NOT NULL CHECK(level IN ('r','rw')),
      PRIMARY KEY(role_id, code)
    );
    CREATE TABLE IF NOT EXISTS sessions(
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      device_label TEXT NOT NULL DEFAULT '',
      device_kind TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      client_ip TEXT NOT NULL DEFAULT '',
      dsh_nonce TEXT NOT NULL DEFAULT '',
      authority TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS http_gates(
      prefix TEXT PRIMARY KEY,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `)
  // 存量库幂等补列（不丢 69 条历史会话）
  const columns = new Set(db.prepare('PRAGMA table_info(sessions)').all().map(c => c.name))
  for (const [name, decl] of [
    ['device_label', 'TEXT NOT NULL DEFAULT \'\''],
    ['device_kind', 'TEXT NOT NULL DEFAULT \'\''],
    ['user_agent', 'TEXT NOT NULL DEFAULT \'\''],
    ['client_ip', 'TEXT NOT NULL DEFAULT \'\''],
    ['dsh_nonce', 'TEXT NOT NULL DEFAULT \'\''],
    ['authority', 'TEXT NOT NULL DEFAULT \'\''],
  ]) {
    if (!columns.has(name)) db.exec(`ALTER TABLE sessions ADD COLUMN ${name} ${decl}`)
  }
  return db
}

export class Db {
  constructor(file) {
    this.raw = openDb(file)
  }

  static defaultFile() {
    return process.env.DSH_EASY_ACCOUNT_DB
      || path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'dsh-easy-account', 'dsh-easy-account.db')
  }

  ensure(bootstrap) {
    const { username, password, warn } = bootstrap
    const now = Date.now()
    const roles = this.raw.prepare('SELECT COUNT(*) AS n FROM roles').get().n
    if (roles === 0) {
      const info = this.raw.prepare('INSERT INTO roles(name, description, builtin) VALUES(?,?,1)')
        .run('超级管理员', '内置角色：拥有全部资源点的读写权限（含 ALL 总开关）')
      this.raw.prepare(`INSERT INTO role_access(role_id, code, level) VALUES(?, '*', 'rw')`).run(info.lastInsertRowid)
      this.raw.prepare('INSERT INTO roles(name, description, builtin) VALUES(?,?,1)')
        .run('普通用户', '内置角色：默认无任何管理权限，由管理员按资源点授权')
    }
    const users = this.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n
    if (users === 0) {
      const superId = this.raw.prepare(`SELECT id FROM roles WHERE name = '超级管理员'`).get().id
      this.raw.prepare('INSERT INTO users(username, pass, role_id, created_at) VALUES(?,?,?,?)')
        .run(username, hashPassword(password), superId, now)
      if (warn) warn(bootstrap.generated
        ? 'dsh-easy-account: 已创建初始管理员（一次性随机密码，全库仅本条日志出现；登录后请到 设置→访问控制 改密）'
        : `dsh-easy-account: 已创建初始管理员 "${username}"（密码来自 DSH_EASY_ACCOUNT_ADMIN_PASSWORD），请尽快登录修改`)
    }
  }

  // ---- sessions ----
  createSession(userId, ttlMs, meta = {}) {
    const token = crypto.randomBytes(32).toString('hex')
    const now = Date.now()
    this.raw.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now)
    this.raw.prepare(`INSERT INTO sessions(
      token_hash, user_id, created_at, expires_at,
      device_label, device_kind, user_agent, client_ip, dsh_nonce, authority
    ) VALUES(?,?,?,?,?,?,?,?,?,?)`).run(
      sha256(token), userId, now, now + ttlMs,
      String(meta.deviceLabel || '').slice(0, 200),
      String(meta.deviceKind || '').slice(0, 32),
      String(meta.userAgent || '').slice(0, 512),
      String(meta.clientIp || '').slice(0, 128),
      String(meta.dshNonce || '').slice(0, 128),
      String(meta.authority || '').slice(0, 256),
    )
    return token
  }

  dropSession(token) {
    this.raw.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(String(token || '')))
  }

  dropSessionByHash(hash) {
    this.raw.prepare('DELETE FROM sessions WHERE token_hash = ?').run(String(hash || ''))
  }

  /** 会话列表（登录设备视图）；userId 给定时只返回该用户的会话。 */
  listSessions(userId = null) {
    const rows = userId == null
      ? this.raw.prepare(`SELECT s.*, u.username FROM sessions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC`).all()
      : this.raw.prepare(`SELECT s.*, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.user_id = ? ORDER BY s.created_at DESC`).all(userId)
    return rows.map(r => ({
      id: r.token_hash,
      userId: r.user_id,
      username: r.username,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      deviceLabel: r.device_label || '未知设备',
      deviceKind: r.device_kind || '',
      userAgent: r.user_agent || '',
      clientIp: r.client_ip || '',
      dshNonce: r.dsh_nonce || '',
      authority: r.authority || '',
    }))
  }

  // 命中则返回 { id, username, roleId }，否则 null。
  userByToken(token) {
    if (!token) return null
    const row = this.raw.prepare(`
      SELECT u.id, u.username, u.role_id AS roleId, s.expires_at AS expiresAt
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`).get(sha256(String(token)))
    if (!row) return null
    if (row.expiresAt < Date.now()) {
      this.dropSession(token)
      return null
    }
    return { id: row.id, username: row.username, roleId: row.roleId }
  }

  // ---- roles ----
  listRoles() {
    return this.raw.prepare('SELECT id, name, description, builtin FROM roles ORDER BY id').all()
  }

  getRole(id) {
    return this.raw.prepare('SELECT id, name, description, builtin FROM roles WHERE id = ?').get(Number(id)) || null
  }

  createRole(name, description) {
    try {
      const info = this.raw.prepare('INSERT INTO roles(name, description, builtin) VALUES(?,?,0)')
        .run(String(name), String(description || ''))
      return { id: Number(info.lastInsertRowid) }
    } catch {
      return { error: '角色名已存在' }
    }
  }

  updateRole(id, { name, description }) {
    const role = this.getRole(id)
    if (!role) return { error: '角色不存在' }
    try {
      this.raw.prepare('UPDATE roles SET name = ?, description = ? WHERE id = ?')
        .run(name == null ? role.name : String(name), description == null ? role.description : String(description), role.id)
      return { ok: true }
    } catch {
      return { error: '角色名已存在' }
    }
  }

  deleteRole(id) {
    const role = this.getRole(id)
    if (!role) return { error: '角色不存在' }
    if (role.builtin) return { error: '内置角色不可删除' }
    const used = this.raw.prepare('SELECT COUNT(*) AS n FROM users WHERE role_id = ?').get(role.id).n
    if (used > 0) return { error: `仍有 ${used} 个用户属于该角色` }
    this.raw.prepare('DELETE FROM role_access WHERE role_id = ?').run(role.id)
    this.raw.prepare('DELETE FROM roles WHERE id = ?').run(role.id)
    return { ok: true }
  }

  // ---- access ----
  getAccess(roleId) {
    const out = {}
    for (const row of this.raw.prepare('SELECT code, level FROM role_access WHERE role_id = ?').all(Number(roleId))) {
      out[row.code] = row.level
    }
    return out
  }

  // access: { code: 'r' | 'rw' | null }；null/undefined 表示移除该项。
  setAccess(roleId, access) {
    const role = this.getRole(roleId)
    if (!role) return { error: '角色不存在' }
    this.raw.exec('BEGIN')
    try {
      const del = this.raw.prepare('DELETE FROM role_access WHERE role_id = ? AND code = ?')
      const put = this.raw.prepare('INSERT OR REPLACE INTO role_access(role_id, code, level) VALUES(?,?,?)')
      for (const [code, level] of Object.entries(access || {})) {
        if (level === 'r' || level === 'rw') put.run(role.id, String(code), level)
        else del.run(role.id, String(code))
      }
      this.raw.exec('COMMIT')
      return { ok: true }
    } catch (e) {
      this.raw.exec('ROLLBACK')
      return { error: String(e && e.message || e) }
    }
  }

  // ---- points ----
  registerPoints(plugin, points) {
    const put = this.raw.prepare(
      `INSERT INTO points(plugin, code, name, description) VALUES(?,?,?,?)
       ON CONFLICT(plugin, code) DO UPDATE SET name = excluded.name, description = excluded.description`)
    for (const p of points || []) {
      if (p && p.code) put.run(String(plugin), String(p.code), String(p.name || p.code), String(p.description || ''))
    }
  }

  listPoints() {
    return this.raw.prepare('SELECT plugin, code, name, description FROM points ORDER BY plugin, code').all()
  }

  // ---- http gates（受管 HTTP 路径前缀 → 资源点 http:<prefix>）----
  listGates() {
    return this.raw.prepare('SELECT prefix, note, created_at AS createdAt FROM http_gates ORDER BY prefix').all()
  }

  upsertGate(prefix, note) {
    this.raw.prepare(
      `INSERT INTO http_gates(prefix, note, created_at) VALUES(?,?,?)
       ON CONFLICT(prefix) DO UPDATE SET note = excluded.note`)
      .run(String(prefix), String(note || ''), Date.now())
    return { ok: true }
  }

  deleteGate(prefix) {
    const info = this.raw.prepare('DELETE FROM http_gates WHERE prefix = ?').run(String(prefix))
    return info.changes > 0 ? { ok: true } : { error: '该前缀未登记' }
  }

  // ---- users ----
  listUsers() {
    return this.raw.prepare(`
      SELECT u.id, u.username, u.role_id AS roleId, r.name AS roleName, u.created_at AS createdAt
      FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.id`).all()
  }

  findUser(username) {
    return this.raw.prepare('SELECT id, username, pass, role_id AS roleId FROM users WHERE username = ?')
      .get(String(username)) || null
  }

  getUser(id) {
    return this.raw.prepare('SELECT id, username, role_id AS roleId FROM users WHERE id = ?').get(Number(id)) || null
  }

  createUser(username, password, roleId) {
    if (!this.getRole(roleId)) return { error: '角色不存在' }
    try {
      const info = this.raw.prepare('INSERT INTO users(username, pass, role_id, created_at) VALUES(?,?,?,?)')
        .run(String(username), hashPassword(String(password)), Number(roleId), Date.now())
      return { id: Number(info.lastInsertRowid) }
    } catch {
      return { error: '用户名已存在或非法' }
    }
  }

  updateUser(id, { password, roleId }) {
    const user = this.getUser(id)
    if (!user) return { error: '用户不存在' }
    if (roleId != null && !this.getRole(roleId)) return { error: '角色不存在' }
    this.raw.prepare('UPDATE users SET pass = ?, role_id = ? WHERE id = ?')
      .run(password == null ? this.raw.prepare('SELECT pass FROM users WHERE id = ?').get(user.id).pass : hashPassword(String(password)),
        roleId == null ? user.roleId : Number(roleId), user.id)
    return { ok: true }
  }

  setPassword(id, password) {
    const user = this.getUser(id)
    if (!user) return { error: '用户不存在' }
    this.raw.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(String(password)), user.id)
    this.raw.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id)
    return { ok: true }
  }

  deleteUser(id) {
    const user = this.getUser(id)
    if (!user) return { error: '用户不存在' }
    this.raw.prepare('DELETE FROM role_access WHERE 0').run()
    this.raw.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id)
    this.raw.prepare('DELETE FROM users WHERE id = ?').run(user.id)
    return { ok: true }
  }

  countAdmins() {
    // "管理员" = 对 dsh-easy-account.admin 有任意级别访问（含 ALL 通配）的角色下的用户数。
    return this.raw.prepare(`
      SELECT COUNT(*) AS n FROM users u JOIN role_access a ON a.role_id = u.role_id
      WHERE a.code IN ('dsh-easy-account.admin', '*')`).get().n
  }
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex')
}
