// easy-workspace-files：工作区文件浏览（只读）——服务端半侧。
//
// 对外契约（浏览器，全部只读；v1 无写操作）：
//   GET  /easy-workspace-files/api/list?ws=<id>&path=<rel>   目录列表
//     → { ws:{id,name,path}, path, parent, entries:[{name,rel,type,size,mtimeMs}], truncated }
//   GET  /easy-workspace-files/api/read?ws=<id>&path=<rel>   文本读取
//     → { name, size, mtimeMs, truncated, binary, content }
//   GET  /easy-workspace-files/api/raw?ws=<id>&path=<rel>[&dl=1]
//     图片/PDF/纯文本原样字节（扩展名白名单）；dl=1 时 Content-Disposition: attachment。
//   POST /easy-workspace-files/api/highlight?ws=<id>  body {lang, text}
//     → { lang, colors:[[lightHex,darkHex],...], lines:[[[text,colorIdx?],...],...] }
//     Shiki（TextMate 语法，VS Code 同款引擎）服务端分词；lang 不在白名单时返回
//     lines:null（客户端退化纯文本）。双主题一次返回，客户端按 body[data-ds-dark-theme] 选色。
//
// 鉴权（与 easy-workspace 数据面闸同一套归属口径）：
//   1) dsh-easy-account 会话 cookie 认人；
//   2) ws id → 注册表行，行的 path 必须落在该用户可访问根内（admin 不受限）；
//   3) path 参数是相对工作区根的相对路径，realpath 后必须仍在工作区 realpath 内
//      （防 `..` 与符号链接逃逸）。
import { rbac } from '../rbac/index.js'
import { registry } from '../workspace/index.js'
import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import path from 'node:path'

// 套件内部件：name/inject 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
export const inject = ['webServer']

const LIST_LIMIT = 5000          // 单次列表条目上限
const READ_DEFAULT = 512 * 1024  // 文本读取默认上限
const READ_MAX = 2 * 1024 * 1024 // 文本读取硬上限
const SNIFF_BYTES = 8192         // 二进制嗅探窗口
const RAW_MAX = 32 * 1024 * 1024 // raw 端点单文件上限
const HL_TEXT_MAX = 1024 * 1024  // highlight 端点单次文本上限
const HL_CACHE_MAX = 32          // highlight 结果缓存条数
// highlight 语言白名单（shiki bundledLanguage id）。客户端只发这里的 id；
// 白名单同时挡住对 loadLanguage 的任意入参。
const HL_LANGS = new Set([
  'javascript', 'typescript', 'tsx', 'jsx', 'vue', 'python', 'bash', 'shellscript',
  'go', 'rust', 'java', 'kotlin', 'c', 'cpp', 'csharp', 'swift', 'dart', 'ruby', 'php',
  'lua', 'perl', 'r', 'haskell', 'elixir', 'sql', 'json', 'jsonc', 'yaml', 'toml', 'ini',
  'properties', 'css', 'scss', 'less', 'html', 'xml', 'svg', 'markdown', 'diff',
  'dockerfile', 'makefile', 'graphql', 'plaintext',
])
// raw 端点扩展名白名单 → Content-Type（只放行可安全内联展示的类型）
const RAW_TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.bmp': 'image/bmp', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
}

// ---------- Shiki 高亮（懒加载：首个 highlight 请求才 import，插件启动零开销）----------
const HL_THEMES = { light: 'github-light', dark: 'github-dark' }
let hlState = null // Promise<{ highlighter, loaded:Set<string>, cache:Map }>
let hlQueue = Promise.resolve() // 分词是同步 CPU 活，串行化防单请求卡死事件循环

function getHlState() {
  if (!hlState) {
    hlState = (async () => {
      const shiki = await import('shiki')
      const highlighter = await shiki.createHighlighter({ themes: [HL_THEMES.light, HL_THEMES.dark], langs: [] })
      return { highlighter, loaded: new Set(), cache: new Map() }
    })().catch(e => { hlState = null; throw e })
  }
  return hlState
}

// tokens → 调色板压缩载荷：token 只带 colors 下标，双主题色一次下发。
function tokensToPayload(tok) {
  const palette = new Map()
  const colors = []
  const colorIdx = style => {
    const l = style && style['--shiki-light']
    const d = style && style['--shiki-dark']
    if (!l && !d) return null
    const key = l + '|' + d
    let i = palette.get(key)
    if (i === undefined) { i = colors.length; colors.push([l || null, d || l]); palette.set(key, i) }
    return i
  }
  const lines = tok.tokens.map(line => line.map(t => {
    const c = colorIdx(t.htmlStyle)
    return c === null ? [t.content] : [t.content, c]
  }))
  return { colors, lines }
}

