// easy-always-allow：工具审批「总是允许」——服务端半侧。
//
// 官方审批只有 `allowed-once` 一次性词表（docs/subsystems/approval.zh.md），
// 本插件补上闭环：
//   浏览器面板点「在此工作区总是允许」→ 经本插件 HTTP API 存规则；
//   之后同账户在该工作区（或账户档下的任意处）同工具的审批在 `approval/request`
//   waterfall 上直接答 `allowed-once`，不再打扰用户。官方链路零改动：
//   不命中就 next() 原样交还官方审批卡片。
//
// 规则两档（scope，见 lib/rules.js）：workspace（默认，爆炸半径=项目）与
// user（账户处处生效，仅单机自用或管理员可建；普通用户禁止「到处允许」）。
//
// 账户/工作区归属（多用户隔离）：审批发生在 agent 轮次内，RPC 层的 AsyncLocalStorage
// 身份这时不在调用链上，所以「这个 agent 属于谁、在哪个工作区」靠 easy-workspace 的
// unary 观察位喂养「会话 → {属主, 工作区}」映射（session/create 结果的 cwd、
// session/list 全量行的 path，经 registry.workspaceForPath 归真主）。映射认不出的
// 会话只认账户档规则（fail-closed，不会误放别人的规则）。
// dsh-easy-account / easy-workspace 均为可选搭档：都没装就是单机自用，规则全局生效。
// 模式：EASY_AA=enforce|observe|off（默认 enforce；observe 只记日志不代答）。
//
// 对外契约（浏览器）：
//   GET    /easy-always-allow/api/list   我的规则（admin 见全量 + isAdmin）
//   POST   /easy-always-allow/api/add    {tool, sessionId?, scope?}  新增规则（scope 由宿主裁决）
//   DELETE /easy-always-allow/api/:id    本人规则或 admin 可删
//   GET    /easy-always-allow/api/debug/owners  会话归属快照（仅 admin，排障）
import fs from 'node:fs'
import path from 'node:path'
import { AlwaysAllowStore, decideAlwaysAllowAdd } from './lib/rules.js'
import { isSandboxEscalation } from '../rbac/lib/approval-gate.js'

// 套件内部件：name/inject 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
export const inject = ['webServer']

// 依赖在本套件内恒在（rbac=账户命名空间，workspace=会话归属来源），静态直连。
// 保留原探针形状（Promise + shape 校验）仅为下游代码零改动。
import { rbac as rbacMod } from '../rbac/index.js'
import * as workspaceMod from '../workspace/index.js'
const rbacProbe = Promise.resolve(rbacMod && typeof rbacMod.userFrom === 'function' ? rbacMod : null)
const wsProbe = Promise.resolve(typeof workspaceMod.onUnaryObserved === 'function' && workspaceMod.registry ? workspaceMod : null)

