// easy-workspace-files 件客户端：工作区详情页的「文件」tab。
// - 注册进 easy-workspace 的 `easy-workspace.tab` 插槽（id=files）；自身声明子插槽
//   `easy-workspace-files.viewer`（single/root），预览面板由该插槽的查看器渲染。
// - 交互：默认文件树占满（行内带大小/修改时间）；点文件 → 预览面板从右侧滑出。
//   官方预览组件按架构只能渲染在会话前台停靠面上（见 dsh docs/subsystems/sidebar-right.zh.md
//   「定位与归属」），无法内嵌插件页，因此这里全程走自研 viewer，不涉及会话。
// - 数据走 /easy-workspace-files/api/*（只读，服务端按 easy-workspace 注册表鉴权）。
window.__ModuleLoader__.load({
  id: `easy-workspace-files`,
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
    var useSyncExternalStore = React.useSyncExternalStore

    var TAB_SLOT = `easy-workspace.tab`
    var VIEWER_SLOT = `easy-workspace-files.viewer`

    // ---------- API（列表缓存按工作区分桶，切 tab 不重拉）----------
    var cache = new Map() // wsId -> Map<rel, {loading, error, entries, at}>
    var inflight = new Map()
    var dirVersion = 0
    var dirListeners = []
    function subDir(l) {
      dirListeners.push(l)
      return function () { var i = dirListeners.indexOf(l); if (i >= 0) dirListeners.splice(i, 1) }
    }
    function getDirVersion() { return dirVersion }
    function markDir(wsId, rel, st) {
      bucket(wsId).set(rel, st)
      dirVersion += 1
      for (var _i = 0; _i < dirListeners.length; _i++) { try { dirListeners[_i]() } catch (e) { /* 单个订阅者异常不断链 */ } }
    }
    function bucket(wsId) {
      var b = cache.get(wsId)
      if (!b) { b = new Map(); cache.set(wsId, b) }
      return b
    }
    function loadDir(wsId, rel) {
      markDir(wsId, rel, { loading: true, error: `` })
      fetch(`/easy-workspace-files/api/list?ws=` + wsId + `&path=` + encodeURIComponent(rel), { credentials: `same-origin` })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
        .then(function (out) {
          markDir(wsId, rel, out.ok ? { loading: false, error: ``, entries: out.d.entries || [], truncated: !!out.d.truncated }
            : { loading: false, error: (out.d && out.d.error) || `加载失败` })
        })
        .catch(function (e) { markDir(wsId, rel, { loading: false, error: String((e && e.message) || e) }) })
    }
    function refreshDir(wsId, rel) {
      var key = wsId + `|` + rel
      if (inflight.get(key)) return
      inflight.set(key, true)
      loadDir(wsId, rel)
      setTimeout(function () { inflight.delete(key) }, 1500)
    }

    // ---------- 格式化 ----------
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

    // ---------- 样式 ----------
    var css = [
      // 官方宿主没有全局 box-sizing 重置，含 padding 的定宽容器必须自己声明 border-box
      `.ewf,.ewf-tree,.ewf-tree-on,.ewf-panel,.ewf-head,.ewf-title,.ewf-node,.ewf-node-on,.ewf-name,.ewf-meta,.ewf-dim,.ewf-dir{box-sizing:border-box}`,
      `.ewf{flex-direction:row;gap:14px;width:100%;min-height:420px;display:flex}`,
      `.ewf-tree{flex-direction:column;gap:2px;min-width:0;flex:1;max-height:78vh;overflow:auto;display:flex;padding-right:6px}`,
      `.ewf-tree-on{border-right:.5px solid var(--dsw-alias-border-l2);flex:0 0 330px;width:330px;flex-shrink:0}`,
      `.ewf-head{flex-direction:row;align-items:center;justify-content:space-between;gap:8px;padding:2px 0 6px}`,
      `.ewf-title{color:var(--dsw-alias-label-secondary);font-size:13px;font-weight:600}`,
      `.ewf-node{border-radius:var(--dsw-radius-sm,6px);cursor:pointer;flex-direction:row;align-items:center;gap:6px;padding:5px 8px;font-size:14px;display:flex}`,
      `.ewf-node:hover{background:var(--dsw-alias-interactive-bg-hover)}`,
      `.ewf-node-on{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary)}`,
      `.ewf-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.ewf-meta{color:var(--dsw-alias-label-quaternary);margin-left:auto;flex-shrink:0;font-size:12px;font-family:var(--dsw-typography-font-mono,monospace);display:flex;gap:10px}`,
      `.ewf-dim{color:var(--dsw-alias-label-tertiary);padding:4px 6px;font-size:13px}`,
      `.ewf-dir{color:var(--dsw-alias-label-secondary)}`,
      `.ewf-panel{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);flex-direction:column;flex:1;min-width:0;max-height:78vh;overflow:hidden;display:flex;animation:ewf-in .16s ease-out}`,
      `@keyframes ewf-in{from{transform:translateX(18px);opacity:.3}to{transform:translateX(0);opacity:1}}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-workspace-files/files.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.dataset.plugin = `easy-workspace-files`
      tag.dataset.pluginCss = `easy-workspace-files/files.css`
      tag.textContent = css
      document.head.appendChild(tag)
    }

    // ---------- 目录树 ----------
    function TreeNode(props) {
      var entry = props.entry
      var depth = props.depth
      var open = props.open
      var pad = { paddingLeft: 6 + depth * 14 }
      if (entry.type !== `dir`) {
        return jsxs(`div`, {
          className: `ewf-node` + (props.selected ? ` ewf-node-on` : ``), style: pad,
          role: `button`, tabIndex: 0, title: entry.rel,
          onClick: function () { props.onSelect(entry) },
          children: [
            jsx(`span`, { className: `ewf-dir`, children: `·` }),
            jsx(`span`, { className: `ewf-name`, children: entry.name }),
            jsxs(`span`, { className: `ewf-meta`, children: [
              jsx(`span`, { children: formatSize(entry.size) }, `s`),
              jsx(`span`, { children: fmtTime(entry.mtimeMs) }, `t`),
            ] }),
          ],
        }, entry.rel)
      }
      return jsxs(`div`, { style: { display: `flex`, flexDirection: `column` }, children: [
        jsxs(`div`, {
          className: `ewf-node`, style: pad, role: `button`, tabIndex: 0, title: entry.rel,
          onClick: function () { props.onToggle(entry) },
          children: [
            jsx(`span`, { className: `ewf-dir`, children: open ? `▾` : `▸` }),
            jsx(`span`, { className: `ewf-name`, children: entry.name }),
            jsx(`span`, { className: `ewf-meta`, children: fmtTime(entry.mtimeMs) }),
          ],
        }, `h`),
        open ? jsx(TreeChildren, { wsId: props.wsId, rel: entry.rel, depth: depth + 1, renderNode: props.renderNode }, `c`) : null,
      ] }, entry.rel)
    }

    function TreeChildren(props) {
      var b = bucket(props.wsId).get(props.rel)
      if (!b || b.loading) { refreshDir(props.wsId, props.rel); return jsx(`div`, { className: `ewf-dim`, style: { paddingLeft: 6 + props.depth * 14 }, children: `加载中…` }) }
      if (b.error) return jsx(`div`, { className: `ewf-dim`, style: { paddingLeft: 6 + props.depth * 14 }, children: b.error })
      if (!b.entries.length) return jsx(`div`, { className: `ewf-dim`, style: { paddingLeft: 6 + props.depth * 14 }, children: `（空）` })
      return jsx(`div`, { style: { display: `flex`, flexDirection: `column` }, children: b.entries.map(function (e) {
        return props.renderNode(e, props.depth)
      }) })
    }

    // ---------- 文件 tab 主体 ----------
    function FilesTab(props) {
      var row = props.workspace
      var renderSlot = props.renderSlot
      var dirSnap = useSyncExternalStore(subDir, getDirVersion)
      void dirSnap // 目录数据到达要驱动树重渲染
      var expanded = useState(function () { return {} }) // rel -> true
      var selected = useState(null) // {rel, name}
      var bump = useState(0)
      useEffect(function () {
        // 换工作区重置选择，并保证根目录已拉取
        selected[1](null)
        refreshDir(row.id, ``)
        bump[1](function (x) { return x + 1 })
      }, [row.id])

      function onSelect(entry) {
        selected[1](function (prev) { return prev && prev.rel === entry.rel ? prev : { rel: entry.rel, name: entry.name } })
      }
      function renderNode(e, depth) {
        return jsx(TreeNode, {
          entry: e, depth: depth, wsId: row.id,
          open: !!expanded[0][e.rel],
          selected: selected[0] && selected[0].rel === e.rel,
          onToggle: function (en) { expanded[1](Object.assign({}, expanded[0], (function () { var o = {}; o[en.rel] = !expanded[0][en.rel]; return o })())) },
          onSelect: onSelect,
          renderNode: renderNode,
        }, e.rel)
      }

      var rootBucket = bucket(row.id).get(``)
      return jsxs(`div`, { className: `ewf`, children: [
        jsxs(`div`, { className: `ewf-tree` + (selected[0] ? ` ewf-tree-on` : ``), children: [
          jsxs(`div`, { className: `ewf-head`, children: [
            jsx(`span`, { className: `ewf-title`, children: `文件` }),
            jsx(P.Button, { variant: `ghost`, size: `sm`, "aria-label": `刷新目录`, onClick: function () {
              cache.delete(row.id)
              refreshDir(row.id, ``)
              expanded[1]({})
              selected[1](null)
              bump[1](function (x) { return x + 1 })
            }, children: `刷新` }),
          ] }),
          (!rootBucket || rootBucket.loading)
            ? jsx(`div`, { className: `ewf-dim`, children: `加载中…` })
            : rootBucket.error
              ? jsx(`div`, { className: `ewf-dim`, children: rootBucket.error })
              : rootBucket.entries.length === 0
                ? jsx(`div`, { className: `ewf-dim`, children: `（空目录）` })
                : jsx(`div`, { style: { display: `flex`, flexDirection: `column` }, children: rootBucket.entries.map(function (e) { return renderNode(e, 0) }) }),
          rootBucket && rootBucket.truncated ? jsx(`div`, { className: `ewf-dim`, children: `条目过多，仅显示部分` }) : null,
        ] }),
        selected[0]
          ? jsx(`div`, { className: `ewf-panel`, children: jsx(`div`, {
            style: { display: `flex`, flexDirection: `column`, flex: 1, minHeight: 0 },
            children: renderSlot(VIEWER_SLOT, { workspace: row, file: selected[0], onClose: function () { selected[1](null) } }),
          }) })
          : null,
      ] })
    }

    var en = { tabFiles: `Files`, description: `Workspace file browser tab` }
    var zh = { tabFiles: `文件`, description: `工作区文件浏览页签` }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyWorkspaceFiles`, { en: en, zh: zh }) })
      var t = ctx.locale.bind(`easyWorkspaceFiles`)
      ctx.effect(function () {
        // 「文件」tab：负 order 避开官方同 priority 冲突。
        // 子插槽 viewer：预览面板的查看器注册位（easy-ws-viewer 等）。
        ctx.slots.inject(TAB_SLOT, function () {
          return ctx.slots.register({
            name: TAB_SLOT,
            id: `files`,
            order: -90,
            label: function () { return t(`tabFiles`) },
            locale: `easyWorkspaceFiles`,
            children: (function () { var c = {}; c[VIEWER_SLOT] = { kind: `single`, scope: `root` }; return c })(),
          }, FilesTab)
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