async function highlightOnce(state, lang, text) {
  const key = lang + '\u0000' + text
  const hit = state.cache.get(key)
  if (hit) return hit
  if (!state.loaded.has(lang)) { await state.highlighter.loadLanguage(lang); state.loaded.add(lang) }
  const tok = state.highlighter.codeToTokens(text, { lang, defaultColor: false, themes: HL_THEMES })
  const out = { lang, ...tokensToPayload(tok) }
  if (state.cache.size >= HL_CACHE_MAX) state.cache.clear()
  state.cache.set(key, out)
  return out
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let n = 0
    req.on('data', c => {
      n += c.length
      if (n > limit) { reject(Object.assign(new Error('body 过大'), { status: 413 })); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-workspace-files] ${message}`) }
  }

  const json = (res, code, body) => {
    const buf = Buffer.from(JSON.stringify(body))
    res.writeHead(code, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      'cache-control': 'no-store',
    })
    res.end(buf)
  }

  // 解析并鉴权一次请求：返回 { user, row, rootPath, rel } 或直接写响应并返回 null。
  async function authorize(req, res, q) {
    const user = rbac.userFrom(req)
    if (!user) { json(res, 401, { error: '未登录' }); return null }
    const id = Number(q.get('ws'))
    if (!Number.isInteger(id) || id <= 0) { json(res, 400, { error: '缺少 ws 参数' }); return null }
    const row = registry.getById(id)
    if (!row) { json(res, 404, { error: '工作区不存在' }); return null }
    const roots = registry.rootsForUser(user) // null = admin 不受限
    if (roots && !roots.some(r => row.path === r || row.path.startsWith(r + path.sep))) {
      json(res, 403, { error: '不是你的工作区' })
      return null
    }
    const relRaw = String(q.get('path') || '')
    if (relRaw.split('/').some(s => s === '..')) { json(res, 403, { error: '非法路径' }); return null }
    return { user, row, rel: relRaw.replace(/^\/+/, '') }
  }

  // realpath 包含性检查：目标与根都必须存在；目标必须就是根或在根内。
  async function resolveInside(rootPath, rel) {
    const target = path.resolve(rootPath, '.' + path.sep + rel)
    let realRoot, realTarget
    try { realRoot = await fs.realpath(rootPath) } catch { return { error: 404, message: '工作区目录不存在' } }
    try { realTarget = await fs.realpath(target) } catch { return { error: 404, message: '路径不存在' } }
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
      return { error: 403, message: '路径越出工作区' }
    }
    return { realTarget }
  }

  async function api(req, res) {
    const method = req.method || 'GET'
    const url = new URL(req.url, 'http://x')
    const seg = url.pathname.slice('/easy-workspace-files/api'.length).split('/').filter(Boolean)
    const q = url.searchParams

    if (seg[0] === 'highlight') {
      if (method !== 'POST') return json(res, 405, { error: 'highlight 需要 POST' })
      const authHl = await authorize(req, res, q) // 文本在 body 里，仍要求登录且 ws 归属可见（防匿名烧 CPU）
      if (!authHl) return
      let payload
      try { payload = JSON.parse(await readBody(req, HL_TEXT_MAX + 65536)) }
      catch (e) { return json(res, e && e.status || 400, { error: String((e && e.message) || e) }) }
      const lang = String(payload.lang || '')
      const text = typeof payload.text === 'string' ? payload.text : ''
      if (!text) return json(res, 400, { error: 'text 为空' })
      if (text.length > HL_TEXT_MAX) return json(res, 413, { error: '文本过大（上限 1MB）' })
      if (!HL_LANGS.has(lang)) return json(res, 200, { lang: null, colors: [], lines: null })
      try {
        const state = await getHlState()
        const job = hlQueue.then(() => highlightOnce(state, lang, text))
        hlQueue = job.catch(() => {})
        return json(res, 200, await job)
      } catch (e) {
        log(`easy-workspace-files highlight error: ${e && e.stack || e}`)
        return json(res, 502, { error: '高亮失败：' + String((e && e.message) || e) })
      }
    }

    if (method !== 'GET') return json(res, 405, { error: '只读接口' })
    const auth = await authorize(req, res, q)
    if (!auth) return
    const { row, rel } = auth

    if (seg[0] === 'list') {
      const r = await resolveInside(row.path, rel)
      if (r.error) return json(res, r.error, { error: r.message })
      const dirents = await fs.readdir(r.realTarget, { withFileTypes: true })
      let truncated = false
      let listed = dirents
      if (listed.length > LIST_LIMIT) { listed = listed.slice(0, LIST_LIMIT); truncated = true }
      const entries = []
      for (const d of listed) {
        const childRel = rel ? rel + '/' + d.name : d.name
        let size = 0
        let mtimeMs = 0
        try {
          const st = await fs.stat(path.join(r.realTarget, d.name))
          size = st.isFile() ? st.size : 0
          mtimeMs = st.mtimeMs
        } catch { /* 竞态删除：尺寸给 0 */ }
        const type = d.isDirectory() ? 'dir' : d.isFile() ? 'file' : d.isSymbolicLink() ? 'link' : 'other'
        // link 指向性归并：list 只报条目类型，stat 已跟随符号链接（大小按目标算）。
        entries.push({ name: d.name, rel: childRel, type, size, mtimeMs })
      }
      entries.sort((a, b) => (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1) || a.name.localeCompare(b.name))
      return json(res, 200, {
        ws: { id: row.id, name: row.name, path: row.path },
        path: rel,
        parent: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '',
        entries,
        truncated,
      })
    }

    if (seg[0] === 'raw') {
      const download = q.get('dl') === '1'
      const ext = path.extname(rel).toLowerCase()
      // 内联展示只放行可安全渲染的类型；dl=1 是附件下载（octet-stream），任意文件放行
      const type = download ? 'application/octet-stream' : RAW_TYPES[ext]
      if (!type) return json(res, 415, { error: '该类型不支持原样读取' })
      const r = await resolveInside(row.path, rel)
      if (r.error) return json(res, r.error, { error: r.message })
      const st = await fs.stat(r.realTarget)
      if (!st.isFile()) return json(res, 400, { error: '不是普通文件' })
      if (st.size > RAW_MAX) return json(res, 413, { error: '文件过大（上限 ' + Math.floor(RAW_MAX / 1048576) + 'MB）' })
      const headers = {
        'content-type': type,
        'content-length': st.size,
        'cache-control': 'private, max-age=60',
        // SVG 经 <img> 引用不执行脚本，这里再兜一层 CSP 防直接导航打开
        'content-security-policy': "default-src 'none'; img-src 'self' data:",
        'x-content-type-options': 'nosniff',
      }
      if (download) {
        headers['content-disposition'] = 'attachment; filename="' + encodeURIComponent(path.basename(r.realTarget)) + '"'
      }
      res.writeHead(200, headers)
      const stream = createReadStream(r.realTarget).once('error', () => res.destroy())
      stream.pipe(res)
      return
    }

    if (seg[0] === 'read') {
      const r = await resolveInside(row.path, rel)
      if (r.error) return json(res, r.error, { error: r.message })
      const st = await fs.stat(r.realTarget)
      if (!st.isFile()) return json(res, 400, { error: '不是普通文件' })
      const want = Math.min(Number(q.get('maxBytes')) || READ_DEFAULT, READ_MAX)
      const handle = await fs.open(r.realTarget, 'r')
      try {
        const cap = Math.min(st.size, want)
        const buf = Buffer.alloc(cap)
        await handle.read(buf, 0, cap, 0)
        let binary = false
        const sniff = buf.subarray(0, Math.min(buf.length, SNIFF_BYTES))
        for (const byte of sniff) { if (byte === 0) { binary = true; break } }
        if (binary) {
          return json(res, 200, { name: path.basename(r.realTarget), size: st.size, mtimeMs: st.mtimeMs, truncated: false, binary: true, content: null })
        }
        // 截断可能切在多字节字符中间：丢掉尾部残缺字节。
        let text = buf.toString('utf8')
        if (st.size > cap) text = text.replace(/\uFFFD+$/, '')
        return json(res, 200, {
          name: path.basename(r.realTarget),
          size: st.size,
          mtimeMs: st.mtimeMs,
          truncated: st.size > cap,
          binary: false,
          content: text,
        })
      } finally {
        await handle.close()
      }
    }

    return json(res, 404, { error: 'not found' })
  }

  // auth:'anonymous'：dsh >=0.2.3-alpha 起 webServer 路由默认准入要求机器票；本插件的
  // 文件 API 在 handler 内用 dsh-easy-account-session 身份自行执法，须对未持票客户端可达。旧宿主忽略该字段。
  const route = ctx.webServer.register({
    kind: 'prefix',
    path: '/easy-workspace-files/api',
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        await api(req, res)
      } catch (e) {
        log(`easy-workspace-files api error: ${e && e.stack || e}`)
        if (!res.headersSent) json(res, 500, { error: String(e && e.message || e) })
      }
    },
  })
  ctx.effect(() => () => route())
  log('easy-workspace-files: 只读文件端点已挂载（list/read/raw/highlight）')
}
