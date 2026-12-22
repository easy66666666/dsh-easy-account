// easy-workspace 身份桥：给浏览器打来的 RPC 注入「这是谁」。
//
// 背景（源码核实 2026-12，dsh ^0.2.2-rc.5；0.2.3-alpha.4 复核）：
// - 浏览器 typert 调用全部是 HTTP POST /api/<ns>/<method>，会话/终端接口全是 unary（长轮询），
//   WS mux 只跑 $events 广播与 HMR。envelope 口径随宿主版本变：<=0.2.2-rc.5 为 {payload:{args}}；
//   >=0.2.3-alpha 为 {type:'client-request',rpcId,method,payload:{args}}。本桥在进程内包装
//   dispatchRpc，签名不随 envelope 变，无需跟进。
// - RPC/typert 层没有 per-user 身份：所有浏览器共享一个 owner Peer（dsh-client-connection）。
// - 官方公开的逐请求钩子 connection/request waterfall 能拿到 node req（含 dsh-easy-account cookie），
//   且其 next() 正是 dispatch 链起点 → 用 AsyncLocalStorage 把身份带进整条调用链（官方缝）。
// - 执法点：typertGateway 服务实例（ctx 席位名 "typertGateway"）的 dispatchRpc /
//   openWireStream——调用点都是实例属性查找，包一层必生效（实例包装，不改原型不改源码）。
// - ws 升级闸（可选硬边）：全树唯一一份 ws 包，patch WebSocketServer.prototype.handleUpgrade
//   一处即覆盖 dsh 全部 WS；建连即验 dsh-easy-account cookie，未登录直接 401。
//
// fail-closed：席位/方法形状不符预期时 apply 抛错（插件 fiber 失败），绝不带病半隔离。
import { AsyncLocalStorage } from 'node:async_hooks'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const DBG = process.env.EASY_WS_DBG || ''
const dbg = m => { if (DBG) try { fs.appendFileSync(DBG, `[${new Date().toISOString()}] ${m}\n`) } catch {} }

const als = new AsyncLocalStorage()
const PATCH_MARK = Symbol.for('easy-workspace.ws-bridge')

// 同进程只读观察位：unary RPC（含结果）流经时回调 (endpoint, payload, result, caller)。
// 与执法链隔离：观察者异常一律吞掉。返回解绑函数。
const unaryObservers = []
export function onUnaryObserved(fn) {
  unaryObservers.push(fn)
  return () => { const i = unaryObservers.indexOf(fn); if (i >= 0) unaryObservers.splice(i, 1) }
}

/** 当前调用链的身份：{user, via:'http'|'ws'}；undefined = 本机 host 内部调用（放行）。 */
export function currentCaller() {
  return als.getStore()
}

// 同进程执法闸注册位：peer 插件（如 easy-admin-lock）借本桥的身份上下文判 RPC，
// 不必自己再包一次 typertGateway、也不必自己解析 cookie 身份。
//   gate.onUnary(endpoint, payload, caller) → {deny:{code,message}} | null   请求闸（一元面，HTTP）
//   gate.onStream(endpoint, payload, caller) → {deny:{code,message}} | null  请求闸（流面，WS mux）
//   gate.onUnaryResult(endpoint, payload, result, caller) → result           响应整形
// 两条载具都要挂：流 RPC 走 /api/remote.mux 不经过 dispatchRpc，只实现 onUnary 的黑名单
// 在流面形同虚设（onStream 未实现即放行该面，实现者与 onUnary 同口径）。
// 与只读观察位的区别：请求闸是执法链的一部分，闸自身抛异常按**拒绝**处理
// （fail-closed：宁可拦错一次，不可漏放一次）；响应整形只收窄可见内容，
// 出错按原样返回（写面另有请求闸兜着，漏看一次目录不构成放行）。
// 返回解绑函数。
const peerGates = []
export function registerRpcGate(gate) {
  peerGates.push(gate)
  return () => { const i = peerGates.indexOf(gate); if (i >= 0) peerGates.splice(i, 1) }
}

// ---- ws 包定位：插件被 link 在宿主树外，裸名解析不到宿主的 ws；
// 从宿主入口（argv[1] realpath 与 cwd 的祖先链）找 node_modules/ws，且必须是同一物理文件。
function locateWs() {
  if (process.env.EASY_WS_WS) return process.env.EASY_WS_WS
  const seeds = []
  try { seeds.push(fs.realpathSync(process.argv[1])) } catch {}
  seeds.push(process.cwd())
  const tried = new Set()
  for (const seed of seeds) {
    let dir = path.dirname(seed)
    for (let i = 0; i < 8 && dir !== path.dirname(dir); i++, dir = path.dirname(dir)) {
      const cand = path.join(dir, 'node_modules', 'ws')
      if (tried.has(cand)) break
      tried.add(cand)
      try {
        const entry = path.join(cand, 'index.js')
        if (fs.existsSync(entry)) return entry
      } catch {}
    }
  }
  return null
}

