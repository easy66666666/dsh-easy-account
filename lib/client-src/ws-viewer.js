// easy-ws-viewer 件客户端：easy-workspace-files.viewer 插槽（single/root）的文件查看器。
// 「文件」tab 右侧滑出面板里渲染：代码语法高亮（服务端 Shiki/TextMate 分词，见
// easy-workspace-files 的 highlight 端点；客户端只按双色调色板上色）、markdown 渲染
// （标题/列表/代码块/表格/链接）、图片与 PDF（走 raw 端点）、复制/下载/刷新/关闭。
// 官方预览组件按架构只渲染在会话前台停靠面上，无法内嵌插件页，所以这里完全自绘。
// 数据走 /easy-workspace-files/api/{read,raw,highlight}（鉴权在服务端，同 easy-workspace 归属口径）。
window.__ModuleLoader__.load({
  id: `easy-ws-viewer`,
  factory: require => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var useState = React.useState
    var useEffect = React.useEffect
    var useMemo = React.useMemo

    var VIEWER_SLOT = `easy-workspace-files.viewer`
    var LINE_CAP = 2000     // 纯代码渲染行数上限（超出截断，全文可复制/下载）
    var MD_CAP = 4000       // markdown 行数上限
    var READ_MAX = 2097152  // 单次读取上限（与服务端 READ_MAX 对齐）

    var IMAGE_EXTS = { png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, bmp: 1, ico: 1, svg: 1 }

    var css = [
      // 官方宿主没有全局 box-sizing 重置，含 padding 的定宽容器必须自己声明 border-box
      `.ewv,.ewv-head,.ewv-acts,.ewv-name,.ewv-meta,.ewv-dim,.ewv-dl,.ewv-body,.ewv-pre,.ewv-ln,.ewv-md,.ewv-imgwrap,.ewv-img,.ewv-iframe{box-sizing:border-box}`,
      `.ewv{flex-direction:column;width:100%;height:100%;min-height:0;display:flex}`,
      `.ewv-head{border-bottom:.5px solid var(--dsw-alias-border-l2);flex-direction:row;align-items:center;gap:10px;padding:8px 12px;display:flex}`,
      `.ewv-name{font-size:14px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.ewv-meta{color:var(--dsw-alias-label-tertiary);flex-shrink:0;font-size:12px;font-family:var(--dsw-typography-font-mono,monospace)}`,
      `.ewv-acts{align-items:center;gap:6px;margin-left:auto;display:flex;flex-shrink:0}`,
      `.ewv-body{flex:1;min-height:0;overflow:auto;padding:8px 0}`,
      `.ewv-pre{font-size:13px;font-family:var(--dsw-typography-font-mono,monospace);margin:0;padding:0 12px;line-height:20px;tab-size:4}`,
      `.ewv-ln{color:var(--dsw-alias-label-quaternary);text-align:right;min-width:36px;padding-right:12px;display:inline-block;user-select:none}`,
      `.ewv-dim{color:var(--dsw-alias-label-tertiary);padding:10px 12px;font-size:14px}`,
      // 图片/PDF
      `.ewv-imgwrap{justify-content:center;align-items:center;flex:1;min-height:0;padding:12px;display:flex;overflow:auto}`,
      `.ewv-img{border-radius:var(--dsw-radius-sm,6px);max-width:100%;max-height:100%;object-fit:contain}`,
      `.ewv-iframe{background:var(--dsw-alias-bg-base);border:0;flex:1;min-height:0;width:100%}`,
      // markdown
      `.ewv-md{color:var(--dsw-alias-label-primary);font-size:14px;line-height:24px;padding:4px 16px 16px}`,
      `.ewv-md h1,.ewv-md h2,.ewv-md h3,.ewv-md h4{font-weight:700;margin:18px 0 8px;line-height:1.35}`,
      `.ewv-md h1{border-bottom:.5px solid var(--dsw-alias-border-l2);padding-bottom:6px;font-size:22px}`,
      `.ewv-md h2{border-bottom:.5px solid var(--dsw-alias-border-l1);padding-bottom:4px;font-size:18px}`,
      `.ewv-md h3{font-size:16px}`,
      `.ewv-md h4,.ewv-md h5,.ewv-md h6{font-size:14px}`,
      `.ewv-md p{margin:8px 0}`,
      `.ewv-md ul,.ewv-md ol{margin:8px 0;padding-left:24px}`,
      `.ewv-md li{margin:3px 0}`,
      `.ewv-md blockquote{border-left:3px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);margin:10px 0;padding:2px 0 2px 12px}`,
      `.ewv-md hr{border:none;border-top:.5px solid var(--dsw-alias-border-l2);margin:14px 0}`,
      `.ewv-md code{background:var(--dsw-alias-bg-layer-2);border-radius:4px;padding:1px 5px;font-size:12.5px;font-family:var(--dsw-typography-font-mono,monospace)}`,
      `.ewv-md pre{background:var(--dsw-alias-bg-layer-2);border-radius:var(--dsw-radius-md,8px);margin:10px 0;padding:10px 12px;overflow:auto}`,
      `.ewv-md pre code{background:none;padding:0;font-size:12.5px;line-height:20px}`,
      `.ewv-md a{color:var(--dsw-alias-link);cursor:pointer;text-decoration:none}`,
      `.ewv-md a:hover{text-decoration:underline}`,
      `.ewv-md img{max-width:100%}`,
      `.ewv-md table{border-collapse:collapse;margin:10px 0;font-size:13px}`,
      `.ewv-md th,.ewv-md td{border:.5px solid var(--dsw-alias-border-l2);padding:4px 10px;text-align:left}`,
      `.ewv-md th{background:var(--dsw-alias-bg-layer-2);font-weight:600}`,
      `.ewv-dl{color:var(--dsw-alias-label-primary);align-items:center;display:inline-flex}`,
      `.ewv-dl:hover{text-decoration:none}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-ws-viewer/viewer.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.dataset.plugin = `easy-ws-viewer`
      tag.dataset.pluginCss = `easy-ws-viewer/viewer.css`
      tag.textContent = css
      document.head.appendChild(tag)
    }

    function formatSize(n) {
      if (n == null) return ``
      var units = [`B`, `KB`, `MB`, `GB`]
      var i = 0, v = n
      while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1 }
      return (i === 0 ? v : v.toFixed(1)) + units[i]
    }
    function fmtTime(ms) {
      if (!ms) return ``
      var d = new Date(ms)
      function p(n) { return (n < 10 ? `0` : ``) + n }
      return d.getFullYear() + `-` + p(d.getMonth() + 1) + `-` + p(d.getDate()) + ` ` + p(d.getHours()) + `:` + p(d.getMinutes())
    }
    function extOf(name) {
      var i = String(name || ``).lastIndexOf(`.`)
      return i < 0 ? `` : String(name).slice(i + 1).toLowerCase()
    }

    // ---------- 语法高亮：服务端 Shiki 分词（/api/highlight），客户端按双色调色板上色 ----------
    // 扩展名 → shiki bundledLanguage id；不在表内（含纯文本类）直接渲染纯文本，不发请求。
    var EXT2LANG = {
      js: `javascript`, jsx: `javascript`, mjs: `javascript`, cjs: `javascript`,
      ts: `typescript`, tsx: `typescript`, vue: `vue`,
      py: `python`, pyw: `python`, sh: `bash`, bash: `bash`, zsh: `bash`,
      go: `go`, rs: `rust`, java: `java`, kt: `kotlin`, kts: `kotlin`,
      c: `c`, h: `c`, cpp: `cpp`, cc: `cpp`, cxx: `cpp`, hpp: `cpp`, hh: `cpp`,
      cs: `csharp`, swift: `swift`, dart: `dart`, rb: `ruby`, php: `php`,
      lua: `lua`, pl: `perl`, pm: `perl`, r: `r`, hs: `haskell`,
      ex: `elixir`, exs: `elixir`, sql: `sql`,
      json: `json`, jsonc: `jsonc`, json5: `jsonc`, yml: `yaml`, yaml: `yaml`,
      toml: `toml`, ini: `ini`, conf: `ini`, properties: `properties`,
      css: `css`, scss: `scss`, less: `less`, html: `html`, htm: `html`,
      xml: `xml`, md: `markdown`, markdown: `markdown`, mdx: `markdown`,
      diff: `diff`, patch: `diff`, mk: `makefile`, graphql: `graphql`, gql: `graphql`,
    }
    // markdown 围栏语言名别名（作者常写的简称）
    var FENCE_ALIAS = {
      js: `javascript`, mjs: `javascript`, cjs: `javascript`, node: `javascript`,
      ts: `typescript`, py: `python`, rb: `ruby`, yml: `yaml`, md: `markdown`,
      shell: `bash`, console: `bash`, ps1: `powershell`,
      golang: `go`, rustlang: `rust`, "c++": `cpp`, "c#": `csharp`,
      objc: `objective-c`, docker: `dockerfile`, gql: `graphql`, text: `plaintext`, txt: `plaintext`,
    }
    function codeLangOf(ext) { return EXT2LANG[String(ext || ``).toLowerCase()] || `` }
    function fenceLangOf(name) {
      var k = String(name || ``).toLowerCase()
      if (!k) return ``
      return FENCE_ALIAS[k] || EXT2LANG[k] || ``
    }

    var HL_CACHE = new Map()     // cacheKey -> highlight 载荷（colors+lines）
    var HL_INFLIGHT = new Map()  // cacheKey -> Promise（并发去重）
    function requestHighlight(wsId, lang, text, cacheKey) {
      var hit = HL_CACHE.get(cacheKey)
      if (hit) return Promise.resolve(hit)
      var inflight = HL_INFLIGHT.get(cacheKey)
      if (inflight) return inflight
      var p = fetch(`/easy-workspace-files/api/highlight?ws=` + wsId, {
        method: `POST`, credentials: `same-origin`,
        headers: { 'content-type': `application/json` },
        body: JSON.stringify({ lang: lang, text: text }),
      }).then(function (r) { return r.ok ? r.json() : null })
        .then(function (d) {
          HL_INFLIGHT.delete(cacheKey)
          if (d && d.lines) {
            if (HL_CACHE.size > 60) HL_CACHE.clear()
            HL_CACHE.set(cacheKey, d)
            return d
          }
          return null
        })
        .catch(function () { HL_INFLIGHT.delete(cacheKey); return null })
      HL_INFLIGHT.set(cacheKey, p)
      return p
    }
    // 拉取 highlight 载荷；lang 空或失败返回 null（渲染方退化为纯文本）。
    function useHighlight(wsId, lang, text, cacheKey) {
      var s = useState(null)
      useEffect(function () {
        if (!lang || text == null) { s[1](null); return }
        var dead = false
        requestHighlight(wsId, lang, text, cacheKey).then(function (d) { if (!dead) s[1](d) })
        return function () { dead = true }
      }, [wsId, lang, text, cacheKey])
      return s[0]
    }
    // 官方暗色主题标记是 body[data-ds-dark-theme]（见宿主 CSS），订阅它做到主题切换即时换色。
    function useIsDark() {
      function read() { return typeof document !== `undefined` && !!document.body && document.body.hasAttribute(`data-ds-dark-theme`) }
      var s = useState(read)
      useEffect(function () {
        if (typeof MutationObserver === `undefined` || typeof document === `undefined`) return
        var mo = new MutationObserver(function () { s[1](read()) })
        mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: [`data-ds-dark-theme`] })
        return function () { mo.disconnect() }
      }, [])
      return s[0]
    }
    // 一行 token → 上色 span 数组；无 highlight 数据时整行单 span 不着色。
    function tokenSpans(row, colors, dark) {
      return row.map(function (tk, j) {
        var c = tk.length > 1 ? colors[tk[1]] : null
        return jsx(`span`, { style: c ? { color: dark ? c[1] : c[0] } : undefined, children: tk[0] }, j)
      })
    }
    function plainRows(lines) {
      return lines.map(function (l) { return l ? [[l]] : [] })
    }

    function CodeRows(props) {
      var cap = props.cap || LINE_CAP
      var cut = useMemo(function () {
        var lines = String(props.code).split(`\n`)
        return lines.length > cap ? lines.slice(0, cap) : lines
      }, [props.code, cap])
      var joined = useMemo(function () { return cut.join(`\n`) }, [cut])
      var lang = codeLangOf(props.ext)
      var hl = useHighlight(props.wsId, lang, joined, props.cacheKey || (props.wsId + `|c|` + lang))
      var dark = useIsDark()
      // highlight 行数与渲染行数不一致（极端竞态）时整段退化纯文本，避免错位上色。
      var rows = hl && hl.lines.length === cut.length ? hl.lines : plainRows(cut)
      return jsx(`div`, { className: `ewv-body`, children: jsxs(`pre`, { className: `ewv-pre`, children: [
        rows.map(function (row, i) {
          return jsxs(`div`, { children: [
            props.gutter === false ? null : jsx(`span`, { className: `ewv-ln`, children: String(i + 1) }, `n`),
            row.length === 0 ? jsx(`span`, { children: ` ` }) : tokenSpans(row, hl ? hl.colors : [], dark),
          ] }, i)
        }),
        cut.length < String(props.code).split(`\n`).length
          ? jsx(`div`, { className: `ewv-dim`, children: `仅渲染前 ` + cap + ` 行，全文请复制/下载。` }) : null,
      ] }) })
    }

    // markdown 围栏代码块：独立组件（每块一个 highlight 请求，缓存按 语言+内容）。
    function FenceCode(props) {
      var code = props.code
      var lang = fenceLangOf(props.lang)
      var key = `f|` + lang + `|` + code.length + `|` + code.slice(0, 200)
      var hl = useHighlight(props.wsId, lang === `plaintext` ? `` : lang, code, key)
      var dark = useIsDark()
      var lines = useMemo(function () { return code.split(`\n`) }, [code])
      var rows = hl && hl.lines.length === lines.length ? hl.lines : plainRows(lines)
      return jsx(`pre`, { children: jsx(`code`, { children: rows.map(function (row, ri) {
        return jsxs(`span`, { children: [
          row.length === 0 ? jsx(`span`, { children: `` }, `e`) : tokenSpans(row, hl ? hl.colors : [], dark),
          `\n`,
        ] }, ri)
      }) }) })
    }

    // ---------- markdown 渲染（标题/列表/引用/代码块/表格/hr + 行内 strong/em/code/link/img）----------
    function inlineNodes(text) {
      var out = [], key = 0
      var re = /(!?\[[^\]]*\]\([^)\s]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|~~[^~\n]+~~)/g
      var last = 0, m
      function plain(s) { if (s) out.push(s) }
      while ((m = re.exec(text))) {
        plain(text.slice(last, m.index))
        var tok = m[0]
        if (tok[0] === `!` && tok[1] === `[`) {
          var im = /!\[([^\]]*)\]\(([^)\s]+)\)/.exec(tok)
          if (im) out.push(jsx(`img`, { src: im[2], alt: im[1] }, key++))
        } else if (tok[0] === `[`) {
          var lm = /\[([^\]]*)\]\(([^)\s]+)\)/.exec(tok)
          if (lm) out.push(jsx(`a`, { href: lm[2], target: `_blank`, rel: `noreferrer`, children: lm[1] }, key++))
        } else if (tok[0] === `\u0060`) {
          out.push(jsx(`code`, { children: tok.slice(1, -1) }, key++))
        } else if (tok[0] === `*` && tok[1] === `*`) {
          out.push(jsx(`strong`, { children: inlineNodes(tok.slice(2, -2)) }, key++))
        } else if (tok[0] === `*`) {
          out.push(jsx(`em`, { children: inlineNodes(tok.slice(1, -1)) }, key++))
        } else if (tok[0] === `~`) {
          out.push(jsx(`del`, { children: inlineNodes(tok.slice(2, -2)) }, key++))
        }
        last = m.index + tok.length
      }
      plain(text.slice(last))
      return out
    }
    function splitRow(line) {
      return line.replace(/^\s*\|/, ``).replace(/\|\s*$/, ``).split(`|`).map(function (c) { return c.trim() })
    }
    function MarkdownView(props) {
      var blocks = useMemo(function () {
        var lines = props.text.split(`\n`)
        if (lines.length > MD_CAP) lines = lines.slice(0, MD_CAP)
        var nodes = [], i = 0, key = 0, para = []
        function flushPara() {
          if (!para.length) return
          nodes.push(jsx(`p`, { children: inlineNodes(para.join(` `)) }, key++))
          para = []
        }
        while (i < lines.length) {
          var line = lines[i]
          var fence = /^\s*```\s*([\w+-]*)\s*$/.exec(line)
          if (fence) {
            flushPara()
            var lang = fence[1] || ``
            var buf = []
            i += 1
            while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i += 1 }
            i += 1
            nodes.push(jsx(FenceCode, { code: buf.join(`\n`), lang, wsId: props.wsId }, key++))
            continue
          }
          var h = /^(#{1,6})\s+(.*)$/.exec(line)
          if (h) { flushPara(); var lv = h[1].length; nodes.push(jsx(`h` + Math.min(lv, 6), { children: inlineNodes(h[2]) }, key++)); i += 1; continue }
          if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushPara(); nodes.push(jsx(`hr`, {}, key++)); i += 1; continue }
          if (/^\s*>\s?/.test(line)) {
            flushPara()
            var q = []
            while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, ``)); i += 1 }
            nodes.push(jsx(`blockquote`, { children: inlineNodes(q.join(` `)) }, key++))
            continue
          }
          if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
            flushPara()
            var ordered = /^\s*\d+\./.test(line)
            var items = []
            while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
              items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, ``))
              i += 1
              while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+\.)\s+/.test(lines[i])) { items[items.length - 1] += ` ` + lines[i].trim(); i += 1 }
            }
            nodes.push(jsx(ordered ? `ol` : `ul`, { children: items.map(function (it, ii) { return jsx(`li`, { children: inlineNodes(it) }, ii) }) }, key++))
            continue
          }
          if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes(`-`)) {
            flushPara()
            var head = splitRow(line)
            i += 2
            var body = []
            while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(splitRow(lines[i])); i += 1 }
            nodes.push(jsxs(`table`, { children: [
              jsx(`thead`, { children: jsx(`tr`, { children: head.map(function (c, ci) { return jsx(`th`, { children: inlineNodes(c) }, ci) }) }) }, `h`),
              jsx(`tbody`, { children: body.map(function (r, ri) { return jsx(`tr`, { children: r.map(function (c, ci) { return jsx(`td`, { children: inlineNodes(c) }, ci) }) }, ri) }) }, `b`),
            ] }, key++))
            continue
          }
          if (/^\s*$/.test(line)) { flushPara(); i += 1; continue }
          para.push(line.trim())
          i += 1
        }
        flushPara()
        return nodes
      }, [props.text])
      return jsx(`div`, { className: `ewv-body`, children: jsx(`div`, { className: `ewv-md`, children: blocks }) })
    }

    function Viewer(props) {
      var row = props.workspace
      var file = props.file
      var onClose = props.onClose
      var st = useState({ loading: true, error: ``, data: null })
      var imgBox = useState({ w: 0, h: 0 })
      var gen = 0
      var ext = extOf(file.name)
      var apiUrl = function (extra) {
        return `/easy-workspace-files/api/` + extra + `?ws=` + row.id + `&path=` + encodeURIComponent(file.rel)
      }
      function load() {
        var my = ++gen
        st[1]({ loading: true, error: ``, data: st[0].data })
        fetch(apiUrl(`read`) + `&maxBytes=` + READ_MAX, { credentials: `same-origin` })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
          .then(function (out) {
            if (my !== gen) return
            st[1](out.ok && !out.d.error
              ? { loading: false, error: ``, data: out.d }
              : { loading: false, error: (out.d && out.d.error) || `读取失败`, data: null })
          })
          .catch(function (e) { if (my === gen) st[1]({ loading: false, error: String((e && e.message) || e), data: null }) })
      }
      useEffect(function () { imgBox[1]({ w: 0, h: 0 }); load(); return function () { gen += 1 } }, [row.id, file.rel])

      function onImgLoad(ev) {
        var el = ev && ev.target
        // 官方预览同款交互：原尺寸超过容器就缩放适配，点击切 1:1
        if (el && el.naturalWidth) imgBox[1]({ w: el.naturalWidth, h: el.naturalHeight })
      }
      var d = st[0].data
      var isImage = IMAGE_EXTS[ext] === 1
      var isPdf = ext === `pdf`
      var isMd = ext === `md` || ext === `markdown`
      var body
      if (st[0].loading && !d) body = jsx(`div`, { className: `ewv-dim`, children: `加载中…` })
      else if (st[0].error) body = jsx(`div`, { className: `ewv-dim`, children: st[0].error })
      else if (isImage) {
        body = jsx(`div`, { className: `ewv-imgwrap`, children: jsx(`img`, {
          className: `ewv-img`, src: apiUrl(`raw`) + `#v=` + (d && d.mtimeMs || 0), alt: file.name, onLoad: onImgLoad,
          style: imgBox[0].w ? { cursor: `zoom-in`, maxWidth: `none`, maxHeight: `none`, width: imgBox[0].w + `px`, height: imgBox[0].h + `px` } : null,
        }) })
      } else if (isPdf) {
        body = jsx(`div`, { style: { display: `flex`, flexDirection: `column`, flex: 1, minHeight: 0 }, children: jsx(`iframe`, { className: `ewv-iframe`, src: apiUrl(`raw`) }) })
      } else if (d && d.binary) {
        body = jsx(`div`, { className: `ewv-dim`, children: `二进制文件（` + formatSize(d.size) + `），无法内联预览，可用右上「下载」。` })
      } else if (isMd && d && d.content != null) {
        body = jsx(MarkdownView, { text: d.content, wsId: row.id })
      } else if (d && d.content != null) {
        body = jsx(CodeRows, { code: d.content, ext: ext, wsId: row.id, cacheKey: row.id + `|` + file.rel + `|` + (d.mtimeMs || 0) + `|` + ext })
      } else body = jsx(`div`, { className: `ewv-dim`, children: `无法预览` })

      var meta = []
      if (d) {
        meta.push(formatSize(d.size))
        if (d.mtimeMs) meta.push(fmtTime(d.mtimeMs))
        if (d.truncated) meta.push(`已截断`)
      }
      return jsxs(`div`, { className: `ewv`, children: [
        jsxs(`div`, { className: `ewv-head`, children: [
          jsx(`span`, { className: `ewv-name`, title: file.rel, children: file.name }),
          meta.length ? jsx(`span`, { className: `ewv-meta`, children: meta.join(` · `) }) : null,
          jsx(`span`, { className: `ewv-acts`, children: jsxs(`span`, { style: { display: `flex`, gap: 6, alignItems: `center` }, children: [
            d && d.content != null ? jsx(P.Button, {
              variant: `ghost`, size: `sm`,
              onClick: function () { try { navigator.clipboard.writeText(d.content) } catch (e) { /* 无剪贴板权限：忽略 */ } },
              children: `复制`,
            }, `c`) : null,
            jsx(`a`, { className: `ewv-dl`, href: apiUrl(`raw`) + `&dl=1`, children: jsx(P.Button, { variant: `ghost`, size: `sm`, children: `下载` }) }, `d`),
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: load, children: `刷新` }, `r`),
            onClose ? jsx(P.Button, { variant: `ghost`, size: `sm`, "aria-label": `关闭预览`, onClick: onClose, children: `✕` }, `x`) : null,
          ] }) }),
        ] }),
        body,
      ] })
    }

    var inject = [`slots`]
    function apply(ctx) {
      ctx.effect(function () {
        // single 插槽：负 order 避开官方/其他插件同 priority 注册冲突。
        ctx.slots.inject(VIEWER_SLOT, function () {
          return ctx.slots.register({ name: VIEWER_SLOT, id: `easy-ws-viewer`, order: -100, label: `Easy 查看器` }, Viewer)
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
