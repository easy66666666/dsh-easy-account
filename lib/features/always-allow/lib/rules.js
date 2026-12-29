// easy-always-allow 规则库：「谁总是允许哪个工具」的持久化真相。
//
// 官方审批（docs/subsystems/approval.zh.md）只有一次性词表 allowed-once，
// "总是"没有官方落点——本文件就是那个落点：JSON 落盘（~/.dsh/easy-always-allow/
// rules.json，EASY_AA_DB 可覆盖）。规则分两档（scope）：
//   - 'workspace'：仅在该工作区（按路径前缀认定）生效——默认档，爆炸半径=项目；
//     规则的 ns 记工作区属主（对谁生效），owner 记创建人（可能不同，如管理员）。
//   - 'user'：该账户处处生效——显式的便捷档/会话归属认不出时的兜底。
// 账户命名空间 = dsh-easy-account 用户名；无 dsh-easy-account 时统一记 '_'（单机全局）。
// 工作区档以 wsPath 为身份（同目录重建工作区，信任延续；这也是与 Claude Code
// 项目级配置一致的口径）。旧库无 scope 字段，载入时视作 'user'。
// 本模块纯逻辑可单测，不碰 cordis / rbac。
import fs from 'node:fs'
import path from 'node:path'

const TOOL_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/

export class AlwaysAllowStore {
  constructor(file) {
    this.file = file
    this.rows = []
    this._seq = 0
    this._load()
  }

  static defaultFile() {
    if (process.env.EASY_AA_DB) return process.env.EASY_AA_DB
    const home = process.env.HOME || process.env.USERPROFILE || '.'
    const base = process.env.DSH_HOME || path.join(home, '.dsh')
    return path.join(base, 'easy-always-allow', 'rules.json')
  }

  _load() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this.rows = Array.isArray(data.rules) ? data.rules : []
      this._seq = this.rows.reduce((m, r) => Math.max(m, r.id), 0)
      let migrated = false
      for (const r of this.rows) {
        if (r.scope !== 'workspace' && r.scope !== 'user') { r.scope = 'user'; migrated = true }
      }
      if (migrated) this._save() // 旧库一次性补齐 scope
    } catch {
      this.rows = []
    }
  }

  _save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify({ rules: this.rows }, null, 2))
    fs.renameSync(tmp, this.file)
  }

  listAll() { return this.rows.slice() }

  listFor(ns) { return this.rows.filter(r => r.ns === ns) }

  // 命中判定：该账户（在其工作区内时带上工作区档）是否总是允许该工具。
  // wsPath 为该会话归属工作区的路径（认不出传 null，则只认账户档）。
  matches(ns, toolName, wsPath) {
    if (ns == null || !toolName) return false
    return this.rows.some(r => r.tool === toolName && r.ns === ns
      && (r.scope === 'workspace' ? Boolean(wsPath) && r.wsPath === wsPath : true))
  }

  // scope：{scope:'workspace', wsPath, wsName?} 或 {scope:'user'}（缺省=user）。
  // 幂等：同档同目标重复 add 返回原行。
  add(ns, tool, ownerName, scope) {
    const clean = String(tool || '').trim()
    if (!TOOL_RE.test(clean)) return { error: '工具名只允许字母/数字/._:-，1-128 位，以字母数字开头' }
    const ws = scope && scope.scope === 'workspace' && scope.wsPath ? scope : null
    const kind = ws ? 'workspace' : 'user'
    const existing = this.rows.find(r => r.tool === clean && r.ns === ns
      && (ws ? r.scope === 'workspace' && r.wsPath === ws.wsPath : r.scope !== 'workspace'))
    if (existing) return existing
    const row = {
      id: ++this._seq, ns, tool: clean, owner: String(ownerName || ns),
      scope: kind, createdAt: Date.now(),
    }
    if (ws) {
      row.wsPath = ws.wsPath
      if (ws.wsName) row.wsName = String(ws.wsName)
    }
    this.rows.push(row)
    this._save()
    return row
  }

  remove(id) {
    const row = this.rows.find(r => r.id === Number(id))
    if (!row) return { error: '规则不存在' }
    this.rows = this.rows.filter(r => r.id !== row.id)
    this._save()
    return { ok: true, removed: row }
  }

  // 账户被删：清掉其规则（两档都挂 ns 下，一并清；库外无残留）。
  dropNs(ns) {
    const before = this.rows.length
    this.rows = this.rows.filter(r => r.ns !== ns)
    if (this.rows.length !== before) this._save()
  }
}

// 新增规则的裁决（纯逻辑，可单测）：
//   普通用户只能建工作区档（「在此工作区总是允许」），禁止账户档（「到处允许」）；
//   工作区内 edit/bash 照常可审批、可用工作区档，爆炸半径仅限本人工作区。
// 管理员不受限；单机自用（无 rbac）isAdmin=true。
// ownerOf(sessionId) → { ns, wsPath?, wsName? } | null，认不出返回 null。
export function decideAlwaysAllowAdd({ ns, isAdmin = false, body = {}, ownerOf = () => null }) {
  const subject = { ns, owner: ns }
  const wantsUser = body.scope === 'user' || typeof body.sessionId !== 'string' || !body.sessionId
  if (!isAdmin && wantsUser) {
    return { ok: false, code: 403, error: '普通用户不能设置「总是全局允许」，请在工作区内选择「在此工作区总是允许」' }
  }
  if (wantsUser) return { ok: true, scope: null, subject }
  const m = ownerOf(body.sessionId)
  if (!m) {
    if (!isAdmin) {
      return { ok: false, code: 403, error: '认不出会话所属工作区，请在工作区内选择「在此工作区总是允许」' }
    }
    return { ok: true, scope: null, subject }
  }
  if (m.ns !== ns && !isAdmin) return { ok: false, code: 403, error: '这不是你的会话' }
  subject.ns = m.ns // 工作区档挂会话属主名下（对谁生效），owner 记创建人
  subject.owner = ns
  if (!m.wsPath) {
    if (!isAdmin) {
      return { ok: false, code: 403, error: '认不出会话所属工作区，请在工作区内选择「在此工作区总是允许」' }
    }
    return { ok: true, scope: null, subject }
  }
  return { ok: true, scope: { scope: 'workspace', wsPath: m.wsPath, wsName: m.wsName }, subject }
}
