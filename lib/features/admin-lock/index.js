// easy-admin-lock：机器级写面收归管理员——服务端半侧。
//
// 背景：dsh 的 RPC 数据面没有"角色"概念（单机软件口径），任何登录账户都能
// 写整台机器的配置：settings 命名空间（权限预设默认值 defaultPreset、模型网关
// baseURL、沙箱参数）、插件装卸、凭据、MCP 注册、目录选择器，还能在会话里
// /permission 切到「完全权限」跳过沙箱。同机所有账户共用一个 OS 用户，
// 沙箱一撤就等于整台机器交出去。
//
// 本插件的做法（零改动 dsh，纯插件）：向 easy-workspace 的身份桥注册一把
// 执法闸（registerRpcGate），在它已解析好调用者身份的上下文里判 RPC：
//   读放行、写归管理员；权限档目录按角色整形（普通用户看不到「完全权限」）。
// 闸自身抛异常按拒绝处理（fail-closed）。管理员不受限——完全权限留作运维手段，
// 要用请管理员自己开。
//
// 依赖：dsh-easy-account（身份/角色）+ easy-workspace（身份桥与闸位）。缺任一即不执法
// （单机自用本就没有隔离可言），启动日志会明说。
// 模式：EASY_LOCK=off|observe|enforce（默认 enforce；observe 只记不拦）。
//
// 对外契约（浏览器）：GET /easy-admin-lock/api/state  当前闸策略与最近拦截（仅管理员）。
import { configFromEnv, decide, decidePreExec, decideTool, filterCatalog } from './lib/policy.js'

// 套件内部件：name/inject 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
export const inject = ['webServer']

// 依赖在本套件内恒在（rbac=身份/角色，workspace=身份桥与闸位），静态直连。
// 保留原探针形状（Promise + shape 校验）仅为下游代码零改动。
import { rbac as rbacMod } from '../rbac/index.js'
import * as workspaceMod from '../workspace/index.js'
const rbacProbe = Promise.resolve(rbacMod && typeof rbacMod.userFrom === 'function' ? rbacMod : null)
const bridgeProbe = Promise.resolve(typeof workspaceMod.registerRpcGate === 'function' ? workspaceMod : null)

