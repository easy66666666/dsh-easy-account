// easy-workspace 件客户端。
// A) 左栏「工作区」入口（sidebar.panellist）+ main 面板：卡片主页 + 工作区详情页。
//    详情页是 tab 槽位页：插槽 `easy-workspace.tab`（list/root）供其他插件注册页签，
//    本插件自注册「会话」tab。数据走 /easy-workspace/api/*（fetch + cookie，dsh-easy-account 会话）。
// B) 设置侧栏「工作区」分区（管理员代建/全量管理，旧版保留）。
// 视觉：官方 primitives + 设计令牌；single 类插槽注册用负 order。
window.__ModuleLoader__.load({
  id: `easy-workspace`,
  factory: require => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var resolveSlotLabel = require(`@deepseek-ai/dsh-client-ui-slots`).resolveSlotLabel
    var useState = React.useState
    var useEffect = React.useEffect
    var useSyncExternalStore = React.useSyncExternalStore

    // apply 里赋值的插件上下文（tab 组件用 ctx.sessions/workspaces/uiWorkspace）。
    var CTX = null
    var TAB_SLOT = `easy-workspace.tab`

    // ---------- store（选择器必须返回稳定引用，同 dsh-easy-account 口径）----------
    var EMPTY_LIST = []
    var state = { data: null, err: ``, loading: false, usage: {} }
    var listeners = new Set()
    function set(patch) {
      state = Object.assign({}, state, typeof patch === `function` ? patch(state) : patch)
      listeners.forEach(function (l) { l() })
    }
    function subscribe(l) { listeners.add(l); return function () { listeners.delete(l) } }
    function useStore(sel) { return useSyncExternalStore(subscribe, function () { return sel(state) }) }

    async function api(path, opts) {
      var r = await fetch(`/easy-workspace/api/` + path, Object.assign({
        credentials: `same-origin`,
        headers: { "content-type": `application/json` },
      }, opts || {}))
      if (r.status === 401) {
        location.href = `/dsh-easy-account/login?next=` + encodeURIComponent(location.pathname + location.search)
        throw new Error(`未登录`)
      }
      var d = await r.json().catch(function () { return {} })
      if (!r.ok) throw new Error(d.error || `请求失败（` + r.status + `）`)
      return d
    }
    function guard(fn) {
      return function () {
        var args = arguments
        set({ err: `` })
        Promise.resolve(fn.apply(null, args)).catch(function (e) {
          set({ err: String(e && e.message || e) })
        })
      }
    }
    // 把工作区目录登记进 dsh 工作区账本（官方 workspaces 服务），best-effort：
    // 已存在/越界等错误吞掉，由 list 的 dshWorkspaceId 注记反馈结果。
    function syncToDsh(row) {
      if (!CTX || !row) return Promise.resolve(null)
      return CTX.workspaces.create({ path: row.path })
        .then(function () { actions.reload(); return true })
        .catch(function () { return false })
    }
    var actions = {
      reload: guard(async function () { set({ data: await api(`list`) }) }),
      create: guard(async function (name, ownerUsername) {
        var row = await api(`create`, { method: `POST`, body: JSON.stringify({ name: name, ownerUsername: ownerUsername || undefined }) })
        if (!row.error) await syncToDsh(row)
        actions.reload()
      }),
      remove: guard(async function (id, confirmName, prune) {
        await api(String(id), { method: `DELETE`, body: JSON.stringify({ confirmName: confirmName, prune: !!prune }) })
        actions.reload()
      }),
      usage: guard(async function (id) {
        var d = await api(`usage/` + id)
        set(function (s) { var u = Object.assign({}, s.usage); u[id] = d; return { usage: u } })
      }),
    }

    // ---------- 工具 ----------
    function formatBytes(n) {
      if (n == null) return `—`
      var units = [`B`, `KB`, `MB`, `GB`, `TB`]
      var i = 0, v = n
      while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1 }
      return (i === 0 ? v : v.toFixed(1)) + ` ` + units[i]
    }
    function timeAgo(ms) {
      var s = Math.max(0, (Date.now() - ms) / 1000)
      if (s < 60) return `刚刚`
      if (s < 3600) return Math.floor(s / 60) + ` 分钟前`
      if (s < 86400) return Math.floor(s / 3600) + ` 小时前`
      if (s < 86400 * 30) return Math.floor(s / 86400) + ` 天前`
      return new Date(ms).toLocaleDateString()
    }

    // ---------- 样式（官方设计令牌，禁硬编码颜色）----------
    var css = [
      // 官方宿主没有全局 box-sizing 重置，含 padding 的定宽容器必须自己声明 border-box
      `.ewh,.ewd,.ewd-body,.ewd-bar,.ewd-note,.ewd-path,.ewd-crumb,.ewd-title,.ewd-empty,.ews-section,.ews-cards,.ews-card,.ews-head,.ews-heading,.ews-form,.ews-row,.ews-name,.ews-acts,.ews-intro,.ews-empty,.ewh-grid,.ewh-head,.ewh-heading,.ewh-intro,.ewh-card,.ewh-card-title,.ewh-card-path,.ewh-card-meta,.ewh-card-menu,.ewh-card-new,.ewh-usage,.ewh-del,.ewh-err{box-sizing:border-box}`,
      // 主页
      `.ewh{width:100%;max-width:1440px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:14px;display:flex;padding:var(--plugin-page-top-inset,28px) var(--plugin-page-inset,20px) 32px;margin:0 auto}`,
      `.ewh-head{flex-direction:column;gap:2px;display:flex}`,
      `.ewh-heading{margin:0;font-size:24px;font-weight:600;line-height:32px}`,
      `.ewh-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:14px;line-height:22px}`,
      `.ewh-grid{grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;margin:0;padding:0;list-style:none;display:grid}`,
      `.ewh-card{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);cursor:pointer;border-radius:var(--dsw-radius-lg,12px);min-height:140px;flex-direction:column;gap:8px;padding:18px 20px;display:flex;position:relative}`,
      `.ewh-card:hover{border-color:var(--dsw-alias-border-l3);box-shadow:var(--dsw-shadow-md,0 4px 14px rgb(0 0 0 / 10%))}`,
      `.ewh-card-new{font-size:15px;border-style:dashed;color:var(--dsw-alias-label-tertiary);justify-content:center;align-items:center;gap:8px;display:flex}`,
      `.ewh-card-new:hover{color:var(--dsw-alias-label-primary)}`,
      `.ewh-card-title{font-size:16px;font-weight:600;align-items:baseline;gap:8px;padding-right:34px;display:flex}`,
      `.ewh-card-path{color:var(--dsw-alias-label-tertiary);font-size:13px;font-family:var(--dsw-typography-font-mono,monospace);word-break:break-all}`,
      `.ewh-card-meta{color:var(--dsw-alias-label-tertiary);margin-top:auto;font-size:13px}`,
      `.ewh-card-menu{position:absolute;top:8px;right:8px}`,
      `.ewh-err{color:var(--dsw-alias-state-error-primary);margin:0;font-size:14px}`,
      // 详情
      `.ewd{color:var(--dsw-alias-label-primary);flex-direction:column;gap:14px;width:100%;max-height:100%;display:flex;padding:var(--plugin-page-top-inset,28px) var(--plugin-page-inset,20px) 48px}`,
      `.ewd-crumb{border:0;background:none;color:var(--dsw-alias-label-tertiary);cursor:pointer;align-items:center;gap:6px;align-self:flex-start;padding:0;font-size:12.5px;display:inline-flex}`,
      `.ewd-crumb:hover{color:var(--dsw-alias-label-primary)}`,
      `.ewd-bar{flex-direction:row;align-items:baseline;gap:8px;display:flex}`,
      `.ewd-title{font-size:20px;font-weight:500;line-height:28px}`,
      `.ewd-path{color:var(--dsw-alias-label-secondary);font-size:14px;line-height:22px;font-family:var(--dsw-typography-font-mono,monospace);word-break:break-all}`,
      `.ewd-body{flex:1;min-height:0;width:100%;display:flex}`,
      `.ewd-note{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md,8px);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);flex-direction:row;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;font-size:14px;display:flex}`,
      `.ewd-empty{color:var(--dsw-alias-label-tertiary);margin:8px 0;font-size:14px;line-height:24px}`,
      // 设置分区（旧版保留）
      `.ews-section{max-width:760px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex;padding-bottom:8px}`,
      `.ews-head{flex-direction:column;gap:2px;display:flex}`,
      `.ews-heading{margin:0;font-size:18px;font-weight:600}`,
      `.ews-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}`,
      `.ews-cards{flex-direction:column;gap:10px;margin:0;padding:0;list-style:none;display:flex}`,
      `.ews-card{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);padding:12px 14px;flex-direction:column;gap:4px;display:flex}`,
      `.ews-row{flex-direction:row;align-items:center;justify-content:space-between;gap:12px;display:flex}`,
      `.ews-name{font-size:14px;font-weight:500}`,
      `.ews-acts{align-items:center;gap:8px;flex-shrink:0;display:flex}`,
      `.ews-form{flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap;display:flex}`,
      `.ews-input{flex:1;min-width:140px}`,
      `.ews-empty{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px}`,
      `.ews-danger{color:var(--dsw-alias-state-error-primary)}`,
      `.ewh-usage{color:var(--dsw-alias-label-secondary);font-size:13px}`,
      `.ewh-del{border-top:.5px solid var(--dsw-alias-border-l2);flex-direction:column;gap:8px;padding-top:10px;display:flex}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-workspace/home.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.dataset.plugin = `easy-workspace`
      tag.dataset.pluginCss = `easy-workspace/home.css`
      tag.textContent = css
      document.head.appendChild(tag)
    }

    // ---------- tab 账本（抄官方 tabLedgerSource：version+locale revision 才换引用）----------
    function tabLedgerSource() {
      var version = -1, revision = -1, tabs = []
      return {
        getSnapshot: function () {
          var next = CTX.slots.getVersion(TAB_SLOT)
          var current = CTX.locale.getSnapshot().revision
          if (next !== version || current !== revision) {
            version = next
            revision = current
            tabs = CTX.slots.entries(TAB_SLOT).map(function (entry) {
              return { id: entry.options.id || ``, label: resolveSlotLabel(entry.options.label) || entry.options.id || `` }
            })
          }
          return tabs
        },
        subscribe: function (listener) {
          var off1 = CTX.slots.subscribe(TAB_SLOT, listener)
          var off2 = CTX.locale.subscribe(listener)
          return function () { off1(); off2() }
        },
      }
    }
    var TABS = null
    function useTabs() {
      if (!TABS) TABS = tabLedgerSource()
      return useSyncExternalStore(TABS.subscribe, TABS.getSnapshot)
    }

    // ---------- 详情页 ----------
    function WorkspaceDetail(props) {
      var row = props.row
      var renderSlot = props.renderSlot
      var tabs = useTabs()
      var pick = useState(``)
      var active = tabs.some(function (t) { return t.id === pick[0] }) ? pick[0] : (tabs[0] ? tabs[0].id : ``)
      var busy = useState(false)
      return jsxs(`div`, { className: `ewd`, children: [
        jsx(`button`, { type: `button`, className: `ewd-crumb`, onClick: props.onBack, children: [
          jsx(P.IconChevronLeftOutlineMedium, { size: 14 }),
          jsx(`span`, { children: `资源总览` }),
        ] }),
        jsxs(`div`, { className: `ewd-bar`, children: [
          jsx(`span`, { className: `ewd-title`, children: row.name }),
          props.data && props.data.root && row.path === props.data.root + `/` + row.ownerName
            ? jsx(P.Tag, { tone: `neutral`, children: `默认` }) : null,
          props.data && props.data.isAdmin && row.ownerName ? jsx(P.Tag, { tone: `neutral`, children: row.ownerName }) : null,
        ] }),
        jsx(`span`, { className: `ewd-path`, children: row.path }),
        row.dshWorkspaceId == null ? jsxs(`div`, { className: `ewd-note`, children: [
          jsx(`span`, { children: `该目录尚未登记为 dsh 工作区，会话与文件预览需要先在账本登记。（左侧目录树的「删除工作区」只摘登记、不删目录，删后目录仍在，可在此重新登记。）` }),
          jsx(P.Button, {
            variant: `outline`, size: `sm`, disabled: busy[0],
            onClick: function () { busy[1](true); Promise.resolve(syncToDsh(row)).then(function () { busy[1](false) }) },
            children: `登记到会话系统`,
          }),
        ] }) : null,
        jsx(P.SegmentedTabs, {
          size: `sm`, label: `工作区页签`, value: active,
          onChange: function (next) { pick[1](next) },
          items: tabs.map(function (tab) {
            return { value: tab.id, label: tab.label, id: `ewd-tab-` + row.id + `-` + tab.id, panelId: `ewd-panel-` + row.id + `-` + tab.id }
          }),
        }),
        jsx(`div`, { className: `ewd-body`, id: `ewd-panel-` + row.id + `-` + active, role: `tabpanel`, children: active
          ? renderSlot(TAB_SLOT, { workspace: row }, { only: active })
          : jsx(`p`, { className: `ewd-empty`, children: `没有插件注册工作区页签。` }) }),
      ] })
    }

    // ---------- 卡片主页 ----------
    function WorkspaceHome(props) {
      var data = props.data
      var items = props.items
      var err = props.err
      var usage = useStore(function (s) { return s.usage })
      var creating = useState(false)
      var form = useState({ name: ``, ownerUsername: `` })
      var menu = useState(null) // 打开「工作区操作」弹窗的行
      var delName = useState(``)
      var prune = useState(false)
      var me = data && data.me
      function submitCreate() {
        var name = form[0].name.trim()
        if (!name) return
        actions.create(name, data && data.isAdmin ? form[0].ownerUsername.trim() : ``)
        creating[1](false)
        form[1]({ name: ``, ownerUsername: `` })
      }
      function openMenu(w) {
        menu[1](w); delName[1](``); prune[1](false)
        if (!usage[w.id]) actions.usage(w.id)
      }
      function isDefault(w) { return !!(data && data.root) && w.path === data.root + `/` + w.ownerName }
      return jsxs(`div`, { className: `ewh`, children: [
        jsxs(`header`, { className: `ewh-head`, children: [
          jsx(`h1`, { className: `ewh-heading`, children: `工作区` }),
          jsx(`p`, { className: `ewh-intro`, children: `每个账户自动拥有默认工作区；新建的工作区落在你的命名空间目录下，会话与终端只在其中活动。点卡片进入详情。` }),
        ] }),
        err ? jsx(`p`, { className: `ewh-err`, children: err }) : null,
        jsx(`ul`, { className: `ewh-grid`, children: [
          jsx(`li`, { children: jsxs(`div`, {
            className: `ewh-card ewh-card-new`, role: `button`, tabIndex: 0,
            onClick: function () { creating[1](true) },
            onKeyDown: function (e) { if (e.key === `Enter`) creating[1](true) },
            children: [
              jsx(P.IconPlusOutlineRegular, { size: 20 }),
              jsx(`span`, { children: `新建工作区` }),
            ],
          }) }, `new`),
        ].concat(items.map(function (w) {
          return jsx(`li`, { children: jsxs(`div`, {
            className: `ewh-card`, role: `button`, tabIndex: 0,
            onClick: function () { props.onOpen(w.id) },
            onKeyDown: function (e) { if (e.key === `Enter`) props.onOpen(w.id) },
            children: [
              jsx(`div`, { className: `ewh-card-title`, children: jsxs(`span`, { style: { overflow: `hidden`, textOverflow: `ellipsis`, whiteSpace: `nowrap` }, children: [
                w.name,
                data && data.isAdmin && w.ownerName ? ` · ` + w.ownerName : ``,
              ] }) }),
              isDefault(w) ? jsx(`span`, { className: `ewh-card-meta`, children: `默认工作区 · 不可删除` }) : null,
              jsx(`span`, { className: `ewh-card-path`, children: w.path }),
              jsx(`span`, { className: `ewh-card-meta`, children: `创建于 ` + new Date(w.createdAt).toLocaleDateString() }),
              jsx(`span`, { className: `ewh-card-menu`, children: jsx(P.Button, {
                variant: `ghost`, size: `sm`, "aria-label": `工作区操作`,
                onClick: function (e) { e.stopPropagation(); openMenu(w) },
                children: `⋯`,
              }) }),
            ],
          }) }, w.id)
        })) }),
        creating[0] ? jsx(P.Modal, {
          open: true, onClose: function () { creating[1](false) }, title: `新建工作区`,
          description: `名称只允许字母/数字/._-，1-64 位，以字母数字开头；目录自动创建。`,
          closeLabel: `取消`,
          children: jsxs(`div`, { className: `ews-form`, children: [
            jsx(P.Input, { className: `ews-input`, placeholder: `工作区名`, "aria-label": `工作区名`, value: form[0].name, onChange: function (e) { form[1](Object.assign({}, form[0], { name: e.target.value })) }, autoFocus: true }),
            data && data.isAdmin ? jsx(P.Input, { className: `ews-input`, placeholder: `属主用户名（留空=我自己）`, "aria-label": `属主用户名`, value: form[0].ownerUsername, onChange: function (e) { form[1](Object.assign({}, form[0], { ownerUsername: e.target.value })) } }) : null,
          ] }),
          footer: jsxs(`div`, { className: `ews-acts`, children: [
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { creating[1](false) }, children: `取消` }),
            jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !form[0].name.trim(), onClick: submitCreate, children: `创建` }),
          ] }),
        }) : null,
        menu[0] ? (function () {
          var w = menu[0]
          var u = usage[w.id]
          var mine = !data || !data.isAdmin || (me && w.ownerId === me.id)
          var deletable = mine && !isDefault(w)
          return jsx(P.Modal, {
            open: true, onClose: function () { menu[1](null) }, title: `工作区 · ` + w.name,
            description: w.path,
            closeLabel: `关闭`,
            children: jsxs(`div`, { style: { display: `flex`, flexDirection: `column`, gap: 10 }, children: [
              jsx(`div`, { className: `ewh-usage`, children: u
                ? (u.bytes == null ? `存储占用：获取失败（` + (u.error || ``) + `）` : `存储占用：` + formatBytes(u.bytes))
                : `存储占用：查询中…` }, `u`),
              jsx(`div`, { className: `ewh-usage`, children: `属主：` + w.ownerName + ` · 创建于 ` + new Date(w.createdAt).toLocaleDateString() }, `o`),
              deletable ? jsxs(`div`, { className: `ewh-del`, children: [
                jsx(`span`, { className: `ewh-usage`, children: `此处删除会摘掉登记并移除磁盘目录（非空需勾选强制删除，内容无法恢复）；与左侧目录树不同，左侧删除只摘登记、保留目录与会话。` }),
                jsx(P.Input, { placeholder: `输入工作区名以确认：` + w.name, "aria-label": `确认名`, value: delName[0], onChange: function (e) { delName[1](e.target.value) } }, `c`),
                jsx(P.Checkbox, { label: `目录非空也强制删除`, checked: !!prune[0], onChange: function (next) { prune[1](!!next) } }, `p`),
                jsx(`div`, { className: `ews-acts`, children: jsx(P.Button, {
                  variant: `primary`, size: `sm`, className: `ews-danger`,
                  disabled: delName[0].trim() !== w.name,
                  onClick: function () { actions.remove(w.id, delName[0].trim(), prune[0]); menu[1](null) },
                  children: `删除工作区`,
                }) }),
              ] }, `d`) : null,
              w.dshWorkspaceId == null ? jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { syncToDsh(w) }, children: `登记到会话系统` }, `s`) : null,
            ] }),
          })
        })() : null,
      ] })
    }

    // ---------- 主面板 ----------
    function WorkspacePanel(props) {
      var data = useStore(function (s) { return s.data })
      var err = useStore(function (s) { return s.err })
      var items = useStore(function (s) { return (s.data && s.data.workspaces) || EMPTY_LIST })
      var sel = useState(null)
      useEffect(function () { if (!state.data) actions.reload() }, [])
      var row = sel[0] == null ? null : items.find(function (w) { return w.id === sel[0] })
      if (row) {
        return jsx(WorkspaceDetail, { row: row, data: data, renderSlot: props.renderSlot, onBack: function () { sel[1](null) } })
      }
      return jsx(WorkspaceHome, { data: data, items: items, err: err, onOpen: function (id) { sel[1](id) } })
    }

    function PanelIcon(props) {
      return jsx(P.IconWorkspaceTreeOutlineRegular, { size: props.size })
    }

    // ---------- 设置分区（admin 全量管理，旧版保留）----------
    function Section() {
      var data = useStore(function (s) { return s.data })
      var err = useStore(function (s) { return s.err })
      var items = useStore(function (s) { return (s.data && s.data.workspaces) || EMPTY_LIST })
      var form = useState(null)
      var del = useState(null)
      var prune = useState(false)
      useEffect(function () { if (!state.data) actions.reload() }, [])
      var value = form[0] || { name: ``, ownerUsername: `` }
      var patch = function (p) { form[1](Object.assign({}, value, p)) }
      var workspacesRoot = data && data.root ? data.root + `/` : ``
      return jsxs(`div`, { className: `ews-section`, children: [
        jsxs(`header`, { className: `ews-head`, children: [
          jsx(`h1`, { className: `ews-heading`, children: `工作区` }, `t`),
          jsx(`p`, { className: `ews-intro`, children: `会话与终端只在你的工作区目录内活动；每个账户自动拥有自己的工作区，其下目录自行管理。日常使用请走左栏「工作区」。` }, `i`),
        ] }),
        data && data.canCreate ? (form[0] === null
          ? jsx(`div`, { className: `ews-row`, children: jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { form[1]({ name: ``, ownerUsername: `` }) }, children: `新建工作区` }) })
          : jsxs(`div`, { className: `ews-card ews-form`, children: [
            jsx(P.Input, { className: `ews-input`, placeholder: `工作区名（字母/数字/._-）`, "aria-label": `工作区名`, value: value.name, onChange: function (e) { patch({ name: e.target.value }) } }, `n`),
            data.isAdmin ? jsx(P.Input, { className: `ews-input`, placeholder: `属主用户名（留空=我自己）`, "aria-label": `属主用户名`, value: value.ownerUsername, onChange: function (e) { patch({ ownerUsername: e.target.value }) } }, `o`) : null,
            jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !value.name, onClick: function () { actions.create(value.name.trim(), value.ownerUsername.trim()); form[1](null) }, children: `创建` }, `a`),
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { form[1](null) }, children: `取消` }, `x`),
          ] }))
          : null,
        data && items.length === 0 ? jsx(`p`, { className: `ews-empty`, children: `默认工作区会在你下次操作时自动开通` }) : null,
        jsx(`ul`, { className: `ews-cards`, children: items.map(function (w) {
          var isHome = data && data.root && w.path === workspacesRoot + w.ownerName
          return jsxs(`li`, { className: `ews-card`, children: [
            jsxs(`div`, { className: `ews-row`, children: [
              jsxs(`div`, { style: { minWidth: 0, flexDirection: `column`, gap: 2, display: `flex` }, children: [
                jsxs(`div`, { style: { display: `flex`, alignItems: `baseline`, gap: 8, flexWrap: `wrap` }, children: [
                  jsx(`span`, { className: `ews-name`, children: w.name }, `n`),
                  data && data.isAdmin ? jsx(P.Tag, { tone: `neutral`, children: w.ownerName }, `o`) : null,
                  w.dshWorkspaceId == null ? jsx(P.Tag, { tone: `warning`, children: `未登记 dsh` }, `u`) : null,
                ] }),
                jsx(`span`, { className: `ews-path`, children: w.path }, `p`),
              ] }),
              jsx(`div`, { className: `ews-acts`, children: isHome
                ? jsx(P.Tag, { tone: `neutral`, children: `默认` }, `h`)
                : jsx(P.Button, {
                  variant: `ghost`, size: `sm`, className: `ews-danger`,
                  onClick: function () { del[1](w); prune[1](false) },
                  children: `删除`,
                }, `d`) }),
            ] }),
            jsx(`span`, { className: `ews-sess-meta`, children: `创建于 ` + new Date(w.createdAt).toLocaleDateString() }, `c`),
          ] }, w.id)
        }) }),
        del[0] ? jsx(P.Modal, {
          open: true, onClose: function () { del[1](null) }, title: `删除工作区`,
          description: `删除 “` + del[0].name + `” 的登记并移除目录 ` + del[0].path + `。目录非空时需勾选强制删除，内容将无法恢复。（左侧目录树的删除只摘登记、保留目录与会话。）`,
          closeLabel: `取消`,
          footer: jsxs(`div`, { className: `ews-acts`, children: [
            jsx(P.Checkbox, { label: `目录非空也强制删除`, checked: !!prune[0], onChange: function (next) { prune[1](!!next) } }, `p`),
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { del[1](null) }, children: `取消` }, `c`),
            jsx(P.Button, { variant: `primary`, size: `sm`, className: `ews-danger`, onClick: function () { actions.remove(del[0].id, del[0].name, prune[0]); del[1](null) }, children: `删除` }, `d`),
          ] }),
        }) : null,
        err ? jsx(`p`, { className: `ewh-err`, children: err }, `e`) : null,
      ] })
    }

    var en = {
      nav: `Resources`,
      description: `Workspace home: cards and detail tabs`,
    }
    var zh = {
      nav: `资源总览`,
      description: `工作区主页：卡片与详情页签`,
    }
    var adminLocale = {
      en: { nav: `Workspaces`, title: `Workspaces`, description: `Workspace directories bound to your account` },
      zh: { nav: `工作区`, title: `工作区`, description: `绑定到账户的工作区目录` },
    }

    var inject = [`slots`, `locale`, `workspaces`]
    function apply(ctx) {
      CTX = ctx
      ctx.effect(function () { ctx.locale.register(`easyWorkspace`, { en: en, zh: zh }) })
      ctx.effect(function () { ctx.locale.register(`easyWorkspaceAdmin`, { en: adminLocale.en, zh: adminLocale.zh }) })
      var t = ctx.locale.bind(`easyWorkspace`)
      ctx.effect(function () {
        // 主面板：声明子插槽 easy-workspace.tab（list/root），供他插件注册详情 tab。
        ctx.slots.inject(`main`, function () {
          return ctx.slots.register({
            name: `main`,
            key: `easy-workspace`,
            locale: `easyWorkspace`,
            children: (function () { var c = {}; c[TAB_SLOT] = { kind: `list`, scope: `root` }; return c })(),
          }, WorkspacePanel)
        })
        // 左栏入口：id 必须等于 main 注册的 key；负 order 避开官方同 priority 冲突。
        ctx.slots.inject(`sidebar.panellist`, function () {
          return ctx.slots.register({ name: `sidebar.panellist`, id: `easy-workspace`, order: -30, label: function () { return t(`nav`) }, locale: `easyWorkspace` }, PanelIcon)
        })
        // easy-settings 设置中心接入（admin 全量管理；页签 + 整页）
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `easy-workspace`, order: 20 },
            function (p) { return p.Tab({ id: `easy-workspace`, label: adminLocale.zh.nav }) })
        })
        ctx.slots.inject(`easy-settings.page`, function () {
          return ctx.slots.register({ name: `easy-settings.page`, key: `easy-workspace` }, Section)
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
