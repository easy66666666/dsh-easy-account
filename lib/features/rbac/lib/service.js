// dsh-easy-account 服务单例：server 半侧在 apply 里 _attach 完成接线；
// 其他插件 `import { rbac } from '@easy66666666/dsh-easy-account'` 使用公开方法：
//   rbac.registerPoints(plugin, points)          登记本插件纳管的资源点（幂等 upsert）
//   rbac.userFrom(req)                           从 node http req 的 cookie 解析当前用户
//   rbac.can(user, code, level = 'read')         权限判定（'rw' ≥ 'write' ≥ 'r'/'read'；'*' 通配 ALL）
//   rbac.isAdmin(user)                           是否管理员（有 '*' 或 dsh-easy-account.admin 写权限）
//   rbac.onUserCreated(cb)                         新建用户时回调 (user)——资源属主初始化挂这里
//   rbac.onUserDeleted(cb)                         用户被删除时回调 (userId)——资源属主清理挂这里
import fs from 'node:fs'
import crypto from 'node:crypto'
import { Db, verifyPassword } from './db.js'

export const rbac = {
  db: null,
  _onUserChanged: null,
  _userCreatedCbs: [],
  _userDeletedCbs: [],
  _pending: [],

  _attach(ctx, log) {
    const file = Db.defaultFile()
    requireDir(file)
    this.db = new Db(file)
    // 初始管理员：用户名默认 admin；密码只认 DSH_EASY_ACCOUNT_ADMIN_PASSWORD。
    // 未配置则一次性随机生成并打印在日志（仅首次建库这一刻），杜绝 admin123
    // 这类人人可猜的公开默认口令。已有库不受影响（ensure 只认空库）。
    const username = process.env.DSH_EASY_ACCOUNT_ADMIN_USER || 'admin'
    let password = process.env.DSH_EASY_ACCOUNT_ADMIN_PASSWORD || ''
    const generated = !password
    if (generated) password = crypto.randomBytes(12).toString('base64url')
    this.db.ensure({
      username,
      password,
      generated,
      warn: message => log(generated ? `${message}：${password}` : message),
    })
    for (const [plugin, points] of this._pending.splice(0)) this.db.registerPoints(plugin, points)
    log(`dsh-easy-account sqlite: ${file}`)
  },

  _guard() {
    if (!this.db) throw new Error('dsh-easy-account 未挂载（dsh-easy-account bundle 未启用？）')
    return this.db
  },

  // ---- 公开契约 ----
  // 允许在 dsh-easy-account 之前调用：登记会排队，挂载时统一落库。
  registerPoints(plugin, points) {
    if (this.db) this.db.registerPoints(String(plugin), points)
    else this._pending.push([String(plugin), points])
  },

  userFrom(req) {
    return this.db ? this._userByToken(readEasyCookie(req)) : null
  },

  can(user, code, level = 'read') {
    if (!user || !this.db) return false
    const access = this._access(user.roleId)
    const have = access['*'] || access[String(code)]
    if (!have) return false
    return level === 'write' || level === 'rw' ? have === 'rw' : true
  },

  // 管理员 = 对 dsh-easy-account.admin 有写权限（含 '*' 通配）。口径与 HTTP 管理闸一致。
  isAdmin(user) {
    return this.can(user, 'dsh-easy-account.admin', 'write')
  },

  // 用户创建事件（多订阅）：新建账户当场开通资源属主（如默认工作区）。
  onUserCreated(cb) {
    this._userCreatedCbs.push(cb)
    return () => {
      const i = this._userCreatedCbs.indexOf(cb)
      if (i >= 0) this._userCreatedCbs.splice(i, 1)
    }
  },

  // 用户删除事件（多订阅；内部 HTTP 层的失效逻辑另走 _onUserChanged）。
  onUserDeleted(cb) {
    this._userDeletedCbs.push(cb)
    return () => {
      const i = this._userDeletedCbs.indexOf(cb)
      if (i >= 0) this._userDeletedCbs.splice(i, 1)
    }
  },

  // 用户名 → 用户（无 I/O 之外的解析；审批闸按会话属主反查用）。账户不存在返回 null。
  userByName(username) {
    if (!this.db) return null
    const row = this.db.findUser(String(username || ''))
    return row ? { id: row.id, username: row.username, roleId: row.roleId, role: roleName(this.db, row.roleId) } : null
  },

  // ---- 内部（HTTP 层使用，下划线开头）----
  _userByToken(token) {
    const row = this._guard().userByToken(token)
    return row ? { id: row.id, username: row.username, roleId: row.roleId, role: roleName(this.db, row.roleId) } : null
  },
  _createSession(userId, ttlMs, meta) { return this._guard().createSession(userId, ttlMs, meta) },
  _dropSession(token) { this._guard().dropSession(token) },
  _dropSessionByHash(hash) { this._guard().dropSessionByHash(hash) },
  _listSessions(userId) { return this._guard().listSessions(userId) },
  _verify(username, password) {
    const row = this._guard().findUser(username)
    if (!row || !verifyPassword(password, row.pass)) return null
    return { id: row.id, username: row.username, roleId: row.roleId }
  },
  _access(roleId) { return this._guard().getAccess(roleId) },
  _profile(user) {
    const db = this._guard()
    const role = db.getRole(user.roleId)
    const access = db.getAccess(user.roleId)
    return {
      user: { id: user.id, username: user.username },
      role: role && { id: role.id, name: role.name },
      access,
      isAdmin: !!(access['*'] || access['dsh-easy-account.admin']),
    }
  },
  _listUsers() { return this._guard().listUsers() },
  _updateUser(id, body) { return this._guard().updateUser(id, { password: body.password, roleId: body.roleId }) },
  _isAdminUser(user) {
    const access = this._guard().getAccess(user.roleId)
    return !!(access['*'] || access['dsh-easy-account.admin'])
  },

  // ---- 直通 db 的管理操作 ----
  listRoles() { return this._guard().listRoles() },
  createRole(name, description) { return this._guard().createRole(name, description) },
  updateRole(id, body) { return this._guard().updateRole(id, body) },
  deleteRole(id) { return this._guard().deleteRole(id) },
  listPoints() { return this._guard().listPoints() },
  setAccess(roleId, access) { return this._guard().setAccess(roleId, access) },

  // ---- http gates：前缀合法性 / 资源点编码 / 最长前缀匹配 ----
  listGates() { return this._guard().listGates() },
  upsertGate(prefix, note) { return this._guard().upsertGate(prefix, note) },
  deleteGate(prefix) { return this._guard().deleteGate(prefix) },
  // 前缀 → 纳管资源点 code；授权/撤权都走既有角色授权（'*' 通配角色天然放行，不会自锁）。
  gatePointCode(prefix) { return `http:${prefix}` },
  // 登记前缀的合法性。拒绝：非站内路径、'/'（整站闸归登录门，防误操作自锁）、
  // '/dsh-easy-account'（会锁死权限控制台自身）、含空白/反斜杠/'..'、超长。
  validGatePrefix(value) {
    const s = String(value == null ? '' : value).trim()
    if (!s.startsWith('/') || s.startsWith('//') || s.includes('..') || s.includes('\\')) return null
    if (/\s/.test(s) || s.length > 128) return null
    if (s === '/' || s === '/dsh-easy-account' || s.startsWith('/dsh-easy-account/')) return null
    return s
  },
  // gates: [{prefix}]；返回命中的最长前缀，未命中 null。大小写不敏感比对：
  // 宁可多拦（本闸只管自己的前缀），也不给宿主路由的大小写解析留绕行面。
  matchGate(gates, pathname) {
    const lower = String(pathname || '').toLowerCase()
    let hit = null
    for (const g of gates || []) {
      const p = String(g.prefix).toLowerCase()
      if (lower === p || lower.startsWith(p + '/') || lower.startsWith(p + '?')) {
        if (!hit || p.length > String(hit).length) hit = String(g.prefix)
      }
    }
    return hit
  },
  createUser(username, password, roleId) {
    const out = this._guard().createUser(username, password, roleId)
    if (!out.error) {
      // 回调异常不影响建号结果（资源初始化失败下次使用会惰性重试）。
      for (const cb of [...this._userCreatedCbs]) {
        try { cb({ id: out.id, username: String(username), roleId: Number(roleId) }) }
        catch { /* 订阅方自行处理失败 */ }
      }
    }
    return out
  },
  getUser(id) { return this._guard().getUser(id) },
  setPassword(id, password) {
    const out = this._guard().setPassword(id, password)
    if (!out.error && this._onUserChanged) this._onUserChanged(id)
    return out
  },
  deleteUser(id) {
    const out = this._guard().deleteUser(id)
    if (!out.error) for (const cb of [...this._userDeletedCbs]) cb(id)
    return out
  },
  countAdmins() { return this._guard().countAdmins() },
}

function roleName(db, id) {
  const role = db.getRole(id)
  return role ? role.name : null
}

function readEasyCookie(req) {
  return (String(req.headers.cookie || '').match(/(?:^|;\s*)dsh-easy-account-session=([0-9a-f]+)/) || [])[1]
}

function requireDir(file) {
  fs.mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true })
}
