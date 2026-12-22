// dsh-easy-account 件客户端：设置侧栏「访问控制」分区（成员 / 角色 / 功能授权 / 改密）。
// 数据全部走 /dsh-easy-account/api/*（fetch + cookie），与 dsh 的 typert 通道无关。
// 视觉：复用官方 @deepseek-ai/dsh-client-ui-primitives（seed 模块）+ 官方设计令牌，
// 版式对齐 settings-plugins 分区（760px 栏目 / 18px 标题 / 下划线页签 / 卡片列表）。
window.__ModuleLoader__.load({
  id: `dsh-easy-account`,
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

    // ---------- store ----------
    // 注意：useStore 的选择器必须返回稳定引用，未加载时用共享常量，
    // 绝不能在渲染路径里造 `|| []` / `|| {}` 新字面量（快照每次都变→React #185 死循环）。
    var EMPTY_LIST = []
    var EMPTY_DRAFT = {}
    var state = { tab: null, me: null, loading: false, err: ``, dirty: false, sessions: null, sessionsAll: true }
    var listeners = new Set()
    function set(patch) {
      state = Object.assign({}, state, typeof patch === `function` ? patch(state) : patch)
      listeners.forEach(function (l) { l() })
    }
    function subscribe(l) { listeners.add(l); return function () { listeners.delete(l) } }
    function useStore(sel) { return useSyncExternalStore(subscribe, function () { return sel(state) }) }

    async function api(path, opts) {
      var r = await fetch(`/dsh-easy-account/api/` + path, Object.assign({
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
        set({ err: ``, loading: true })
        Promise.resolve(fn.apply(null, args)).catch(function (e) {
          set({ err: String(e && e.message || e) })
        }).finally(function () { set({ loading: false }) })
      }
    }

    var actions = {
      open: guard(async function (tab) {
        set({ tab: tab })
        if (!state.me) set({ me: await api(`me`) })
        if (tab === `users` && !state.me.isAdmin) { set({ tab: `sessions` }); actions.loadSessions(); return }
        if (tab === `users` && state.me.isAdmin) actions.loadUsers()
        if (tab === `roles`) actions.loadRoles()
        if (tab === `matrix`) actions.loadMatrix()
        if (tab === `gates` && state.me.isAdmin) actions.loadGates()
        if (tab === `sessions`) actions.loadSessions()
      }),
      close: function () { set({ tab: null, err: `` }) },
      logout: guard(async function () {
        await api(`logout`, { method: `POST` })
        location.href = `/dsh-easy-account/login`
      }),
      loadUsers: guard(async function () {
        var [u, r] = await Promise.all([api(`users`), api(`roles`)])
        set({ users: u.users, roles: r.roles })
      }),
      loadRoles: guard(async function () {
        var r = await api(`roles`)
        set({ roles: r.roles })
      }),
      loadMatrix: guard(async function () {
        var [p, r] = await Promise.all([api(`points`), api(`roles`)])
        var roleId = state.roleId && r.roles.some(function (x) { return x.id === state.roleId }) ? state.roleId : r.roles[0] && r.roles[0].id
        set({ points: p.points, roles: r.roles, roleId: roleId })
        if (roleId != null) actions.loadAccess(roleId)
      }),
      loadGates: guard(async function () {
        var g = await api(`gates`)
        set({ gates: g.gates })
      }),
      loadSessions: guard(async function (all) {
        var scope = all === undefined ? state.sessionsAll : !!all
        var q = scope ? `` : `?all=0`
        var s = await api(`sessions` + q)
        set({ sessions: s.sessions, current: s.current, sessionsAll: scope })
      }),
      revokeSession: guard(async function (id) {
        await api(`sessions/` + id, { method: `DELETE` })
        actions.loadSessions()
      }),
      addGate: guard(async function (prefix, note) {
        await api(`gates`, { method: `POST`, body: JSON.stringify({ prefix: prefix, note: note }) })
        actions.loadGates()
      }),
      deleteGate: guard(async function (prefix) {
        await api(`gates/delete`, { method: `POST`, body: JSON.stringify({ prefix: prefix }) })
        actions.loadGates()
      }),
      loadAccess: guard(async function (roleId) {
        var a = await api(`roles/` + roleId + `/access`)
        set({ roleId: roleId, draft: Object.assign({}, a), dirty: false })
      }),
      addUser: guard(async function (username, password, roleId) {
        await api(`users`, { method: `POST`, body: JSON.stringify({ username: username, password: password, roleId: Number(roleId) }) })
        actions.loadUsers()
      }),
      setUserRole: guard(async function (id, roleId) {
        await api(`users/` + id, { method: `PUT`, body: JSON.stringify({ roleId: Number(roleId) }) })
        actions.loadUsers()
      }),
      resetPassword: guard(async function (id, password) {
        await api(`users/` + id, { method: `PUT`, body: JSON.stringify({ password: password }) })
      }),
      deleteUser: guard(async function (id) {
        await api(`users/` + id, { method: `DELETE` })
        actions.loadUsers()
      }),
      addRole: guard(async function (name, description) {
        await api(`roles`, { method: `POST`, body: JSON.stringify({ name: name, description: description }) })
        actions.loadRoles()
      }),
      deleteRole: guard(async function (id) {
        await api(`roles/` + id, { method: `DELETE` })
        actions.loadRoles()
      }),
      saveAccess: guard(async function () {
        var draft = state.draft || {}
        var full = {}
        var codes = [`*`].concat((state.points || EMPTY_LIST).map(function (p) { return p.code }))
        codes.forEach(function (c) { full[c] = draft[c] || null })
        await api(`roles/` + state.roleId + `/access`, { method: `PUT`, body: JSON.stringify({ access: full }) })
        set({ savedAt: Date.now(), dirty: false })
        set({ me: await api(`me`) })
      }),
      toggle: function (code, want) {
        set(function (s) {
          var draft = Object.assign({}, s.draft || {})
          // 读 chip 三态推进：无→读、读→清除、读写→收窄为只读；写 chip：无/读→读写、读写→清除。
          if (want === `rw`) draft[code] = draft[code] === `rw` ? null : `rw`
          else draft[code] = draft[code] === `r` ? null : `r`
          return { draft: draft, dirty: true, savedAt: null }
        })
      },
      changePassword: guard(async function (oldPw, newPw) {
        await api(`password`, { method: `POST`, body: JSON.stringify({ oldPassword: oldPw, newPassword: newPw }) })
        set({ pwDone: true })
        setTimeout(function () { location.href = `/dsh-easy-account/login` }, 900)
      }),
    }

    // ---------- 样式：官方设计令牌 + settings-plugins 分区同款版式 ----------
    var css = [
      `.erb-section{max-width:760px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex;padding-bottom:8px}`,
      `.erb-head{flex-direction:column;gap:2px;display:flex}`,
      `.erb-heading{margin:0;font-size:18px;font-weight:600}`,
      `.erb-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}`,
      `.erb-who{display:flex;align-items:center;gap:10px;flex-shrink:0}`,
      `.erb-tabs{border-bottom:.5px solid var(--dsw-alias-border-l2);align-items:flex-end;gap:22px;margin-top:2px;display:flex}`,
      `.erb-tab{color:var(--dsw-alias-label-tertiary);font:inherit;cursor:pointer;background:0 0;border:0;padding:7px 1px 9px;font-size:13px;line-height:20px;position:relative}`,
      `.erb-tab[data-active=true]{color:var(--dsw-alias-label-primary)}`,
      `@media (hover:hover){.erb-tab:hover{color:var(--dsw-alias-label-primary)}}`,
      `.erb-tab[data-active=true]:after{background:var(--dsw-alias-label-primary);content:"";border-radius:2px 2px 0 0;height:2px;position:absolute;bottom:-1px;left:0;right:0}`,
      `.erb-panel{min-width:0;padding-top:2px;flex-direction:column;gap:10px;display:flex}`,
      `.erb-cards{flex-direction:column;gap:10px;margin:0;padding:0;list-style:none;display:flex}`,
      `.erb-card{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);padding:12px 14px;flex-direction:column;gap:4px;display:flex}`,
      `.erb-row{flex-direction:row;align-items:center;justify-content:space-between;gap:12px}`,
      `.erb-rowmain{min-width:0;align-items:baseline;gap:8px;flex-wrap:wrap;display:flex}`,
      `.erb-name{font-size:14px;font-weight:500}`,
      `.erb-meta{color:var(--dsw-alias-label-tertiary);font-size:12px}`,
      `.erb-desc{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px;margin:0}`,
      `.erb-acts{align-items:center;gap:8px;flex-shrink:0;display:flex}`,
      `.erb-form{flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap;display:flex}`,
      `.erb-input{flex:1;min-width:140px}`,
      `.erb-grouptitle{color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:600;margin:8px 0 -2px}`,
      `.erb-groupline{align-items:baseline;justify-content:space-between;gap:8px;display:flex}`,
      `.erb-tablewrap{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);overflow:hidden}`,
      `.erb-table{border-collapse:collapse;width:100%;font-size:13px}`,
      `.erb-table th{color:var(--dsw-alias-label-tertiary);text-align:left;font-weight:500;font-size:12px;padding:7px 12px;border-bottom:.5px solid var(--dsw-alias-border-l2)}`,
      `.erb-table td{border-bottom:.5px solid var(--dsw-alias-border-l2);padding:9px 12px;vertical-align:middle}`,
      `.erb-table tr:last-child td{border-bottom:0}`,
      `.erb-chip{border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);cursor:pointer;border-radius:999px;background:transparent;padding:2px 12px;font:inherit;font-size:12px;line-height:18px}`,
      `.erb-chip[data-on=true]{border-color:var(--dsw-alias-border-l3,var(--dsw-alias-border-l2));color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-raised-secondary,transparent);font-weight:600}`,
      `.erb-empty{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px}`,
      `.erb-err{color:var(--dsw-alias-state-error-primary);margin:0;font-size:13px}`,
      `.erb-ok{color:var(--dsw-alias-state-success-primary)}`,
      `.erb-dirty{color:var(--dsw-alias-state-business-primary)}`,
      `.erb-danger{color:var(--dsw-alias-state-error-primary)}`,
      `.erb-foot{align-items:center;gap:10px;display:flex}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="dsh-easy-account/admin.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.dataset.plugin = `dsh-easy-account`
      tag.dataset.pluginCss = `dsh-easy-account/admin.css`
      tag.textContent = css
      document.head.appendChild(tag)
    }

    function Tabs() {
      var tab = useStore(function (s) { return s.tab })
      var me = useStore(function (s) { return s.me })
      var item = function (key, label) {
        return jsx(`button`, {
          className: `erb-tab`, "data-active": tab === key, role: `tab`,
          onClick: function () { actions.open(key) }, children: label,
        }, key)
      }
      var items = me && me.isAdmin
        ? [item(`users`, `成员`), item(`roles`, `角色`), item(`matrix`, `功能授权`), item(`gates`, `路由闸`), item(`sessions`, `登录设备`), item(`password`, `修改密码`)]
        : [item(`sessions`, `登录设备`), item(`password`, `修改密码`)]
      return jsxs(`nav`, { className: `erb-tabs`, children: items })
    }

    // 通用确认弹窗（官方 Modal）
    function Confirm(props) {
      return jsx(P.Modal, {
        open: true, onClose: props.onCancel, title: props.title,
        description: props.description, closeLabel: `取消`,
        footer: jsxs(`div`, { className: `erb-acts`, children: [
          jsx(P.Button, { variant: `outline`, size: `sm`, onClick: props.onCancel, children: `取消` }, `c`),
          jsx(P.Button, { variant: `primary`, size: `sm`, className: `erb-danger`, onClick: props.onConfirm, children: props.confirmLabel || `删除` }, `d`),
        ] }),
      })
    }

    function UsersTab() {
      var users = useStore(function (s) { return s.users || EMPTY_LIST })
      var roles = useStore(function (s) { return s.roles || EMPTY_LIST })
      var me = useStore(function (s) { return s.me })
      var form = useState(null)
      var adding = form[0] !== null
      var value = form[0] || { username: ``, password: ``, roleId: roles[0] && roles[0].id }
      var patch = function (p) { form[1](Object.assign({}, value, p)) }
      var reset = useState(null)   // 正在重置密码的用户 id
      var del = useState(null)     // 正在确认删除的 {id, username}
      var pw = useState(``)
      return jsxs(`div`, { className: `erb-panel`, children: [
        adding ? jsxs(`div`, { className: `erb-card erb-form`, children: [
          jsx(P.Input, { className: `erb-input`, placeholder: `用户名`, "aria-label": `用户名`, value: value.username, onChange: function (e) { patch({ username: e.target.value }) } }, `u`),
          jsx(P.Input, { className: `erb-input`, type: `password`, placeholder: `初始密码（≥6 位）`, "aria-label": `初始密码`, value: value.password, onChange: function (e) { patch({ password: e.target.value }) } }, `p`),
          jsxs(`select`, { className: `erb-input`, style: { fontSize: 13 }, value: value.roleId, onChange: function (e) { patch({ roleId: Number(e.target.value) }) }, children: [
            roles.map(function (r) { return jsx(`option`, { value: r.id, children: r.name }, r.id) }),
          ] }, `r`),
          jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !value.username || !value.password, onClick: function () { actions.addUser(value.username, value.password, value.roleId); form[1](null) }, children: `添加` }, `a`),
          jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { form[1](null) }, children: `取消` }, `x`),
        ] }) : null,
        !adding ? jsx(`div`, { className: `erb-foot`, children: jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { form[1]({ username: ``, password: ``, roleId: roles[0] && roles[0].id }) }, children: `添加成员` }) }) : null,
        users.length === 0 ? jsx(`p`, { className: `erb-empty`, children: `暂无成员` }) : null,
        users.length > 0 ? jsx(`div`, { className: `erb-tablewrap`, children: jsxs(`table`, { className: `erb-table`, children: [
          jsx(`thead`, { children: jsxs(`tr`, { children: [
            jsx(`th`, { children: `User` }, `h1`), jsx(`th`, { children: `Roles` }, `h2`),
            jsx(`th`, { children: `Status` }, `h3`), jsx(`th`, { children: `操作` }, `h4`),
          ] }) }),
          jsx(`tbody`, { children: users.map(function (u) {
            var isMe = !!me && !!me.user && me.user.id === u.id
            var row = jsxs(`tr`, { children: [
              jsxs(`td`, { children: [
                jsx(`span`, { className: `erb-name`, children: u.username }, `n`),
                jsx(`p`, { className: `erb-meta`, style: { margin: 0 }, children: `加入于 ` + new Date(u.createdAt).toLocaleDateString() }, `j`),
              ] }, `c1`),
              jsx(`td`, { children: jsx(`span`, { className: `erb-name`, style: { fontWeight: 400 }, children: u.roleName || `未分配` }, `c2`) }, `c2`),
              jsx(`td`, { children: isMe ? jsx(P.Tag, { tone: `info`, children: `本账号` }, `m`)
                : u.roleId ? jsx(P.Tag, { tone: `success`, children: `正常` }, `ok`)
                : jsx(P.Tag, { tone: `danger`, children: `无角色` }, `nr`) }, `c3`),
              jsxs(`td`, { children: jsxs(`div`, { className: `erb-acts`, children: [
                jsxs(`select`, { className: `erb-input`, style: { width: `auto`, flex: `0 0 auto`, fontSize: 13 }, value: u.roleId, "aria-label": u.username + ` 的角色`, onChange: function (e) { actions.setUserRole(u.id, e.target.value) }, children: [
                  roles.map(function (r) { return jsx(`option`, { value: r.id, children: r.name }, r.id) }),
                ] }, `s`),
                jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { reset[1](reset[0] === u.id ? null : u.id); pw[1](``) }, children: `重置密码` }, `p`),
                jsx(P.Button, { variant: `ghost`, size: `sm`, className: `erb-danger`, onClick: function () { del[1]({ id: u.id, username: u.username }) }, children: `删除` }, `d`),
              ] }) }, `c4`),
            ] }, u.id)
            var rzRow = reset[0] === u.id ? jsx(`tr`, { children: jsx(`td`, { colSpan: 4, children: jsxs(`div`, { className: `erb-form`, children: [
              jsx(P.Input, { className: `erb-input`, type: `password`, placeholder: `为 ` + u.username + ` 设置新密码（≥6 位）`, "aria-label": `新密码`, value: pw[0], onChange: function (e) { pw[1](e.target.value) } }, `i`),
              jsx(P.Button, { variant: `primary`, size: `sm`, disabled: pw[0].length < 6, onClick: function () { actions.resetPassword(u.id, pw[0]); reset[1](null) }, children: `保存` }, `s`),
              jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { reset[1](null) }, children: `取消` }, `c`),
            ] }) }) }, `rz`) : null
            return [row, rzRow]
          }) }),
        ] }) }) : null,
        del[0] ? jsx(Confirm, {
          title: `删除成员`,
          description: `确定删除用户 “` + del[0].username + `”？其登录会话将立即失效，此操作不可恢复。`,
          onCancel: function () { del[1](null) },
          onConfirm: function () { actions.deleteUser(del[0].id); del[1](null) },
        }) : null,
      ] })
    }

    function RolesTab() {
      var roles = useStore(function (s) { return s.roles || EMPTY_LIST })
      var form = useState({ name: ``, description: `` })
      var value = form[0]
      var patch = function (p) { form[1](Object.assign({}, value, p)) }
      var del = useState(null)
      return jsxs(`div`, { className: `erb-panel`, children: [
        jsxs(`div`, { className: `erb-card erb-form`, children: [
          jsx(P.Input, { className: `erb-input`, placeholder: `角色名`, "aria-label": `角色名`, value: value.name, onChange: function (e) { patch({ name: e.target.value }) } }, `n`),
          jsx(P.Input, { className: `erb-input`, placeholder: `说明（可空）`, "aria-label": `角色说明`, value: value.description, onChange: function (e) { patch({ description: e.target.value }) } }, `d`),
          jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !value.name, onClick: function () { actions.addRole(value.name, value.description); form[1]({ name: ``, description: `` }) }, children: `新建角色` }, `a`),
        ] }),
        jsx(`ul`, { className: `erb-cards`, children: roles.map(function (r) {
          return jsx(`li`, { className: `erb-card erb-row`, children: jsxs(`div`, { className: `erb-rowmain`, children: [
            jsx(`span`, { className: `erb-name`, children: r.name }, `n`),
            r.builtin ? jsx(P.Tag, { tone: `info`, children: `内置` }, `b`) : null,
            r.description ? jsx(`span`, { className: `erb-meta`, children: r.description }, `d`) : null,
            r.builtin ? null : jsx(`div`, { className: `erb-acts`, style: { marginLeft: `auto` }, children:
              jsx(P.Button, { variant: `ghost`, size: `sm`, className: `erb-danger`, onClick: function () { del[1]({ id: r.id, name: r.name }) }, children: `删除` }) }, `a`),
          ] }) }, r.id)
        }) }),
        del[0] ? jsx(Confirm, {
          title: `删除角色`,
          description: `确定删除角色 “` + del[0].name + `”？该角色下成员将失去对应授权。`,
          onCancel: function () { del[1](null) },
          onConfirm: function () { actions.deleteRole(del[0].id); del[1](null) },
        }) : null,
      ] })
    }

    // 授权 chip：授予=高亮、未授予=置灰；两者都可点击切换（点击即授予/收回）。
    // 读 chip 在“读写”态点击=收窄为只读；写 chip 在“读写”态点击=收回全部。
    function AccessChips(props) {
      var rw = props.value === `rw`
      var r = props.value === `r` || rw
      return jsxs(`div`, { className: `erb-acts`, children: [
        jsx(`button`, { type: `button`, className: `erb-chip`, "data-on": r, "aria-pressed": r, onClick: function () { actions.toggle(props.code, `r`) }, children: `读` }, `r`),
        jsx(`button`, { type: `button`, className: `erb-chip`, "data-on": rw, "aria-pressed": rw, onClick: function () { actions.toggle(props.code, `rw`) }, children: `写` }, `w`),
      ] })
    }

    function MatrixTab() {
      var points = useStore(function (s) { return s.points || EMPTY_LIST })
      var roles = useStore(function (s) { return s.roles || EMPTY_LIST })
      var roleId = useStore(function (s) { return s.roleId })
      var draft = useStore(function (s) { return s.draft || EMPTY_DRAFT })
      var dirty = useStore(function (s) { return s.dirty })
      var savedAt = useStore(function (s) { return s.savedAt })
      var groups = []
      var last = null
      points.forEach(function (p) {
        if (p.plugin !== last) { groups.push({ plugin: p.plugin, items: [] }); last = p.plugin }
        groups[groups.length - 1].items.push(p)
      })
      var role = roles.filter(function (x) { return x.id === roleId })[0] || null
      var grantedAll = points.filter(function (p) { return !!draft[p.code] }).length
      return jsxs(`div`, { className: `erb-panel`, children: [
        roles.length > 0 ? jsx(P.SegmentedControl, {
          id: `dsh-easy-account-role`, label: `角色`,
          value: roleId == null ? `` : String(roleId),
          options: roles.map(function (r) { return { value: String(r.id), label: r.name } }),
          onChange: function (v) { actions.loadAccess(Number(v)) },
        }) : null,
        // 账号详情面板：只描述当前选中角色（角色列表只是顶部的选择器）。
        role ? jsxs(`div`, { className: `erb-card`, children: [
          jsxs(`div`, { className: `erb-rowmain`, children: [
            jsx(`span`, { className: `erb-name`, children: role.name }, `n`),
            role.builtin ? jsx(P.Tag, { tone: `info`, children: `内置` }, `b`) : null,
            role.description ? jsx(`span`, { className: `erb-meta`, children: role.description }, `d`) : null,
          ] }),
          jsx(`p`, { className: `erb-meta`, style: { margin: 0 }, children: jsxs(React.Fragment, { children: [
            `已授权 ` + grantedAll + ` / ` + points.length + ` 个资源点`,
            draft[`*`] ? ` · 含 ALL 总开关（未来新插件自动放行）` : ` · 未开 ALL 总开关`,
          ] }) }, `g`)
        ] }) : null,
        points.length > 0 ? jsx(`ul`, { className: `erb-cards`, children: jsxs(`li`, { className: `erb-card erb-row`, children: [
          jsxs(`div`, { className: `erb-rowmain`, children: [
            jsx(`span`, { className: `erb-name`, children: `全部功能` }, `n`),
            jsx(`span`, { className: `erb-meta`, children: `含未来新插件（code: *）` }, `m`),
          ] }),
          AccessChips({ code: `*`, value: draft[`*`] }),
        ] }) }) : null,
        groups.map(function (g) {
          var granted = g.items.filter(function (p) { return !!draft[p.code] }).length
          return jsxs(`div`, { style: { display: `flex`, flexDirection: `column`, gap: 10 }, children: [
            jsxs(`div`, { className: `erb-groupline`, children: [
              jsx(`p`, { className: `erb-grouptitle`, children: g.plugin }, `h`),
              jsx(`span`, { className: `erb-meta`, children: granted + ` / ` + g.items.length + ` 已授权` }, `g`),
            ] }),
            jsx(`ul`, { className: `erb-cards`, children: g.items.map(function (p) {
              return jsxs(`li`, { className: `erb-card erb-row`, children: [
                jsxs(`div`, { className: `erb-rowmain`, style: { flexDirection: `column`, alignItems: `flex-start`, gap: 2 }, children: [
                  jsx(`span`, { className: `erb-name`, children: p.name }, `n`),
                  p.description ? jsx(`p`, { className: `erb-desc`, children: p.description }, `d`) : null,
                  jsx(`span`, { className: `erb-meta`, children: p.code }, `c`),
                ] }),
                AccessChips({ code: p.code, value: draft[p.code] }),
              ] }, p.code)
            }) }),
          ] }, g.plugin)
        }),
        jsx(`div`, { className: `erb-foot`, children: jsxs(`div`, { className: `erb-acts`, children: [
          jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !dirty, onClick: function () { actions.saveAccess() }, children: `保存授权` }, `s`),
          dirty ? jsx(`span`, { className: `erb-dirty`, style: { fontSize: 13 }, children: `有未保存的修改` }) : null,
          !dirty && savedAt ? jsx(`span`, { className: `erb-ok`, style: { fontSize: 13 }, children: `已保存，对已登录用户约 5 秒内生效` }) : null,
        ] }) }),
      ] })
    }

    function GatesTab() {
      var gates = useStore(function (s) { return s.gates || EMPTY_LIST })
      var form = useState(null)
      var adding = form[0] !== null
      var value = form[0] || { prefix: ``, note: `` }
      var patch = function (p) { form[1](Object.assign({}, value, p)) }
      var del = useState(null)   // 正在确认删除的前缀
      return jsxs(`div`, { className: `erb-panel`, children: [
        jsx(`p`, { className: `erb-intro`, children: `登记的路径前缀在 dsh 进程内执法：无对应写权限的账号访问该前缀会被直接拒绝（登录前 401、登录后 403），不依赖反向代理。前缀会生成功能点 http:<前缀>，请到「功能授权」为角色勾选“写”；拥有 ALL 总开关的角色自动放行。` }),
        adding ? jsxs(`div`, { className: `erb-card erb-form`, children: [
          jsx(P.Input, { className: `erb-input`, placeholder: `路径前缀，如 /dsh-market`, "aria-label": `路径前缀`, value: value.prefix, onChange: function (e) { patch({ prefix: e.target.value }) } }, `p`),
          jsx(P.Input, { className: `erb-input`, placeholder: `说明（可空）`, "aria-label": `说明`, value: value.note, onChange: function (e) { patch({ note: e.target.value }) } }, `n`),
          jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !value.prefix.startsWith(`/`) || value.prefix === `/`, onClick: function () { actions.addGate(value.prefix, value.note); form[1](null) }, children: `登记` }, `a`),
          jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { form[1](null) }, children: `取消` }, `x`),
        ] }) : null,
        !adding ? jsx(`div`, { className: `erb-foot`, children: jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { form[1]({ prefix: ``, note: `` }) }, children: `登记前缀` }) }) : null,
        gates.length === 0 ? jsx(`p`, { className: `erb-empty`, children: `未登记任何受管前缀` }) : null,
        jsx(`ul`, { className: `erb-cards`, children: gates.map(function (g) {
          return jsxs(`li`, { className: `erb-card`, children: [
            jsxs(`div`, { className: `erb-row`, children: [
              jsxs(`div`, { className: `erb-rowmain`, children: [
                jsx(`span`, { className: `erb-name`, children: g.prefix }, `n`),
                g.note ? jsx(`span`, { className: `erb-meta`, children: g.note }, `t`) : null,
                jsx(`span`, { className: `erb-meta`, children: `功能点 http:` + g.prefix }, `c`),
              ] }),
              jsx(`div`, { className: `erb-acts`, children:
                jsx(P.Button, { variant: `ghost`, size: `sm`, className: `erb-danger`, onClick: function () { del[1](g.prefix) }, children: `移除` }, `d`) }),
            ] }),
          ] }, g.prefix)
        }) }),
        del[0] ? jsx(Confirm, {
          title: `移除路由闸`,
          description: `确定移除前缀 “` + del[0] + `” 的管控？该前缀下的接口将恢复为宿主默认准入。`,
          onCancel: function () { del[1](null) },
          onConfirm: function () { actions.deleteGate(del[0]); del[1](null) },
        }) : null,
      ] })
    }

    function SessionsTab() {
      var sessions = useStore(function (s) { return s.sessions || EMPTY_LIST })
      var current = useStore(function (s) { return s.current })
      var isAdmin = useStore(function (s) { return !!(s.me && s.me.isAdmin) })
      var all = useStore(function (s) { return s.sessionsAll })
      var fmt = function (ms) {
        try { return new Date(ms).toLocaleString(`zh-CN`, { hour12: false }) } catch (e) { return String(ms) }
      }
      return jsxs(`div`, { className: `erb-panel`, children: [
        jsxs(`div`, { className: `erb-card`, style: { gap: 10 }, children: [
          jsxs(`div`, { style: { display: `flex`, alignItems: `center`, justifyContent: `space-between`, gap: 12, flexWrap: `wrap` }, children: [
            jsx(`p`, { className: `erb-intro`, style: { margin: 0 }, children: `每次登录记录浏览器/设备、来源 IP 与 dsh 登录指纹；撤销后该会话立即失效。` }),
            isAdmin ? jsxs(`div`, { className: `erb-acts`, children: [
              jsx(P.Button, { variant: all ? `primary` : `outline`, size: `sm`, onClick: function () { actions.loadSessions(true) }, children: `全部账号` }, `a`),
              jsx(P.Button, { variant: !all ? `primary` : `outline`, size: `sm`, onClick: function () { actions.loadSessions(false) }, children: `仅自己` }, `b`),
            ] }) : null,
          ] }),
          jsx(`div`, { className: `erb-tablewrap`, children: jsxs(`table`, { className: `erb-table`, children: [
            jsxs(`thead`, { children: [
              jsx(`th`, { children: `账号` }), jsx(`th`, { children: `设备 / 浏览器` }),
              jsx(`th`, { children: `来源 IP` }), jsx(`th`, { children: `登录时间` }),
              jsx(`th`, { children: `dsh 指纹` }), jsx(`th`, { children: `操作` }),
            ] }),
            jsxs(`tbody`, { children: sessions.length === 0
              ? jsx(`tr`, { children: jsx(`td`, { colSpan: 6, children: jsx(`span`, { className: `erb-meta`, children: `暂无会话` }) }) })
              : sessions.map(function (s) {
                return jsxs(`tr`, { children: [
                  jsx(`td`, { children: s.username }),
                  jsx(`td`, { children: s.deviceLabel || `未知设备` }),
                  jsx(`td`, { children: s.clientIp || `—` }),
                  jsx(`td`, { children: fmt(s.createdAt) }),
                  jsx(`td`, { children: s.dshNonce ? jsx(`span`, { className: `erb-meta`, children: s.dshNonce.slice(0, 8) + `…` }) : `—` }),
                  jsx(`td`, { children: s.id === current
                    ? jsx(`span`, { className: `erb-meta`, children: `当前` })
                    : jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { actions.revokeSession(s.id) }, children: `撤销` }, `r`) }),
                ] }, s.id)
              }) }),
          ] }) }),
        ] }),
      ] })
    }

    function PasswordTab() {
      var pwDone = useStore(function (s) { return s.pwDone })
      var form = useState({ oldPassword: ``, newPassword: ``, confirm: `` })
      var value = form[0]
      var patch = function (p) { form[1](Object.assign({}, value, p)) }
      var bad = value.confirm !== `` && value.newPassword !== value.confirm
      return jsxs(`div`, { className: `erb-panel`, children: [
        jsxs(`div`, { className: `erb-card`, style: { maxWidth: 420, gap: 10 }, children: [
          jsx(P.Input, { type: `password`, placeholder: `原密码`, "aria-label": `原密码`, value: value.oldPassword, onChange: function (e) { patch({ oldPassword: e.target.value }) } }),
          jsx(P.Input, { type: `password`, placeholder: `新密码（≥6 位）`, "aria-label": `新密码`, value: value.newPassword, onChange: function (e) { patch({ newPassword: e.target.value }) } }),
          jsxs(`div`, { style: { display: `flex`, flexDirection: `column`, gap: 4 }, children: [
            jsx(P.Input, { type: `password`, placeholder: `确认新密码`, "aria-label": `确认新密码`, "aria-invalid": bad, value: value.confirm, onChange: function (e) { patch({ confirm: e.target.value }) } }),
            bad ? jsx(`p`, { className: `erb-err`, children: `两次输入的新密码不一致` }) : null,
          ] }),
          jsxs(`div`, { className: `erb-foot`, children: [
            jsx(P.Button, { variant: `primary`, size: `sm`, disabled: !value.oldPassword || value.newPassword.length < 6 || bad || !!pwDone, onClick: function () { actions.changePassword(value.oldPassword, value.newPassword) }, children: pwDone ? `已修改` : `保存并重新登录` }),
            jsx(`span`, { className: `erb-meta`, children: `修改后当前会话将退出，请用新密码重新登录` }),
          ] }),
        ] }),
      ] })
    }

    function NoAccess() {
      return jsxs(`div`, { className: `erb-card`, style: { padding: `20px 18px` }, children: [
        jsx(`p`, { className: `erb-name`, children: `无访问权限` }),
        jsxs(`p`, { className: `erb-desc`, children: [
          `当前账号（角色：`,
          useStore(function (s) { return s.me && s.me.role && s.me.role.name || `?` }),
          `）没有访问管理控制台的授权，仅可查看自己的登录设备与修改密码。如需授权请联系管理员。`,
        ] }),
      ] })
    }

    // 设置侧栏分区内容：外壳（settings.section 宿主）负责导航，
    // 组件挂载即激活，默认进“成员”页签（数据加载走 actions.open）。
    function Section() {
      var tab = useStore(function (s) { return s.tab })
      var err = useStore(function (s) { return s.err })
      var me = useStore(function (s) { return s.me })
      useEffect(function () { actions.open(state.tab || `users`) }, [])
      var isAdmin = !!me && me.isAdmin
      return jsxs(`div`, { className: `erb-section`, children: [
        jsxs(`header`, { className: `erb-head`, style: { flexDirection: `row`, alignItems: `flex-start`, justifyContent: `space-between`, gap: 16 }, children: [
          jsxs(`div`, { className: `erb-head`, children: [
            jsx(`h1`, { className: `erb-heading`, children: `访问控制` }, `t`),
            jsx(`p`, { className: `erb-intro`, children: `管理成员账号、角色与各功能点的访问授权` }, `i`),
          ] }),
          me ? jsxs(`div`, { className: `erb-who`, children: [
            jsx(`span`, { className: `erb-meta`, children: me.user.username + ` · ` + (me.role && me.role.name || `无角色`) }, `w`),
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { actions.logout() }, children: `退出登录` }, `lo`),
          ] }) : null,
        ] }),
        Tabs(),
        me ? (!isAdmin && tab !== `password` && tab !== `sessions` ? jsx(NoAccess, {}) : null) : null,
        isAdmin && tab === `users` ? jsx(UsersTab, {}) : null,
        isAdmin && tab === `roles` ? jsx(RolesTab, {}) : null,
        isAdmin && tab === `matrix` ? jsx(MatrixTab, {}) : null,
        isAdmin && tab === `gates` ? jsx(GatesTab, {}) : null,
        tab === `sessions` ? jsx(SessionsTab, {}) : null,
        tab === `password` ? jsx(PasswordTab, {}) : null,
        err ? jsx(`p`, { className: `erb-err`, children: err }, `e`) : null,
      ] })
    }

    var en = { nav: `Access`, title: `Access`, description: `Members, roles and feature access` }
    var zh = { nav: `访问控制`, title: `访问控制`, description: `管理成员账号、角色与各功能点的访问授权` }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyRbacAdmin`, { en: en, zh: zh }) })
      var t = ctx.locale.bind(`easyRbacAdmin`)
      // easy-settings 设置中心接入：页签 + 整页（执法在服务端 API，这里只是界面）。
      ctx.effect(function () {
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `dsh-easy-account`, order: 10 },
            function (p) { return p.Tab({ id: `dsh-easy-account`, label: t(`nav`) }) })
        })
        ctx.slots.inject(`easy-settings.page`, function () {
          return ctx.slots.register({ name: `easy-settings.page`, key: `dsh-easy-account` }, Section)
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