const HITS_MAX = 200

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-admin-lock] ${message}`) }
  }
  const mode = process.env.EASY_LOCK || 'enforce'
  if (mode === 'off') {
    log('easy-admin-lock: EASY_LOCK=off —— 未启用')
    return
  }
  const cfg = configFromEnv()
  const hits = []
  const remember = row => {
    hits.unshift(row)
    if (hits.length > HITS_MAX) hits.length = HITS_MAX
  }

  let adminOf = user => false
  rbacProbe.then(rbac => { if (rbac) adminOf = u => { try { return rbac.isAdmin(u) } catch { return false } } })

  // ---- host 工具执行面（官方 tools/execute  waterfall）----
  // 远程方法由身份桥 RPC 闸按 adminOnly 前缀拦；工具调用不走 dispatchRpc，
  // 因此在这里补一道，判据复用审批闸同一套会话属主门面（rbac.ownerOfSession）。
  const denyTool = (message, code) => ({
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
    error: { message, info: { name: 'EasyAdminLockError', code } },
  })
  const toolCaller = exec => {
    const rpcUser = typeof workspaceMod.currentCallerUser === 'function' ? workspaceMod.currentCallerUser() : null
    if (rpcUser) return rpcUser
    const owner = typeof rbacMod.ownerOfSession === 'function'
      ? rbacMod.ownerOfSession(exec && exec.agent && exec.agent.id) : null
    return owner ? rbacMod.userByName(owner) : null
  }
  ctx.effect(() => ctx.on('tools/execute', async (exec, next) => {
    if (!cfg.adminTools.includes(exec && exec.name)) return next()
    let user
    try { user = toolCaller(exec) } catch (e) {
      return denyTool(`权限闸异常，已按拒绝处理：${e && e.message || e}`, 'easy-lock/gate-error')
    }
    if (!user) return next() // 认不出属主（CLI/本地会话），与审批闸同口径放行
    const d = decideTool(exec.name, { admin: adminOf(user) }, cfg)
    if (!d) return next()
    remember({ at: Date.now(), who: user.username || String(user.id), endpoint: `tool:${exec.name}`, reason: d.reason, mode })
    log(`easy-admin-lock(${mode}/tool): ${user.username || user.id} → ${exec.name} 拦下（${d.reason}）`)
    if (mode === 'observe') return next()
    return denyTool(d.message, d.code)
  }))

  // ---- 工具前置闸（官方 tools/pre-execute waterfall）----
  // tools/execute 拿到的是已被审批/权限档放行的调用；存量管理员时期开的会话带着
  // danger-full-access + approval=never，根本不弹审批窗，审批闸和 tools/execute 都够不着。
  // 这里在 dispatch 前按会话属主的实时角色复核官方权限档，并兜底 plugin_manager 写动作。
  const denyPre = (message, code) => ({
    kind: 'deny', reason: message,
    info: { name: 'EasyAdminLockError', code },
  })
  ctx.effect(() => ctx.on('tools/pre-execute', async (exec, next) => {
    let user, preset = null
    try {
      user = toolCaller(exec)
      if (user && !adminOf(user)) {
        const agentId = exec && exec.agent && exec.agent.id
        const sessions = ctx.get('sessions', false)
        const presets = ctx.get('permissionPresets', false)
        const session = agentId && sessions && typeof sessions.get === 'function'
          ? sessions.get(agentId) : null
        // 官方 derive 已合并会话覆写与全局默认；读不到时 preset=null，只做工具名判定
        if (session && presets && typeof presets.current === 'function')
          preset = presets.current(session)
      }
    } catch (e) {
      return denyPre(`权限闸异常，已按拒绝处理：${e && e.message || e}`, 'easy-lock/gate-error')
    }
    if (!user) return next() // 认不出属主（CLI/本地会话），与审批闸同口径放行
    const d = decidePreExec({ name: exec && exec.name, args: exec && exec.args, preset },
      { admin: adminOf(user) }, cfg)
    if (!d) return next()
    remember({ at: Date.now(), who: user.username || String(user.id), endpoint: `pre:${exec && exec.name}`, reason: d.reason, mode })
    log(`easy-admin-lock(${mode}/pre): ${user.username || user.id} → ${exec && exec.name} 拦下（${d.reason}）`)
    if (mode === 'observe') return next()
    return denyPre(d.message, d.code)
  }, { prepend: true }))

  bridgeProbe.then(bridge => {
    if (!bridge) {
      log('easy-admin-lock: 未检测到 easy-workspace 身份桥（或版本过旧），端点闸未执法')
      return
    }
    const verdict = (endpoint, payload, caller, via) => {
      // 认不出调用者（host 内部调用/桥未覆盖的通道）→ 不判：那条链上没有浏览器身份可用。
      if (!caller || !caller.user) return null
      const admin = adminOf(caller.user)
      const d = decide(endpoint, payload, { admin }, cfg)
      if (!d) return null
      const who = caller.user.username || String(caller.user.id)
      remember({ at: Date.now(), who, endpoint, reason: d.reason, mode })
      log(`easy-admin-lock(${mode}/${via}): ${who} → ${endpoint} 拦下（${d.reason}）`)
      if (mode === 'observe') return null
      return { deny: { code: d.code, message: d.message } }
    }
    const detach = bridge.registerRpcGate({
      onUnary(endpoint, payload, caller) { return verdict(endpoint, payload, caller, 'http') },
      // 流面必须同判：account/watch 这类前缀成员是流端点，走 /api/remote.mux，
      // 只挂 onUnary 的黑名单在这一半载具上形同虚设（桥的 peer onStream 钩子，≥0.7）。
      onStream(endpoint, payload, caller) { return verdict(endpoint, payload, caller, 'ws') },
      onUnaryResult(endpoint, payload, result, caller) {
        if (endpoint !== 'permissionPresets/catalog') return undefined
        if (!caller || !caller.user) return undefined
        if (adminOf(caller.user)) return undefined
        return filterCatalog(result, cfg)
      },
    })
    ctx.effect(() => () => detach())
    log(`easy-admin-lock 执法闸已挂到 easy-workspace 身份桥：mode=${mode}`)
  })

  // ---- HTTP：策略与拦截记录（仅管理员；无 rbac 时单机自用直接可看）----
  const json = (res, code, body) => {
    const buf = Buffer.from(JSON.stringify(body))
    res.writeHead(code, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      'cache-control': 'no-store',
    })
    res.end(buf)
  }
  const state = isAdmin => ({
    mode,
    enforced: mode === 'enforce',
    isAdmin,
    presets: cfg.presets,
    userNs: cfg.userNs,
    adminOnly: cfg.adminOnly,
    adminTools: cfg.adminTools,
    adminEndpoints: cfg.adminEndpoints,
    commands: cfg.commands,
    hits: hits.slice(0, 50),
  })
  const route = ctx.webServer.register({
    kind: 'prefix',
    path: '/easy-admin-lock/api',
    // auth:'anonymous'：dsh >=0.2.3-alpha 起路由默认准入要求机器票；本 API 在 handler 内
    // 按 dsh-easy-account 管理员身份执法。旧宿主忽略该字段。
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        const rbac = await rbacProbe
        const path = new URL(req.url, 'http://x').pathname
        if (!path.startsWith('/easy-admin-lock/api/state')) return json(res, 404, { error: 'not found' })
        if (!rbac) return json(res, 200, state(true))
        const user = rbac.userFrom(req)
        if (!user) return json(res, 401, { error: '未登录' })
        if (!rbac.isAdmin(user)) return json(res, 403, { error: '需要管理员' })
        json(res, 200, state(true))
      } catch (e) {
        log(`easy-admin-lock api error: ${e && e.stack || e}`)
        if (!res.headersSent) json(res, 400, { error: String(e && e.message || e) })
      }
    },
  })
  ctx.effect(() => () => route())

  log(`easy-admin-lock 已挂载：mode=${mode} 可用档=${cfg.presets.join('/')} 仅管理员端点=${cfg.adminOnly.length} 组`)
}
