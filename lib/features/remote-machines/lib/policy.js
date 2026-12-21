// easy-remote-machines 执法判定（纯函数，冒烟直接测）。
//
// 裁决对象：官方"执行主机"（旧称执行环境）的浏览器切换端点（typert 服务）：
//   <ns>state            (session)              主机菜单读取（响应侧过滤）
//   <ns>setSelection     (session, handle, cwd) 提交选择——必须执法
//   <ns>listDirectories  (handle, path)         远端目录浏览——限制可达范围
//   <ns>clearSelection   (session)              切回本机——放行，Host 面由 easy-workspace 围栏接管
// 命名空间 <ns> 随宿主版本变：dsh <=0.2.3-alpha.4 为 'environmentOption/'，
// dsh >=0.3.0-alpha.1 起整体改名 'execHostOption/'（官方 upgrade-guide
// exec-host-rename：包名、Cordis 服务、RPC 端点、错误码同步改名，语义不变）。
// 两个前缀同时匹配，跨版本都执法；只认一个前缀会在换版后静默失配、退化成放行。
// 会话归属（args.session 的越权）由 easy-workspace 闸执法；这里只管"哪台机器、哪个目录"。
//
// 非管理员口径：
//   - 只能操作绑定表里挂在自己名下的机器（handle = 'ssh-'+别名）；
//   - setSelection 的 cwd 必须落在该绑定的 rootPath 之内（写围栏的选点前提）；
//   - listDirectories 允许 rootPath 之内，以及通向 rootPath 的祖先目录
//     （官方目录浏览器从会话本地目录起步，不放开祖先就导航不到自己的根；
//     祖先层只暴露目录名——远端单账号下这本就同 uid 可读，不构成新泄漏面）；
//   - 总开关关闭时 setSelection 一律拒；
//   - 前缀下未来新增的未知端点默认拒（fail-closed）。
import path from 'node:path'

// 本执法面对象的全部命名空间（新旧宿主各一）。新增项一律追加，不删除历史项。
export const RPC_NAMESPACES = ['environmentOption/', 'execHostOption/']
/** @deprecated 历史别名，等价于 RPC_NAMESPACES[0]；端点判定一律走 isRemoteEndpoint / remoteMethod。 */
export const NS = RPC_NAMESPACES[0]
export function isRemoteEndpoint(endpoint) {
  return typeof endpoint === 'string' && RPC_NAMESPACES.some(ns => endpoint.startsWith(ns))
}
/** 端点所属命名空间下的方法名（state / setSelection / listDirectories / clearSelection …）；不属于本执法面对象返回 null。 */
export function remoteMethod(endpoint) {
  if (typeof endpoint !== 'string') return null
  const ns = RPC_NAMESPACES.find(v => endpoint.startsWith(v))
  return ns ? endpoint.slice(ns.length) : null
}

function normalizePosix(p) {
  if (typeof p !== 'string' || !p.startsWith('/')) return null
  const n = path.posix.normalize(p)
  return n
}
// p 是否在 root 之内（含 root 本身）。
export function insideRoot(root, p) {
  const n = normalizePosix(p)
  const r = normalizePosix(root)
  if (n === null || r === null) return false
  return n === r || n.startsWith(r + '/')
}
// p 是否在 root 之内，或为 root 的祖先目录（供目录浏览器逐级导航到根）。
export function reachable(root, p) {
  const n = normalizePosix(p)
  const r = normalizePosix(root)
  if (n === null || r === null) return false
  if (n === r || n.startsWith(r + '/')) return true
  return r.startsWith(n + '/') || n === '/'
}

// pc = { admin, enabled, bindings: [{handle, rootPath, enabled}] }
// 返回 null（放行）或 {deny:{code,message}}。
export function decideRemote(endpoint, args, pc) {
  const method = remoteMethod(endpoint)
  if (method === null) return null
  if (pc.admin) return null
  if (method === 'state' || method === 'clearSelection') return null
  const known = method === 'setSelection' || method === 'listDirectories'
  if (!pc.enabled) return { deny: { code: 'easy-remote-machines/disabled', message: '远程执行环境未开放，请联系管理员' } }
  if (!known) return { deny: { code: 'easy-remote-machines/unknown-endpoint', message: `未知的执行环境端点：${endpoint}` } }
  const usable = (pc.bindings || []).filter(b => b.enabled)
  const handle = args && args.handle
  if (typeof handle !== 'string' || !handle) {
    return { deny: { code: 'easy-remote-machines/unknown-machine', message: '无法确定目标机器，已按最小权限拒绝' } }
  }
  const bind = usable.find(b => b.handle === handle)
  if (!bind) return { deny: { code: 'easy-remote-machines/forbidden-machine', message: `你没有绑定这台远程机器：${handle}` } }
  if (method === 'listDirectories') {
    if (reachable(bind.rootPath, args.path)) return null
    return { deny: { code: 'easy-remote-machines/forbidden-path', message: `只能浏览你的目录（${bind.rootPath}）及其上级导航路径` } }
  }
  // setSelection
  if (insideRoot(bind.rootPath, args.cwd)) return null
  return { deny: { code: 'easy-remote-machines/forbidden-path', message: `只能选择你自己的目录（${bind.rootPath} 之下）` } }
}

// 主机菜单读取端点（<ns>state）的响应过滤：非管理员的主机列表只留绑定机器。
//
// 形参 result 是身份桥响应整形钩子交来的 dispatchRpc 返回值，即 envelope
// `{ok:true,value:{hosts,selection}}`（不是裸 value——admin-lock 的 filterCatalog、
// workspace 的 clampListing、schedule-fenced 的记账都按这个约定先解包）。
// 两种形状都兼容：只按裸值取 hosts 会静默不过滤（等于把全部已注册主机名回显给非管理员），
// 只认 envelope 则在钩子契约变动时同样静默失配，所以两条路都走。
export function filterStateResult(result, pc) {
  if (!result || typeof result !== 'object' || pc.admin) return result
  const wrapped = result.ok === true
  const state = wrapped ? result.value : result
  if (!state || !Array.isArray(state.hosts)) return result
  const allow = new Set((pc.bindings || []).filter(b => b.enabled).map(b => b.handle))
  const hosts = state.hosts.filter(h => h && allow.has(h.handle))
  if (hosts.length === state.hosts.length) return result
  return wrapped ? { ...result, value: { ...state, hosts } } : { ...state, hosts }
}