/**
 * 安装身份桥。policy 提供（均可缺省）：
 *   onUnary(endpoint, payload, caller) → {deny:{code,message}} | null         （请求闸）
 *   onUnaryResult(endpoint, payload, result, caller) → result                 （响应过滤）
 *   onStream(endpoint, payload, caller) → {deny} | null                       （WS 流闸）
 *   wrapDownlink(endpoint, payload, source, caller) → iterable                （流帧过滤）
 * opts: { userFrom(req)→user|null, wsGate:boolean, log(msg) }
 * 返回 { dispose, wsPatched:boolean }；形状不符直接 throw。
 */
export function installBridge(ctx, policy, opts) {
  const log = opts.log || (() => {})
  let waterDispose = null

  // ---- 1. HTTP /api 面（官方 waterfall；订阅=ctx.on，返回值必须传播 next() 的 promise）----
  waterDispose = ctx.on('connection/request', (req, res, next) => {
    const user = opts.userFrom(req) || null
    dbg(`waterfall ${req.method} ${req.url} user=${user && user.username}`)
    return als.run({ user, via: 'http' }, () => next())
  })

  // ---- 2. typertGateway 实例包装（执法点）----
  // 注意 ctx.inject 回调签名：入参是 services 代理，按服务名取属性（照官方 ctx.inject 用法）。
  let gateway = null
  const orig = {}
  ctx.inject(['typertGateway'], deps => {
    const gw = deps.typertGateway
    dbg(`inject fired: gw=${!!gw} dispatchRpc=${typeof gw?.dispatchRpc} openWireStream=${typeof gw?.openWireStream}`)
    if (typeof gw.dispatchRpc !== 'function' || typeof gw.openWireStream !== 'function') {
      throw new Error('easy-workspace: typertGateway 形状不符（dispatchRpc/openWireStream 缺失），拒绝挂载')
    }
    gateway = gw
    orig.dispatchRpc = gw.dispatchRpc.bind(gw)
    orig.openWireStream = gw.openWireStream.bind(gw)
    gw.dispatchRpc = async function (endpoint, payload, signal, peer) {
      const caller = currentCaller()
      dbg(`dispatchRpc ${endpoint} caller=${caller ? (caller.user ? caller.user.username : 'anon/' + caller.via) : 'none'}`)
      let eff = payload
      if (caller && policy.onUnary) {
        const v = await runAs(caller, () => policy.onUnary(endpoint, eff, caller))
        if (v && v.deny) return Promise.resolve({ ok: false, error: { code: v.deny.code || 'easy-workspace/denied', message: v.deny.message, details: {} } })
        // 请求改写：策略可以把参数换成权威值再交给官方逻辑（如目录浏览缺省填本人工作区根）。
        if (v && v.rewrite) { eff = v.rewrite; dbg(`dispatchRpc ${endpoint} 参数由策略改写`) }
      }
      // 同进程执法闸（peer 插件）：在本桥身份上下文里逐闸判准入；闸出错按拒绝处理。
      for (const g of peerGates.slice()) {
        if (!g || typeof g.onUnary !== 'function') continue
        let v
        try { v = runAs(caller, () => g.onUnary(endpoint, eff, caller)) }
        catch (e) {
          dbg(`peer gate error on ${endpoint}: ${e && e.message || e}`)
          return Promise.resolve({
            ok: false,
            error: { code: 'easy-lock/gate-error', message: `权限闸异常，已按拒绝处理：${e && e.message || e}`, details: {} },
          })
        }
        if (v && v.deny) {
          dbg(`peer gate deny ${endpoint} → ${v.deny.code || 'denied'}`)
          return Promise.resolve({
            ok: false,
            error: { code: v.deny.code || 'easy-lock/denied', message: v.deny.message || '无权限', details: {} },
          })
        }
      }
      const p = runAs(caller, () => orig.dispatchRpc(endpoint, eff, signal, peer))
      // 整形（onUnaryResult）只收窄可见性、不做执法；它的异常绝不能外溢——
      // 2026-12-03 现网 gate.js 原地 splice 冻结数组抛 TypeError，把 cordis 打成
      // fatal 整进程退出。整形失败就原样返回并记日志。
      const wrapped = policy.onUnaryResult && caller
        ? p.then(r => runAs(caller, () => {
          try { return policy.onUnaryResult(endpoint, eff, r, caller) }
          catch (e) { dbg(`result-shaper error on ${endpoint}: ${e && e.message || e}`); return r }
        }))
        : p
      // 同进程只读观察位（easy-always-allow 等）：不吞异常、不改结果、不影响执法链。
      if (caller && unaryObservers.length) {
        wrapped.then(r => {
          for (const fn of unaryObservers.slice()) {
            try { fn(endpoint, eff, r, caller) } catch { /* 观察者出错与执法无关 */ }
          }
        })
      }
      if (!peerGates.some(g => g && typeof g.onUnaryResult === 'function')) return wrapped
      // 响应整形：只收窄可见内容（如按角色过滤可选权限档目录），出错原样返回。
      return wrapped.then(r => {
        let cur = r
        for (const g of peerGates.slice()) {
          if (!g || typeof g.onUnaryResult !== 'function') continue
          try {
            const nx = runAs(caller, () => g.onUnaryResult(endpoint, eff, cur, caller))
            if (nx !== undefined) cur = nx
          } catch (e) { dbg(`peer result-filter error on ${endpoint}: ${e && e.message || e}`) }
        }
        return cur
      })
    }
    gw.openWireStream = async function (endpoint, payload, uplink, peer, signal, control, uplinkWindow) {
      const caller = currentCaller()
      if (caller && policy.onStream) {
        const v = await policy.onStream(endpoint, payload, caller)
        if (v && v.deny) {
          // dsh 网关目前把流面 reject 一律包成 gateway/internal（Error.code 不透传，
          // 见 README「流面 deny 的呈现口径」）；挂 code 是给网关未来支持时的前向兼容。
          const e = new Error(v.deny.message || v.deny.code)
          if (v.deny.code) e.code = v.deny.code
          return Promise.reject(e)
        }
      }
      // peer 闸的流面钩子（可选 onStream）：与一元面同一语义——流 RPC 走 /api/remote.mux
      // 这条载具，不跑 peer 闸就等于写面黑名单在这半侧形同虚设（easy-admin-lock 的
      // account/ 前缀就是第一个真正需要它的成员）。闸出错按拒绝处理，与 onUnary 同口径。
      if (caller) {
        for (const g of peerGates.slice()) {
          if (!g || typeof g.onStream !== 'function') continue
          let v
          try { v = runAs(caller, () => g.onStream(endpoint, payload, caller)) }
          catch (e) {
            dbg(`peer stream-gate error on ${endpoint}: ${e && e.message || e}`)
            return Promise.reject(new Error(`权限闸异常，已按拒绝处理：${e && e.message || e}`))
          }
          if (v && v.deny) {
            const e = new Error(v.deny.message || v.deny.code)
            if (v.deny.code) e.code = v.deny.code
            return Promise.reject(e)
          }
        }
      }
      const p = runAs(caller, () => orig.openWireStream(endpoint, payload, uplink, peer, signal, control, uplinkWindow))
      return policy.wrapDownlink && caller
        ? p.then(src => policy.wrapDownlink(endpoint, payload, src, caller))
        : p
    }
  })

  // ---- 3. ws 升级闸（默认要挂；装不上只降级 + 记日志，见下面的注释）----
  let wsPatched = false
  let wsRestore = null
  if (opts.wsGate) {
    let WSS = null
    let wsEntryUsed = ''
    try {
      const wsEntry = locateWs()
      if (!wsEntry) throw new Error('定位不到宿主 ws 包（EASY_WS_WS 可显式指定）')
      const req = createRequire(wsEntry)
      const ws = req(wsEntry)
      WSS = ws && ws.WebSocketServer
      if (!WSS || typeof WSS.prototype.handleUpgrade !== 'function') {
        throw new Error('ws.WebSocketServer.prototype.handleUpgrade 形状不符')
      }
      wsEntryUsed = wsEntry
    } catch (e) {
      // 装不上不抛：在这里抛会让整个 easy-workspace 挂不起来，连 HTTP 面的执法一起丢——
      // 丢的比得到的多。降级成「WS 面未挂闸」，由 index.js 打一条警告日志。
      WSS = null
      log(`easy-workspace: ws 升级闸装不上（${(e && e.message) || e}）`)
    }
    if (WSS && !WSS.prototype[PATCH_MARK]) {
      const origHU = WSS.prototype.handleUpgrade
      WSS.prototype.handleUpgrade = function (req, socket, head, cb) {
        let user = null
        try { user = opts.userFrom(req) } catch {}
        if (!user) {
          try { socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n') } catch {}
          socket.destroy()
          return
        }
        return origHU.call(this, req, socket, head, function (sock) {
          try {
            const origEmit = sock.emit
            sock.emit = function (ev, ...a) {
              if (ev === 'message') return als.run({ user, via: 'ws' }, () => origEmit.call(this, ev, ...a))
              return origEmit.call(this, ev, ...a)
            }
          } catch {}
          return cb.call(this, sock)
        })
      }
      WSS.prototype[PATCH_MARK] = true
      wsPatched = true
      wsRestore = () => { WSS.prototype.handleUpgrade = origHU; delete WSS.prototype[PATCH_MARK] }
      log(`easy-workspace: ws 升级闸已挂 ${wsEntryUsed}`)
    } else if (WSS) {
      wsPatched = true // 同进程重复 apply（如 fiber 重启）：闸已在位
    }
  }

  return {
    wsPatched,
    dispose() {
      try { waterDispose && waterDispose() } catch {}
      if (gateway) {
        try { gateway.dispatchRpc = orig.dispatchRpc; gateway.openWireStream = orig.openWireStream } catch {}
      }
      try { wsRestore && wsRestore() } catch {}
    },
  }
}

// 在指定身份上下文里执行 fn（fn 同步起步即可被 ALS 罩住；含异步延续）。
function runAs(caller, fn) {
  return caller ? als.run(caller, fn) : fn()
}
