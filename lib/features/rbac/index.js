// dsh-easy-account：多租户 RBAC（用户 / 角色 / 资源点）——服务端半侧。
//
// 对外两块契约（套件内为内部模块契约；对包外由 @easy66666666/dsh-easy-account 顶层统一 re-export）：
// 1. 同套件其他件：`import { rbac } from '../rbac/index.js'`
//    - apply 里 rbac.registerPoints('easy-xxx', [{ code, name, description }]) 登记资源点；
//    - 路由 handler 里 const user = await rbac.userFrom(req) → rbac.can(user, code, 'read'|'write')。
// 2. 浏览器 / nginx：
//    - GET  /dsh-easy-account/login          登录页（HTML）
//    - POST /dsh-easy-account/api/login      {username,password} → Set-Cookie dsh-easy-account-session
//    - POST /dsh-easy-account/api/logout     注销
//    - GET  /dsh-easy-account/check          nginx auth_request 探针：已登录 204，否则 401
//    - GET  /dsh-easy-account/api/me         当前用户 + 角色 + 权限表（前端显隐的唯一数据源）
//    - GET  /dsh-easy-account/api/sessions   登录设备列表（含 dsh 设备指纹关联；管理员可看全部）
//    - DELETE /dsh-easy-account/api/sessions/<hash>  撤销指定会话
//    - 管理 API（users/roles/points/access/gates）：需 dsh-easy-account.admin 写权限
//
// 路由闸（gates）：登记 HTTP 路径前缀 → 资源点 http:<prefix>，进程内挂宿主
// webserver/request 瀑布事件执法——无权限角色的请求在到达目标插件 handler 前即被
// 401/403，不依赖部署层代理。授权沿用角色授权模型（'*' 通配角色自动放行）。
//
// 审批闸：非管理员会话的沙箱升级审批（bash/write 等一切工具越出工作区、plugin_manager
// 变更动作、profile 目录写入）在 approval/request 瀑布上以 prepend 直接答 'rejected'
// （判定与身份口径见 lib/approval-gate.js）——目标：非管理员的 agent 只能操作自己
// 工作区内部。拒绝记录落盘审计（approval-gate-audit.jsonl，与库文件同目录）。
// 路由闸管 HTTP 数据面，审批闸管 agent 工具面，互补。
//
// 全站登录门禁在本插件内：webserver/request + webserver/upgrade 两道瀑布
// （lib/login-gate.js），部署层 nginx 只做反代与 dsh 启动票换票，不再做 auth_request。
// dsh 自身的 token 体系不受影响：RBAC 通过后才进入原有的 token 交换流程。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { rbac } from './lib/service.js'
import { createApprovalGate } from './lib/approval-gate.js'
import { collectDeviceMeta } from './lib/device-meta.js'
import { loginGateDecision } from './lib/login-gate.js'
import { LoginPageHtml } from './lib/login-page.js'

// 排障探针（与 EASY_WS_DBG 同套路）：DSH_EASY_ACCOUNT_DBG=<日志路径> 时记录登录请求现场，平时零开销。
const dbg = o => {
  if (!process.env.DSH_EASY_ACCOUNT_DBG) return
  try { fs.appendFileSync(process.env.DSH_EASY_ACCOUNT_DBG, JSON.stringify({ t: new Date().toISOString(), pid: process.pid, ...o }) + '\n') } catch {}
}

// 套件内部件：name/inject 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
export const inject = ['webServer']

const COOKIE = 'dsh-easy-account-session'
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000
const CHECK_TTL_MS = 5000

