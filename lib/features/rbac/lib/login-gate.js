// dsh-easy-account 全站登录门禁（纯逻辑，可脱离 dsh 单测）。
//
// 目标：不依赖部署层 nginx auth_request，account 自身就能挡住全站未登录请求。
// 挂宿主的 webserver/request（HTTP）与 webserver/upgrade（WS）瀑布，在路由分发之前裁决。
//
// 匿名白名单只放四类「还没登录就必须能打开」的入口：
// - /dsh-easy-account/check：登录探针（nginx auth_request 子请求也打它，必须放行以免自锁）
// - /dsh-easy-account/login：登录页
// - /dsh-easy-account/api/login、/logout：提交登录、注销
// - /?token=...：dsh 原生启动票换票（host-authentication-token 处理，顺序无关兜底）
// 静态资源（/assets、/plugins）与业务 API 一律要求会话，不再依赖 nginx 分流。
export const ANONYMOUS_PATHS = new Set([
  '/dsh-easy-account/check',
  '/dsh-easy-account/login',
  '/dsh-easy-account/api/login',
  '/dsh-easy-account/api/logout',
])

export function isAnonymousRequest(url) {
  const pathname = url && typeof url.pathname === 'string' ? url.pathname : '/'
  if (ANONYMOUS_PATHS.has(pathname)) return true
  return pathname === '/' && !!(url.searchParams && url.searchParams.has('token'))
}

/**
 * 未登录时的响应口径：页面请求 302 到登录页（与 nginx 原行为一致），
 * API / 非 HTML 请求 401 JSON（前端拿到 401 后自行跳登录页，不做 302）。
 * 返回 null 表示放行。
 */
export function loginGateDecision(req, user) {
  if (user) return null
  const url = new URL((req && req.url) || '/', 'http://x')
  if (isAnonymousRequest(url)) return null
  const accept = String((req && req.headers && req.headers.accept) || '')
  const wantsHtml = /\btext\/html\b/.test(accept)
  // 静态资源与 API 一律 401：给 JS/CSS 请求回 302 登录页只会拿到 HTML 解析失败。
  const isAsset = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/plugins/')
  if (wantsHtml && !isAsset && !url.pathname.startsWith('/api/')) {
    return { status: 302, location: `/dsh-easy-account/login?next=${encodeURIComponent(url.pathname + url.search)}` }
  }
  return { status: 401, body: { error: '未登录' } }
}
