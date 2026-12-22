// 登录设备的可读信息采集（纯逻辑，可脱离 dsh 单测）。
//
// 与 dsh 原生 dsh-auth-* 的关联方式：登录请求里携带的 dsh-auth-<sha256(authority)>
// cookie 是 dsh-host-authentication-token 签发的 v1.<base64url(JSON)>.<sig>；
// 这里只读出 payload 里的 nonce / authority / deviceKind 作为关联标识，
// 不做验签、不用于任何授权决策——授权仍由 dsh 原生 cookie 与 account 会话各自负责。
// nonce 与 dsh Device Hub 的登录指纹一一对应，续期与标签页重连后保持不变。

const UA_BROWSERS = [
  [/Edg\/([\d.]+)/, 'Edge'],
  [/OPR\/([\d.]+)/, 'Opera'],
  [/Firefox\/([\d.]+)/, 'Firefox'],
  [/Chrome\/([\d.]+)/, 'Chrome'],
  [/Version\/([\d.]+).*Safari\//, 'Safari'],
]

function decodePayload(raw) {
  const parts = String(raw || '').split('.')
  if (parts.length !== 3 || parts[0] !== 'v1' && parts[0] !== 'v2') return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = '='.repeat((4 - b64.length % 4) % 4)
    const obj = JSON.parse(Buffer.from(b64 + pad, 'base64').toString('utf8'))
    return obj && typeof obj === 'object' ? obj : null
  } catch {
    return null
  }
}

/** 从 Cookie 请求头里取 dsh 原生启动票换来的那份浏览器登录指纹。 */
export function parseDshAuthCookie(cookieHeader) {
  const header = String(cookieHeader || '')
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const name = part.slice(0, idx).trim()
    if (!name.startsWith('dsh-auth-')) continue
    const payload = decodePayload(part.slice(idx + 1).trim())
    if (payload && typeof payload.nonce === 'string') {
      return {
        authority: String(payload.authority || ''),
        nonce: payload.nonce,
        deviceKind: String(payload.deviceKind || ''),
        loginAt: Number(payload.loginAt) || 0,
      }
    }
  }
  return null
}

function unquote(value) {
  return String(value || '').trim().replace(/^"|"$/g, '')
}

function parseClientHints(headers) {
  const platform = unquote(headers['sec-ch-ua-platform']).toLowerCase()
  const model = unquote(headers['sec-ch-ua-model'])
  const uaList = String(headers['sec-ch-ua'] || '')
  let browser = ''
  const hints = [...uaList.matchAll(/"?([^";]+)"?\s*;\s*v="?([\d.]+)"?/g)]
    .map(m => ({ name: m[1].trim(), version: m[2] }))
    .filter(item => item.name && !/^Not[ _]A[ _]Brand$/i.test(item.name) && !/^Chromium$/i.test(item.name))
  if (hints.length) browser = `${hints[0].name} ${hints[0].version}`
  return { platform, model, browser }
}

function parseUserAgent(ua) {
  let platform = ''
  if (/iPhone|iPad|iPod/i.test(ua)) platform = 'ios'
  else if (/Android/i.test(ua)) platform = 'android'
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macos'
  else if (/Windows/i.test(ua)) platform = 'windows'
  else if (/Linux/i.test(ua)) platform = 'linux'
  let browser = ''
  for (const [re, name] of UA_BROWSERS) {
    const m = re.exec(ua)
    if (m) { browser = `${name} ${m[1].split('.')[0]}`; break }
  }
  return { platform, browser }
}

const PLATFORM_LABEL = {
  macos: 'macOS', windows: 'Windows', linux: 'Linux', android: 'Android', ios: 'iOS',
}

/** 生成「macOS · Chrome 131」这样的展示标签，不泄露完整 UA。 */
export function deviceLabelOf(headers) {
  const hints = parseClientHints(headers)
  const ua = parseUserAgent(String(headers['user-agent'] || ''))
  const platform = hints.platform || ua.platform
  const browser = hints.browser || ua.browser
  const parts = []
  if (hints.model) parts.push(hints.model)
  else if (platform === 'ios' && /iPad/i.test(String(headers['user-agent'] || ''))) parts.push('iPad')
  parts.push(PLATFORM_LABEL[platform] || (platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : ''))
  if (browser) parts.push(browser)
  return parts.filter(Boolean).join(' · ') || '未知设备'
}

export function deviceKindOf(headers) {
  const mobile = headers['sec-ch-ua-mobile'] === '?1' || /Mobile|iPhone|Android/i.test(String(headers['user-agent'] || ''))
  const platform = unquote(headers['sec-ch-ua-platform']).toLowerCase()
  if (/Electron/i.test(String(headers['user-agent'] || '')) || /Electron/i.test(unquote(headers['sec-ch-ua']))) return 'desktop'
  if (mobile || platform === 'android' || platform === 'ios') return 'phone'
  if (/iPad|Tablet/i.test(String(headers['user-agent'] || ''))) return 'tablet'
  if (platform) return 'browser'
  return 'unknown'
}

export function clientIpOf(req) {
  const real = String(req && req.headers && req.headers['x-real-ip'] || '').trim()
  if (real) return real
  const fwd = String(req && req.headers && req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  if (fwd) return fwd
  const addr = String(req && req.socket && req.socket.remoteAddress || '').replace(/^::ffff:/, '')
  return addr || ''
}

/** 登录时写入 sessions 行的设备快照。 */
export function collectDeviceMeta(req) {
  const headers = (req && req.headers) || {}
  const dsh = parseDshAuthCookie(headers.cookie)
  return {
    deviceLabel: deviceLabelOf(headers),
    deviceKind: dsh && dsh.deviceKind ? dsh.deviceKind : deviceKindOf(headers),
    userAgent: String(headers['user-agent'] || '').slice(0, 512),
    clientIp: clientIpOf(req),
    dshNonce: dsh ? dsh.nonce : '',
    authority: dsh ? dsh.authority : '',
  }
}