// 其他插件直接 import 这个对象即可（同包在 profile 依赖树里只实例化一次）。
export { rbac }

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[dsh-easy-account] ${message}`) }
  }

  rbac._attach(ctx, log)
  dbg({ ev: 'boot', self: import.meta.url, file: (() => { try { return rbac.db.constructor.defaultFile() } catch (e) { return String(e) } })(), cwd: process.cwd(), envHome: process.env.HOME || null, dshHome: process.env.DSH_HOME || null, rbacDbEnv: process.env.DSH_EASY_ACCOUNT_DB || null })
  ctx.effect(() => rbac.registerPoints('dsh-easy-account', [
    { code: 'dsh-easy-account.admin', name: '权限管理控制台', description: '用户 / 角色 / 资源点授权的读写管理' },
  ]))

  // ---- 全站登录门禁：不依赖部署层 nginx auth_request ----
  // 挂宿主 webserver/request 瀑布最前（先于下方按前缀的路由闸），除匿名白名单外一律
  // 要求 dsh-easy-account-session；页面 302 到登录页、API 401 JSON。
  // 与 nginx auth_request 共存时，探针 /dsh-easy-account/check 在白名单内，不递归。
  // 回调在请求到来时才执行，此时下方定义的 resolveUser/json 已初始化。
  const loginGateMode = process.env.DSH_EASY_ACCOUNT_LOGIN_GATE || 'on'
  if (loginGateMode !== 'off') {
    ctx.effect(() => ctx.on('webserver/request', async (req, res, next) => {
      const decision = loginGateDecision(req, resolveUser(req))
      if (!decision) return next()
      if (decision.status === 302) {
        res.writeHead(302, { Location: decision.location, 'Cache-Control': 'no-store' })
        res.end()
        return
      }
      return json(res, decision.status, decision.body)
    }))
    // WS 升级面（/api/remote.mux）同样要认会话，否则拆掉 nginx 后未登录可直连流 RPC。
    ctx.effect(() => ctx.on('webserver/upgrade', (req, socket, _head, _peer, next) => {
      if (resolveUser(req)) return next()
      const body = 'unauthorized'
      if (!socket.destroyed) {
        socket.end(`HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nCache-Control: no-store\r\n`
          + `Content-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
      }
    }))
    log(`dsh-easy-account 全站登录门禁已挂载（mode=${loginGateMode}，HTTP + WS）`)
  }

  // ---- HTTP 路由闸：受管路径前缀 → 资源点 http:<prefix>（写权限才放行）----
  // 挂在宿主 webserver/request 瀑布事件上（官方插件同用法，见 dsh-mcp-client）：
  // 命中前缀且角色无写权限时直接写 403 响应、不调 next，目标插件的 handler 不会执行。
  // 执法在 dsh 进程内，与部署层（nginx）无关；载具核查：只覆盖 HTTP 面，ws 升级面
  // 走 webserver/upgrade，纳管前缀若含 upgrade 路由需另行评估（当前纳管的 dshmarket 无）。
  let gateRules = []
  const reloadGates = () => { gateRules = rbac.listGates() }
  ctx.effect(() => {
    reloadGates()
    for (const g of gateRules) {
      rbac.registerPoints('dsh-easy-account', [
        { code: rbac.gatePointCode(g.prefix), name: `路由闸：${g.prefix}`, description: g.note || `HTTP 面 ${g.prefix} 前缀纳管（写权限放行）` },
      ])
    }
  })
  ctx.effect(() => ctx.on('webserver/request', async (req, res, next) => {
    if (gateRules.length === 0) return next() // 零配置零开销
    const pathname = new URL(req.url || '/', 'http://x').pathname
    const prefix = rbac.matchGate(gateRules, pathname)
    if (!prefix) return next()
    const user = resolveUser(req)
    if (!user) return json(res, 401, { error: '未登录' })
    if (!rbac.can(user, rbac.gatePointCode(prefix), 'write')) {
      return json(res, 403, { error: `无权限：${prefix} 需要 ${rbac.gatePointCode(prefix)} 写权限` })
    }
    return next()
  }))

  // ---- 审批闸：非管理员会话的沙箱升级审批直接拒绝（见 lib/approval-gate.js）----
  // prepend 注册排在人工应答者与 easy-always-allow 代答之前——首个应答占唯一决策槽，
  // 排在后面就只是旁观。纳管范围：一切工具的 `escalate sandbox to` 升级审批（非管理
  // 员会话的 agent 钉死在工作区沙箱内；reason 冒号后是模型自述文本不可信，判不了
  // 目标路径，只能拒"出沙箱"动作本身），plugin_manager 例外细分（读放行/写拒）。
  // 会话属主归属两路：
  //   a) easy-workspace unary 观察位的 session/create（创建者=调用者，最精确，实时喂养）；
  //   b) 兜底：ctx.get('sessions')（cordis 的非注入读，缺服务返回 undefined）取活跃
  //      会话 header.cwd → easy-workspace 归属判定（工作区行 + 姓名根命名空间，
  //      覆盖重启前建的会话与 cwd 停在姓名根/姓名下未登记目录的会话）。
  // 两路都认不出 → 放行（CLI/本地会话与宿主进程操作者同信任级）。
  // 模式：DSH_EASY_ACCOUNT_APPROVAL=enforce|observe|off（默认 enforce）。
  const ownerByCreate = new Map() // session/create 观察位：sessionId → 创建者用户名
  let wsMod = null
  // 套件内动态引（非跨包 import）：workspace 静态引本件，静态互引成环，动态导避免模块初始化环。
  import('../workspace/index.js').then(ws => {
    if (!ws || !ws.registry) return
    wsMod = ws
    if (typeof ws.onUnaryObserved !== 'function') return
    const detach = ws.onUnaryObserved((endpoint, payload, result, caller) => {
      const username = caller && caller.user && caller.user.username
      const value = result && result.ok === true ? result.value : null
      if (!username || endpoint !== 'session/create') return
      if (value && typeof value.sessionId === 'string') {
        ownerByCreate.set(value.sessionId, username)
        if (ownerByCreate.size > 5000) ownerByCreate.delete(ownerByCreate.keys().next().value)
      }
    })
    ctx.effect(() => () => detach())
  }).catch(() => { /* 理论上到不了（套件内 workspace 必在）：兜底只剩 cwd 一路 */ })
  // 会话/agentId → 属主用户名（审批闸与工具门禁共用同一门面）。
  rbac.ownerOfSession = agentId => {
    if (!agentId) return null
    const creator = ownerByCreate.get(agentId)
    if (creator) return creator
    try {
      const sessions = ctx.get('sessions')
      const cwd = sessions && typeof sessions.get === 'function' && sessions.get(agentId)?.header?.cwd
      if (!cwd || !wsMod) return null
      const owner = typeof wsMod.registry.ownerForPath === 'function'
        ? wsMod.registry.ownerForPath(cwd) : null
      return owner && owner.ownerName ? String(owner.ownerName) : null
    } catch { return null }
  }

  const approvalMode = String(process.env.DSH_EASY_ACCOUNT_APPROVAL || 'enforce').toLowerCase()
  if (approvalMode !== 'off') {
    const profileMarkers = [
      '.dsh/profiles',
      process.env.DSH_HOME ? `${String(process.env.DSH_HOME).replace(/\/+$/u, '')}/profiles` : null,
    ]
    // 拒绝审计：JSONL 落盘到 dsh-easy-account 数据目录（与库文件同目录），超过 2MB 轮转一代。
    const auditFile = (() => {
      try { return path.join(path.dirname(rbac.db.constructor.defaultFile()), 'approval-gate-audit.jsonl') } catch { return null }
    })()
    const audit = record => {
      if (!auditFile) return
      try {
        if (fs.statSync(auditFile).size > 2 * 1024 * 1024) fs.renameSync(auditFile, `${auditFile}.1`)
      } catch { /* 不存在或 stat 失败都直接追加 */ }
      try { fs.appendFileSync(auditFile, JSON.stringify(record) + '\n') } catch { /* 审计失败不影响执法 */ }
    }
    const gate = createApprovalGate({
      mode: approvalMode,
      log,
      profileMarkers,
      lookupOwner: rbac.ownerOfSession,
      isAdminOwner: username => {
        const user = rbac.userByName(username)
        return user ? rbac.isAdmin(user) : false // 账户已删按非管理员（宁可多管）
      },
      audit,
    })
    ctx.effect(() => ctx.on('approval/request', gate, { prepend: true }))
    log(`dsh-easy-account 审批闸已挂载：mode=${approvalMode}`)
  }

  // ---- HTTP 层 ----
  const checkCache = new Map()
  const readCookie = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)dsh-easy-account-session=([0-9a-f]+)/) || [])[1]
  const invalidate = userId => { for (const [k, v] of checkCache) if (v.userId === userId) checkCache.delete(k) }
  rbac._onUserChanged = invalidate

  const resolveUser = req => {
    const token = readCookie(req)
    if (!token) return null
    const hit = checkCache.get(token)
    if (hit && hit.expires > Date.now()) return hit.user
    const user = rbac._userByToken(token)
    const entry = { user, userId: user && user.id, expires: Date.now() + CHECK_TTL_MS }
    if (user || !hit) checkCache.set(token, entry)
    else checkCache.delete(token) // 失效 token：负缓存更短，直接删
    return user
  }

  const json = (res, code, body, headers) => {
    const buf = Buffer.from(JSON.stringify(body))
    res.writeHead(code, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      'cache-control': 'no-store',
      ...headers,
    })
    res.end(buf)
  }
  const readJson = async req => {
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > 64 * 1024) throw new Error('body too large')
      chunks.push(chunk)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  }
  const sessionCookie = token =>
    `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`

  const adminGate = req => {
    const user = resolveUser(req)
    if (!user) return { code: 401, body: { error: '未登录' } }
    if (!rbac.can(user, 'dsh-easy-account.admin', 'write')) return { code: 403, body: { error: '无权限（需要 dsh-easy-account.admin 写权限）' } }
    return { user }
  }

  const routes = []
  // auth:'anonymous'：本插件路由的准入不依赖 dsh 机器票（dsh >=0.2.3-alpha 起注册路由默认
  // required），登录页/探针必须对未持票客户端可达；账户身份仍由 dsh-easy-account-session cookie 执法。
  // 旧宿主（<=0.2.2-rc.5）忽略该字段，行为不变。
  const route = (kind, path, handler) =>
    routes.push(ctx.webServer.register({ kind, path, handler, auth: 'anonymous' }))
  route('exact', '/dsh-easy-account/check', (req, res) => {
    res.writeHead(resolveUser(req) ? 204 : 401, { 'cache-control': 'no-store' })
    res.end()
  })
  route('exact', '/dsh-easy-account/login', (req, res) => {
    const next = safeNext(new URL(req.url, 'http://x').searchParams.get('next'))
    const html = LoginPageHtml(next)
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(html)
  })
  route('prefix', '/dsh-easy-account/api', async (req, res) => {
    try {
      await api(req, res)
    } catch (e) {
      log(`dsh-easy-account api error: ${e && e.stack || e}`)
      if (!res.headersSent) json(res, 400, { error: String(e && e.message || e) })
    }
  })

  async function api(req, res) {
    const path = new URL(req.url, 'http://x').pathname
    const seg = path.slice('/dsh-easy-account/api'.length).split('/').filter(Boolean)
    const method = req.method || 'GET'

    if (method === 'POST' && seg[0] === 'login') {
      const body = await readJson(req)
      if (process.env.DSH_EASY_ACCOUNT_DBG) {
        let row = null, vres = null, passHead = null
        try {
          row = rbac.db.raw.prepare('select id, substr(pass,1,18) as head, length(pass) as len from users where username=?').get(String(body.username || ''))
          vres = rbac._verify(String(body.username || ''), String(body.password || '')) ? 'OK' : 'NULL'
          passHead = row ? `${row.head}…(len=${row.len})` : null
        } catch (e) { passHead = 'ERR ' + e.message }
        dbg({ ev: 'login', url: req.url, ip: req.socket.remoteAddress, cl: req.headers['content-length'], ct: req.headers['content-type'], keys: Object.keys(body), user: String(body.username || ''), pwLen: String(body.password || '').length, dbRow: passHead, verify: vres })
      }
      const user = rbac._verify(String(body.username || ''), String(body.password || ''))
      if (!user) return json(res, 401, { error: '用户名或密码错误' })
      const token = rbac._createSession(user.id, SESSION_TTL_MS, collectDeviceMeta(req))
      return json(res, 200, rbac._profile(user), { 'set-cookie': sessionCookie(token) })
    }
    if (method === 'POST' && seg[0] === 'logout') {
      rbac._dropSession(readCookie(req))
      checkCache.delete(readCookie(req) || '')
      return json(res, 200, { ok: true }, { 'set-cookie': clearCookie })
    }

    const user = resolveUser(req)
    if (!user) return json(res, 401, { error: '未登录' })

    if (method === 'GET' && seg[0] === 'me') return json(res, 200, rbac._profile(user))
    if (method === 'GET' && seg[0] === 'sessions') {
      const isAdmin = rbac.isAdmin(user)
      const all = isAdmin && new URL(req.url, 'http://x').searchParams.get('all') !== '0'
      const current = crypto.createHash('sha256').update(readCookie(req) || '').digest('hex')
      return json(res, 200, { sessions: rbac._listSessions(all ? null : user.id), current, isAdmin })
    }
    if (method === 'DELETE' && seg[0] === 'sessions') {
      const hash = String(seg[1] || '')
      if (!/^[0-9a-f]{64}$/.test(hash)) return json(res, 400, { error: '无效的会话标识' })
      const isAdmin = rbac.isAdmin(user)
      const target = rbac._listSessions(isAdmin ? null : user.id).find(s => s.id === hash)
      if (!target) return json(res, 404, { error: '会话不存在' })
      const current = crypto.createHash('sha256').update(readCookie(req) || '').digest('hex')
      if (hash === current) return json(res, 400, { error: '不能在此撤销当前会话，请使用退出登录' })
      rbac._dropSessionByHash(hash)
      invalidate(target.userId)
      return json(res, 200, { ok: true })
    }
    if (method === 'POST' && seg[0] === 'password') {
      const body = await readJson(req)
      const fresh = rbac._verify(user.username, String(body.oldPassword || ''))
      if (!fresh) return json(res, 403, { error: '原密码不正确' })
      if (String(body.newPassword || '').length < 6) return json(res, 400, { error: '新密码至少 6 位' })
      rbac.setPassword(user.id, String(body.newPassword))
      invalidate(user.id)
      return json(res, 200, { ok: true })
    }

    const gate = adminGate(req)
    if (gate.code) return json(res, gate.code, gate.body)

    if (seg[0] === 'users') {
      const id = seg[1] != null ? Number(seg[1]) : null
      if (method === 'GET' && id == null) return json(res, 200, { users: rbac._listUsers() })
      if (method === 'POST' && id == null) {
        const body = await readJson(req)
        const out = rbac.createUser(String(body.username || ''), String(body.password || ''), Number(body.roleId))
        return out.error ? json(res, 400, out) : json(res, 200, out)
      }
      if (method === 'PUT' && id != null) {
        const body = await readJson(req)
        const out = rbac._updateUser(id, body)
        if (!out.error) invalidate(id)
        return json(res, out.error ? 400 : 200, out)
      }
      if (method === 'DELETE' && id != null) {
        if (id === user.id) return json(res, 400, { error: '不能删除自己' })
        const target = rbac.getUser(id)
        if (target && rbac.countAdmins() <= 1 && rbac._isAdminUser(target)) {
          return json(res, 400, { error: '必须保留至少一个管理员' })
        }
        const out = rbac.deleteUser(id)
        if (!out.error) invalidate(id)
        return json(res, out.error ? 400 : 200, out)
      }
    }

    if (seg[0] === 'roles') {
      const id = seg[1] != null ? Number(seg[1]) : null
      if (seg[2] === 'access' && method === 'GET') return json(res, 200, rbac._access(id))
      if (seg[2] === 'access' && method === 'PUT') {
        const body = await readJson(req)
        const out = rbac.setAccess(id, body && body.access)
        if (!out.error) checkCache.clear()
        return json(res, out.error ? 400 : 200, out)
      }
      if (method === 'GET' && id == null) return json(res, 200, { roles: rbac.listRoles() })
      if (method === 'POST' && id == null) {
        const body = await readJson(req)
        const out = rbac.createRole(String(body.name || ''), String(body.description || ''))
        return out.error ? json(res, 400, out) : json(res, 200, out)
      }
      if (method === 'PUT' && id != null) {
        const out = rbac.updateRole(id, await readJson(req))
        return json(res, out.error ? 400 : 200, out)
      }
      if (method === 'DELETE' && id != null) {
        const out = rbac.deleteRole(id)
        if (!out.error) checkCache.clear()
        return json(res, out.error ? 400 : 200, out)
      }
    }

    if (seg[0] === 'points' && method === 'GET') return json(res, 200, { points: rbac.listPoints() })

    // ---- 路由闸管理（需 dsh-easy-account.admin 写权限，走上方 adminGate）----
    if (seg[0] === 'gates' && method === 'GET') return json(res, 200, { gates: rbac.listGates() })
    if (seg[0] === 'gates' && method === 'POST' && seg[1] === 'delete') {
      const prefix = String((await readJson(req)).prefix || '')
      const out = rbac.deleteGate(prefix)
      if (!out.error) reloadGates()
      return json(res, out.error ? 400 : 200, out)
    }
    if (seg[0] === 'gates' && method === 'POST') {
      const body = await readJson(req)
      const prefix = rbac.validGatePrefix(body.prefix)
      if (!prefix) {
        return json(res, 400, { error: '前缀须为站内路径（以 / 开头、不含空格/..，不得用 / 或 /dsh-easy-account 前缀）' })
      }
      rbac.upsertGate(prefix, String(body.note || ''))
      // 登记即出现在角色授权控制台；同时给操作者角色补 rw，防止把当前管理员锁在闸外。
      rbac.registerPoints('dsh-easy-account', [
        { code: rbac.gatePointCode(prefix), name: `路由闸：${prefix}`, description: String(body.note || '') || `HTTP 面 ${prefix} 前缀纳管（写权限放行）` },
      ])
      rbac.setAccess(user.roleId, { [rbac.gatePointCode(prefix)]: 'rw' })
      reloadGates()
      return json(res, 200, { ok: true, code: rbac.gatePointCode(prefix) })
    }

    json(res, 404, { error: 'not found' })
  }

  ctx.effect(() => () => routes.forEach(dispose => dispose()))
  log('dsh-easy-account 已挂载：/dsh-easy-account/login、/dsh-easy-account/check、/dsh-easy-account/api/*')
}

// 登录后只允许回站内绝对路径，防开放重定向。
function safeNext(next) {
  const value = String(next || '')
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  return value
}