const GLOBAL_NS = '_'
const OWNER_TTL_MS = 7 * 24 * 3600 * 1000

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-always-allow] ${message}`) }
  }
  // 探针（EASY_AA_DBG=<文件>）：喂养形状与代答决策可证伪，同 EASY_WS_DBG 口径。
  const dbgFile = process.env.EASY_AA_DBG || ''
  const dbg = message => {
    if (!dbgFile) return
    try { fs.appendFileSync(dbgFile, `[${new Date().toISOString()}] ${message}\n`) } catch { /* 探针不影响主链 */ }
  }
  const mode = process.env.EASY_AA || 'enforce'
  if (mode === 'off') {
    log('easy-always-allow: EASY_AA=off —— 未启用')
    return
  }

  const file = AlwaysAllowStore.defaultFile()
  const store = new AlwaysAllowStore(file)
  let wsMod = null // easy-workspace 模块（在场时捕获），API 裁决 scope 时反查工作区
  let adminNsCache = null // 管理员用户名：纳管命名空间外会话的兜底归属（wsForPath 用）

  // ---- 会话 → {属主, 工作区} 映射（easy-workspace 桥在场时喂养）----
  // 落盘持久化（与规则同目录 owners.json）：映射原本纯内存，进程重启即丢——
  // 自动恢复的老会话不再走 session/create，重 feed 只靠列表行；落盘后重启立即可归属。
  const ownersFile = path.join(path.dirname(file), 'owners.json')
  const ownerBySession = new Map() // sessionId → { ns, wsPath, wsName, at }
  let ownersTimer = null
  function loadOwners() {
    try {
      const data = JSON.parse(fs.readFileSync(ownersFile, 'utf8'))
      const rows = Array.isArray(data.owners) ? data.owners : []
      const now = Date.now()
      for (const r of rows) {
        if (!r || typeof r.sessionId !== 'string' || typeof r.ns !== 'string') continue
        const at = Number(r.at) || 0
        if (now - at > OWNER_TTL_MS) continue
        ownerBySession.set(r.sessionId, {
          ns: r.ns, wsPath: r.wsPath || null, wsName: r.wsName || null, at,
        })
      }
    } catch { /* 读不到当空表，RPC 喂养会重新填 */ }
  }
  function saveOwners() {
    ownersTimer = null
    try {
      fs.mkdirSync(path.dirname(ownersFile), { recursive: true })
      const rows = [...ownerBySession.entries()].map(([sessionId, v]) => ({ sessionId, ...v }))
      const tmp = ownersFile + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify({ owners: rows }, null, 2))
      fs.renameSync(tmp, ownersFile)
    } catch { /* 落盘失败不影响主链 */ }
  }
  loadOwners()
  function rememberOwner(sessionId, ns, ws) {
    if (typeof sessionId !== 'string' || !sessionId || typeof ns !== 'string' || !ns) return
    ownerBySession.set(sessionId, {
      ns,
      wsPath: ws && ws.wsPath || null,
      wsName: ws && ws.wsName || null,
      at: Date.now(),
    })
    if (ownerBySession.size > 5000) ownerBySession.delete(ownerBySession.keys().next().value)
    if (!ownersTimer) ownersTimer = setTimeout(saveOwners, 300)
  }
  // 路径 → 归属工作区（registry.ownerForPath：工作区行 + 姓名根命名空间，
  // 认不出返回 null）。会话 cwd 停在姓名层或姓名下未登记目录时也能认出属主。
  function wsForPath(p) {
    if (!wsMod || typeof p !== 'string' || !p) return null
    try {
      const owner = typeof wsMod.registry.ownerForPath === 'function'
        ? wsMod.registry.ownerForPath(p) : null
      if (owner && owner.ownerName) {
        return {
          wsPath: owner.wsPath,
          wsName: owner.wsName || null,
          nsOwner: String(owner.ownerName),
        }
      }
    } catch { /* 未挂载等异常按认不出处理 */ }
    // 纳管命名空间外兜底：官方默认工作区（如 ~/Documents/...）、宿主目录、_no-cwd
    // 等既不在任何姓名根下也无登记行。EASY_WS_MODE=enforce 下非管理员会话 cwd 被围栏
    // 在自己的姓名根内，命名空间外的会话只可能由管理员建出——归到管理员，让账户档
    // 规则在这些会话里可用（wsPath 空 ⇒ 工作区档不生效，爆炸半径仍受限）。
    // 没有管理员账户时返回 null，维持 fail-closed 旧行为。
    if (adminNsCache) return { wsPath: null, wsName: null, nsOwner: adminNsCache }
    return null
  }
  // ---- 管理员用户名缓存（纳管命名空间外会话的兜底归属，见 wsForPath）----
  rbacProbe.then(rbac => {
    if (!rbac || typeof rbac._listUsers !== 'function') return
    try {
      const u = (rbac._listUsers() || []).find(x => rbac.isAdmin(x))
      if (u) adminNsCache = u.username
    } catch { /* 认不出按无管理员处理，兜底降级 null */ }
  })
  wsProbe.then(ws => {
    if (!ws) {
      log('easy-always-allow: 未检测到 easy-workspace，跨账户隔离降级（规则只认账户档）')
      return
    }
    wsMod = ws
    const detach = ws.onUnaryObserved((endpoint, payload, result, caller) => {
      const ns = caller && caller.user && caller.user.username
      if (!ns) return
      const v = result && result.ok === true ? result.value : null
      if (!v) return
      if (endpoint === 'session/create' && typeof v.sessionId === 'string') {
        // 刚建的会话必属调用者；工作区按创建 cwd 认定。
        const cwd = payload && ((payload.args && payload.args.request && payload.args.request.cwd)
          || (payload.request && payload.request.cwd))
        const w = wsForPath(cwd)
        rememberOwner(v.sessionId, ns, w)
        dbg(`feed create session=${v.sessionId} → ${ns} ws=${(w && w.wsPath) || '-'}`)
      }
      // 全量行（list/page）：按路径找 easy-workspace 归真主（含姓名根归属）。
      // 路径认不出时绝不记到调用者名下——管理员浏览全量会话曾把普通用户的会话
      // 错记成 admin，导致普通用户点「在此工作区总是允许」报「这不是你的会话」、
      // 同时审批闸认不出属主而误弹沙箱升级窗。已有映射不被全量行覆盖（session/create 优先）。
      const rows = Array.isArray(v) ? v : (Array.isArray(v.items) ? v.items : [])
      if (endpoint.startsWith('session/')) {
        for (const row of rows) {
          const id = row && (row.sessionId || row.id)
          if (typeof id !== 'string' || ownerBySession.has(id)) continue
          const p = typeof row.path === 'string' ? row.path
            : typeof row.cwd === 'string' ? row.cwd
              : typeof row.workspacePath === 'string' ? row.workspacePath : ''
          const w = wsForPath(p)
          if (!w || !w.nsOwner) continue
          rememberOwner(id, w.nsOwner, w)
          dbg(`feed list ${endpoint} session=${id} path=${p || '-'} → ${w.nsOwner} ws=${w.wsPath}`)
        }
      }
    })
    ctx.effect(() => () => detach())
  })
  function ownerOf(agentId) {
    const hit = ownerBySession.get(agentId)
    if (!hit) return null
    if (Date.now() - hit.at > OWNER_TTL_MS) { ownerBySession.delete(agentId); return null }
    return hit
  }

  // ---- 应答者：命中规则直接 allowed-once，否则原样交还官方审批链 ----
  ctx.effect(() => ctx.on('approval/request', async function (req, next) {
    try {
      const rbac = await rbacProbe
      const agentId = agentIdOf(this, req)
      const m = agentId ? ownerOf(agentId) : null
      const ns = (m && m.ns) || await fallbackNs(rbac)
      const hit = store.matches(ns, req && req.toolName, m && m.wsPath)
      dbg(`ask tool=${req && req.toolName} agent=${agentId} ns=${ns} ws=${m && m.wsPath || '-'} hit=${hit}`)
      if (hit) {
        if (mode === 'observe') {
          log(`easy-always-allow(observe): 规则本可放行 tool=${req.toolName} ns=${ns}（未代答）`)
          return next()
        }
        // 纵深防御：非管理员的沙箱升级审批（越出工作区）不由「总是允许」代答，
        // 一律交还审批闸直接拒绝；管理员的审批不受影响。
        if (rbac && isSandboxEscalation(req && req.reason)) {
          const user = typeof rbac.userByName === 'function' ? rbac.userByName(ns) : null
          if (!user || !rbac.isAdmin(user)) {
            dbg(`skip escalation: tool=${req && req.toolName} ns=${ns}（交审批闸拒绝）`)
            return next()
          }
        }
        log(`easy-always-allow: 规则放行 tool=${req.toolName} ns=${ns} ws=${m && m.wsPath || '账户档'}`)
        return 'allowed-once'
      }
    } catch (e) {
      log(`easy-always-allow: 应答者异常（交还官方链）：${e && e.message || e}`)
    }
    return next()
  }))

  // agent 标识：Agent.id 即 SessionId（docs/subsystems/core.zh.md），与 ownerBySession
  // 的键同域；其余候选只是防御性兜底。
  function agentIdOf(scopeThis, req) {
    for (const cand of [
      req && req.agent && req.agent.id,
      req && req.agentId,
      scopeThis && scopeThis.id,
    ]) if (typeof cand === 'string' && cand) return cand
    return null
  }
  // 映射认不出属主时的兜底命名空间：单机单账户直接用它；否则只认全局规则。
  async function fallbackNs(rbac) {
    if (!rbac) return GLOBAL_NS
    try {
      const users = rbac._listUsers()
      if (users.length === 1) return users[0].username
    } catch { /* ignore */ }
    return GLOBAL_NS
  }

  // ---- 账户被删 → 清其规则（两档都挂 ns 下；删除回调里用户已不在库中，常备 id→名缓存）----
  rbacProbe.then(rbac => {
    if (!rbac || typeof rbac.onUserDeleted !== 'function') return
    const nameById = new Map()
    const refresh = () => { try { for (const u of rbac._listUsers()) nameById.set(u.id, u.username) } catch {} }
    refresh()
    const detach = rbac.onUserDeleted(id => {
      const u = nameById.get(id)
      if (u) store.dropNs(u)
      nameById.delete(id)
    })
    ctx.effect(() => () => detach())
  })

  // ---- HTTP ----
  const json = (res, code, body) => {
    const buf = Buffer.from(JSON.stringify(body))
    res.writeHead(code, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      'cache-control': 'no-store',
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

  const route = ctx.webServer.register({
    kind: 'prefix',
    path: '/easy-always-allow/api',
    // auth:'anonymous'：dsh >=0.2.3-alpha 起路由默认准入要求机器票；本 API 在 handler 内
    // 按 dsh-easy-account 管理员身份执法。旧宿主忽略该字段。
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        await api(req, res)
      } catch (e) {
        log(`easy-always-allow api error: ${e && e.stack || e}`)
        if (!res.headersSent) json(res, 400, { error: String(e && e.message || e) })
      }
    },
  })
  ctx.effect(() => () => route())

  // 「总是允许」的 scope 裁决（纯逻辑见 lib/rules.js decideAlwaysAllowAdd）。
  const decideScope = (caller, isAdmin, body) =>
    decideAlwaysAllowAdd({ ns: caller, isAdmin, body, ownerOf })

  async function api(req, res) {
    const rbac = await rbacProbe
    const path = new URL(req.url, 'http://x').pathname
    const seg = path.slice('/easy-always-allow/api'.length).split('/').filter(Boolean)
    const method = req.method || 'GET'
    // 无 rbac：单机自用（与无登录的 dsh 本地实例同信任级），API 全开、规则全局。
    // 观察位（诊断用）：会话→归属 映射快照，仅 admin/单机。
    const owners = () => [...ownerBySession.entries()].map(([sid, v]) => ({
      sessionId: sid, ns: v.ns, wsPath: v.wsPath, wsName: v.wsName, at: v.at,
    }))
    if (!rbac) {
      if (method === 'GET' && seg[0] === 'debug' && seg[1] === 'owners')
        return json(res, 200, { owners: owners() })
      if (method === 'GET' && seg[0] === 'list')
        return json(res, 200, { isAdmin: true, standalone: true, rules: store.listAll() })
      if (method === 'POST' && seg[0] === 'add') {
        const body = await readJson(req)
        const out = store.add(GLOBAL_NS, body.tool, GLOBAL_NS, null) // 单机无隔离可言，一律账户档
        return json(res, out.error ? 400 : 200, out)
      }
      const del = String(seg[0] || '').match(/^(\d+)$/)
      if (method === 'DELETE' && del) {
        const out = store.remove(Number(del[1]))
        return json(res, out.error ? 400 : 200, out)
      }
      return json(res, 404, { error: 'not found' })
    }
    const user = rbac.userFrom(req)
    if (!user) return json(res, 401, { error: '未登录' })
    const isAdmin = rbac.isAdmin(user)
    if (method === 'GET' && seg[0] === 'debug' && seg[1] === 'owners') {
      if (!isAdmin) return json(res, 403, { error: '需要管理员' })
      return json(res, 200, { owners: owners() })
    }

    if (method === 'GET' && seg[0] === 'list') {
      return json(res, 200, {
        isAdmin,
        me: { id: user.id, username: user.username },
        rules: isAdmin ? store.listAll() : store.listFor(user.username),
      })
    }
    if (method === 'POST' && seg[0] === 'add') {
      const body = await readJson(req)
      const d = decideScope(user.username, isAdmin, body || {})
      if (!d.ok) return json(res, d.code, { error: d.error })
      const out = store.add(d.subject.ns, body.tool, d.subject.owner, d.scope)
      return json(res, out.error ? 400 : 200, out)
    }
    const del = String(seg[0] || '').match(/^(\d+)$/)
    if (method === 'DELETE' && del) {
      const row = store.listAll().find(r => r.id === Number(del[1]))
      if (!row) return json(res, 404, { error: '规则不存在' })
      if (!isAdmin && row.ns !== user.username) return json(res, 403, { error: '不是你的规则' })
      const out = store.remove(row.id)
      return json(res, out.error ? 400 : 200, out)
    }
    json(res, 404, { error: 'not found' })
  }

  log(`easy-always-allow 已挂载：mode=${mode} db=${file}`)
}
