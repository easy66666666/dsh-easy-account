// easy-remote-machines：远程执行主机的机器管理与按人执法——服务端半侧。
//
// 背景：官方"执行主机"（旧称执行环境，dsh-environment/dsh-exec-host 系，实验功能）能把会话的
// 工具调用切到 SSH 远端机器上执行，切换入口是 RPC 端点 <ns>/*——dsh <=0.2.3-alpha.4
// 为 environmentOption/*，dsh >=0.3.0-alpha.1 起改名 execHostOption/*（语义不变，
// 两版都执法见 lib/policy.js 头注）。官方没有按人
// 隔离：任何登录账户都能看到并使用全部已注册机器。本插件补上这一层：
//   ① 管理页登记机器 → 渲染托管 ssh_config（~/.ssh/easy-remote-machines.conf），
//      官方 exec-host-ssh-config（旧 environment-ssh-config）提供方 watch 该文件即时注册/注销主机；
//   ② 用户↔机器↔root 绑定表（sqlite）；
//   ③ 执法闸（easy-workspace 身份桥 registerRpcGate）：非管理员只能选自己
//      绑定的机器、只能选自己 root 下的目录，环境菜单只回显绑定机器；
//      会话归属越权由 easy-workspace 闸同步执法（args.session）。
//
// 隔离边界（起步口径，详见 README）：
//   - 写隔离：cwd 限定绑定 root + 官方沙箱 workspace-write 在内核层拒越界写；
//   - 读隔离：不支持——远端 SSH 身份共享（同一远端账号），读边界依赖远端文件
//     权限本身。要读隔离需每用户独立远端账号/容器。
//
// 依赖：dsh-easy-account（身份/角色）+ easy-workspace（身份桥与闸位）。缺 rbac 视为
// 单机自用（不执法）；缺 bridge 则闸未挂但管理页可用。
// 模式：EASY_REMOTE=off|observe|enforce（默认 enforce）。
//
// 对外契约（浏览器，handler 内按 dsh-easy-account-session 执法）：
//   GET  /easy-remote-machines/api/state                  管理员：全量；其他：自己的绑定
//   POST /easy-remote-machines/api/machines/save          {id?,alias,displayName,hostName,sshUser,port,identityFile,note,enabled}
//   POST /easy-remote-machines/api/machines/delete        {id}
//   POST /easy-remote-machines/api/bindings/save          {userId,machineId,rootPath}
//   POST /easy-remote-machines/api/bindings/delete        {id}
//   POST /easy-remote-machines/api/settings/save          {enabled}
import { Store, handleOf } from './lib/store.js'
import { decideRemote, filterStateResult, isRemoteEndpoint, remoteMethod } from './lib/policy.js'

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
    try { ctx.logger.info(message) } catch { console.log(`[easy-remote-machines] ${message}`) }
  }
  const mode = process.env.EASY_REMOTE || 'enforce'
  if (mode === 'off') {
    log('easy-remote-machines: EASY_REMOTE=off —— 未启用')
    return
  }
  const store = new Store()
  store.renderSshConfig() // 幂等确保托管文件与 Include 行存在（哪怕机器表还是空的）
  const hits = []
  const remember = row => {
    hits.unshift(row)
    if (hits.length > HITS_MAX) hits.length = HITS_MAX
  }

  let rbac = null
  let bridgeOk = false
  rbacProbe.then(r => {
    rbac = r
    if (rbac && typeof rbac.onUserDeleted === 'function') {
      rbac.onUserDeleted(userId => store.removeUser(userId))
    }
  })

  // ---- 执法闸 ----
  bridgeProbe.then(bridge => {
    if (!bridge) {
      log('easy-remote-machines: 未检测到 easy-workspace 身份桥（或版本过旧），执行环境端点未执法')
      return
    }
    bridgeOk = true
    // pc（per-caller）：admin 判定 + 总开关 + 本人绑定（含句柄）。无 rbac = 单机自用，按管理员放行。
    const pcOf = user => ({
      admin: rbac ? rbac.isAdmin(user) : true,
      enabled: store.isEnabled(),
      bindings: store.bindingsForUser(user.id),
    })
    const verdict = (endpoint, payload, caller, via) => {
      if (!isRemoteEndpoint(endpoint)) return null
      if (!caller || !caller.user) {
        if (!rbac) return null
        return { deny: { code: 'easy-remote-machines/anon', message: '未登录，禁止操作远程执行环境' } }
      }
      // 浏览器 typert 客户端的一元请求把参数包在 args._request 里（网关拆包前闸先看到），
      // 两种形状都认。
      const raw = (payload && payload.args) || {}
      const d = decideRemote(endpoint, raw._request && typeof raw._request === 'object' ? raw._request : raw, pcOf(caller.user))
      if (!d) return null
      const who = caller.user.username || String(caller.user.id)
      remember({ at: Date.now(), who, endpoint, reason: d.deny.message, mode })
      log(`easy-remote-machines(${mode}/${via}): ${who} → ${endpoint} 拦下（${d.deny.message}）`)
      return mode === 'observe' ? null : d
    }
    const detach = bridge.registerRpcGate({
      onUnary(endpoint, payload, caller) { return verdict(endpoint, payload, caller, 'http') },
      onStream(endpoint, payload, caller) { return verdict(endpoint, payload, caller, 'ws') },
      onUnaryResult(endpoint, payload, result, caller) {
        if (remoteMethod(endpoint) !== 'state') return undefined
        if (!caller || !caller.user) return undefined
        const pc = pcOf(caller.user)
        if (pc.admin) return undefined
        return filterStateResult(result, pc)
      },
    })
    ctx.effect(() => () => detach())
    log(`easy-remote-machines 执法闸已挂到 easy-workspace 身份桥：mode=${mode}`)
  })

  // ---- HTTP API ----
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
    for await (const c of req) {
      size += c.length
      if (size > 64 * 1024) throw new Error('请求体过大')
      chunks.push(c)
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }
    catch { throw new Error('请求体不是合法 JSON') }
  }
  const state = user => {
    const admin = rbac ? rbac.isAdmin(user) : true
    const base = { mode, enabled: store.isEnabled(), isAdmin: admin, diag: { rbac: !!rbac, bridge: bridgeOk } }
    if (!admin) {
      return { ...base, bindings: store.bindingsForUser(user.id).map(b => ({
        alias: b.alias, displayName: b.displayName, handle: b.handle, rootPath: b.rootPath, enabled: !!b.enabled,
      })) }
    }
    let users = []
    try { users = rbac ? rbac._listUsers().map(u => ({ id: u.id, username: u.username, roleName: u.roleName })) : [] }
    catch (e) { base.diag.listUsersErr = String(e && e.message || e) }
    return {
      ...base,
      handlePrefix: 'ssh-',
      sshConfigFile: store.renderSshConfig(),
      machines: store.listMachines(),
      bindings: store.listBindings().map(b => ({ ...b, handle: handleOf(b.alias), username: (users.find(u => u.id === b.userId) || {}).username || `#${b.userId}` })),
      users,
      hits: hits.slice(0, 50),
    }
  }

  const route = ctx.webServer.register({
    kind: 'prefix',
    path: '/easy-remote-machines/api',
    // auth:'anonymous'：本 API 在 handler 内按 dsh-easy-account-session 执法，不依赖 dsh 机器票
    // （dsh >=0.2.3-alpha 起路由默认准入 required；旧宿主忽略该字段）。
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        const rbacNow = await rbacProbe
        const url = new URL(req.url, 'http://x')
        const path = url.pathname
        if (!rbacNow) { // rbac 缺席 = 单机自用（本机即管理员）；存在但异常时 fail-closed，不冒充管理员
          return handle(req, res, path, { id: 0, username: 'local' }, true)
        }
        const user = rbacNow.userFrom(req)
        if (!user) return json(res, 401, { error: '未登录' })
        return handle(req, res, path, user, rbacNow.isAdmin(user))
      } catch (e) {
        log(`easy-remote-machines api error: ${e && e.stack || e}`)
        if (!res.headersSent) json(res, 400, { error: String(e && e.message || e) })
      }
    },
  })
  ctx.effect(() => () => route())

  async function handle(req, res, path, user, isAdmin) {
    const method = req.method
    if (method === 'GET' && path === '/easy-remote-machines/api/state') return json(res, 200, state(user))
    if (!isAdmin) return json(res, 403, { error: '需要管理员' })
    if (method !== 'POST') return json(res, 404, { error: 'not found' })
    const body = await readJson(req)
    try {
      if (path === '/easy-remote-machines/api/machines/save') {
        return json(res, 200, { machine: store.saveMachine(body) })
      }
      if (path === '/easy-remote-machines/api/machines/delete') {
        store.deleteMachine(body.id)
        return json(res, 200, { ok: true })
      }
      if (path === '/easy-remote-machines/api/bindings/save') {
        store.saveBinding(body)
        return json(res, 200, { ok: true })
      }
      if (path === '/easy-remote-machines/api/bindings/delete') {
        store.deleteBinding(body.id)
        return json(res, 200, { ok: true })
      }
      if (path === '/easy-remote-machines/api/settings/save') {
        store.setEnabled(!!body.enabled)
        return json(res, 200, { ok: true, enabled: store.isEnabled() })
      }
    } catch (e) {
      return json(res, 400, { error: String(e && e.message || e) })
    }
    return json(res, 404, { error: 'not found' })
  }

  log(`easy-remote-machines 已挂载：mode=${mode} 机器=${store.listMachines().length} 台`)
}
