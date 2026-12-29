// dsh-easy-account 客户端合并 bundle ——【生成物，勿手改】
// 构建：node scripts/build-client.cjs
// 来源：lib/client-src/<件>.js。
// 合并 = IIFE 顶层隔离 + 顺序装配；件代码零改写，件间协作照旧只走宿主槽位。
window.__ModuleLoader__.load({
  // 浏览器模块身份 = package.json 的 name（官方 dsh-client-modules 按包名解析），
  // 不是 cordis 插件 id；否则报 loaded without registering "<包名>" via __ModuleLoader__.load。
  id: `@easy66666666/dsh-easy-account`,
  factory: require => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    const FEATURE_ORDER = []
    const FEATURE_MODS = []
    function __feat(name, fn) {
      try {
        FEATURE_ORDER.push(name)
        FEATURE_MODS.push(fn(require))
      } catch (e) {
        console.error(`[dsh-easy-account] 客户端件「${name}」装载失败（其余件继续）`, e)
      }
    }
    // ======== 件：settings（以下工厂体原样来自 lib/client-src/settings.js）========
    __feat(`settings`, function (require) {

    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var useState = React.useState

    var MENU_SLOT = `easy.shell.menu`
    var TAB_SLOT = `easy-settings.tab`
    var PAGE_SLOT = `easy-settings.page`
    var STORE_KEY = `easy-settings.active`
    var ME_URL = `/dsh-easy-account/api/me`
    // 管理员专属设置页：统一在此收口显隐，贡献方页签照常注册，不必各自判权。
    // 数据源只有 /dsh-easy-account/api/me 的 isAdmin（实时读角色库，降权立即生效）。
    var ADMIN_ONLY_TABS = {
      'dsh-easy-genimage': true, 'dsh-easy-genvideo': true,
      'dsh-easy-brand': true, 'easy-fw-tools': true,
      'easy-admin-lock': true, 'easy-always-allow': true, 'easy-remote-machines': true,
    }

    var css = [
      `.es-modal{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center}`,
      `.es-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur)}`,
      `.es-panel{position:relative;z-index:1;display:grid;grid-template-columns:212px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);grid-template-areas:'brand header' 'nav content';width:min(1200px,calc(100vw - 64px));height:min(840px,calc(100vh - 2 * max(24px, var(--dsh-frame-overlay-top, 24px))));max-width:calc(100vw - 48px);border-radius:var(--dsw-radius-panel);overflow:hidden;background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}`,
      `.es-brand{grid-area:brand;display:flex;align-items:center;gap:8px;padding:14px 16px 10px;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600}`,
      `.es-header{grid-area:header;display:flex;justify-content:flex-end;align-items:center;padding:10px 16px}`,
      `.es-nav{grid-area:nav;display:flex;flex-direction:column;gap:2px;padding:4px 12px 12px;overflow-y:auto;border-right:.5px solid var(--dsw-alias-border-l2)}`,
      `.es-content{grid-area:content;min-width:0;overflow-y:auto;padding:4px 20px 20px}`,
      `.es-tab{width:100%;text-align:left;border:none;background:0 0;cursor:pointer;border-radius:8px;padding:7px 10px;font:inherit;font-size:13px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
      `@media (hover:hover){.es-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}`,
      `.es-tab-on{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}`,
      `.es-empty{color:var(--dsw-alias-label-tertiary);font-size:13px}`,
      `@media (max-width:767px){.es-panel{grid-template-columns:140px minmax(0,1fr);width:calc(100vw - 24px)}}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-settings/hub.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.setAttribute(`data-plugin-css`, `easy-settings/hub.css`)
      tag.textContent = css
      document.head.appendChild(tag)
    }

    // 模块级开合信号：菜单行点击 → 常驻锚点里的弹窗出现。
    var openValue = false
    var openListeners = []
    function setHubOpen(v) {
      openValue = !!v
      for (var i = 0; i < openListeners.length; i++) openListeners[i](openValue)
    }
    function useHubOpen() {
      var s = useState(openValue)
      var v = s[0], setV = s[1]
      React.useEffect(function () {
        openListeners.push(setV)
        setV(openValue)
        return function () {
          var i = openListeners.indexOf(setV)
          if (i >= 0) openListeners.splice(i, 1)
        }
      }, [])
      return v
    }

    // 管理员身份（打开设置中心时现取，实时读角色库，降权后下次打开即收起管理员页签）。
    var adminValue = false
    var adminListeners = []
    function setAdmin(v) {
      adminValue = !!v
      for (var i = 0; i < adminListeners.length; i++) adminListeners[i](adminValue)
    }
    function useAdmin() {
      var s = useState(adminValue)
      var v = s[0], setV = s[1]
      React.useEffect(function () {
        adminListeners.push(setV)
        setV(adminValue)
        return function () {
          var i = adminListeners.indexOf(setV)
          if (i >= 0) adminListeners.splice(i, 1)
        }
      }, [])
      return v
    }
    function loadAdmin() {
      if (typeof fetch !== `function`) return
      fetch(ME_URL, { credentials: `same-origin`, cache: `no-store` })
        .then(function (r) { return r.ok ? r.json() : null })
        .then(function (d) { setAdmin(!!(d && d.isAdmin)) })
        .catch(function () { setAdmin(false) })
    }

    function loadActive() {
      try { return window.localStorage.getItem(STORE_KEY) || null } catch (e) { return null }
    }
    function saveActive(id) {
      try {
        if (id) window.localStorage.setItem(STORE_KEY, id)
        else window.localStorage.removeItem(STORE_KEY)
      } catch (e) { /* 隐私模式等：记住选中只在本次会话内 */ }
    }

    // 账户菜单里的行：官方 MenuItemButton，与「设置」同款版式；点击先关菜单。
    function Row(props) {
      var t = props.t
      var slot = props.slot || {}
      return jsx(P.MenuItemButton, {
        icon: jsx(P.IconSlidersTwoOutlineRegular, { size: 16 }),
        onSelect: function () {
          if (typeof slot.close === `function`) slot.close()
          setHubOpen(true)
        },
        children: t(`title`),
      })
    }

    // 常驻锚点：关闭态渲染 null；打开态渲染大弹窗（左栏页签 + 右栏整页）。
    function Hub(props) {
      var t = props.t
      var open = useHubOpen()
      var isAdmin = useAdmin()
      var sAct = useState(loadActive)
      var active = sAct[0], setActive = sAct[1]
      function select(id) { setActive(id); saveActive(id) }
      React.useEffect(function () {
        if (!open) return undefined
        loadAdmin()
        if (typeof document === `undefined`) return undefined
        function onKey(e) { if (e.key === `Escape`) setHubOpen(false) }
        document.addEventListener(`keydown`, onKey)
        return function () { document.removeEventListener(`keydown`, onKey) }
      }, [open])
      // 降权或 localStorage 残留管理员页 id 时，不渲染该页（fail-closed）。
      var safeActive = !isAdmin && ADMIN_ONLY_TABS[active] ? `` : active
      var renderSlot = typeof props.renderSlot === `function` ? props.renderSlot : function () { return null }
      if (!open) return null
      return jsxs(`div`, { className: `es-modal`, role: `dialog`, "aria-modal": `true`, "aria-label": t(`title`), children: [
        jsx(`div`, { className: `es-mask`, onClick: function () { setHubOpen(false) } }),
        jsxs(`div`, { className: `es-panel`, children: [
          jsxs(`div`, { className: `es-brand`, children: [
            jsx(P.IconSlidersTwoOutlineRegular, { size: 15 }),
            jsx(`span`, { children: t(`title`) }),
          ] }),
          jsx(`div`, { className: `es-header`, children:
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { setHubOpen(false) }, children: t(`close`) }) }),
          jsx(`nav`, { className: `es-nav`, "aria-label": t(`title`), children:
            renderSlot(TAB_SLOT, { active: safeActive, select: select, open: function () { setHubOpen(true) },
              close: function () { setHubOpen(false) },
              Tab: function (q) {
                if (!isAdmin && ADMIN_ONLY_TABS[q.id]) return null
                return jsx(`button`, { type: `button`,
                  className: `es-tab` + (safeActive === q.id ? ` es-tab-on` : ``),
                  onClick: q.onClick || function () { select(q.id) }, children: q.label })
              } }) }),
          jsx(`div`, { className: `es-content`, children:
            renderSlot(PAGE_SLOT, {}, {
              entryKey: safeActive || ``,
              fallback: jsx(`p`, { className: `es-empty`, children: t(`empty`) }),
            }) }),
        ] }),
      ] })
    }

    var zh = {
      title: `设置中心`, close: `关闭`,
      empty: `从左侧选择要配置的插件页面。没有页签时，先在对应插件里启用其设置中心接入。`,
    }
    var en = {
      title: `Settings`, close: `Close`,
      empty: `Pick a plugin page on the left. If no tabs show up, enable each plugin's hub entry first.`,
    }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easySettings`, { zh: zh, en: en }) })
      var t = ctx.locale.bind(`easySettings`)
      // 常驻锚点：不渲染可见内容，只承载弹窗与两个自有子槽位的声明。
      ctx.effect(function () {
        ctx.slots.inject(`sidebar.footer.action`, function () {
          var decl = {}
          decl[TAB_SLOT] = { kind: `list`, scope: `root` }
          decl[PAGE_SLOT] = { kind: `keyed`, scope: `root` }
          return ctx.slots.register({
            name: `sidebar.footer.action`,
            id: `easy-settings`,
            locale: `easySettings`,
            children: decl,
          }, function (props) { return Hub({ t: t, renderSlot: props && props.renderSlot }) })
        })
      })
      // 账户菜单入口（easy-shell-menu 的共享子槽；缺席时等待声明，无害）。
      ctx.effect(function () {
        ctx.slots.inject(MENU_SLOT, function () {
          return ctx.slots.register({
            name: MENU_SLOT,
            id: `easy-settings`,
            order: 5,
          }, function (props) { return Row({ t: t, slot: props }) })
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
    })

    // ======== 件：shell-menu（以下工厂体原样来自 lib/client-src/shell-menu.js）========
    __feat(`shell-menu`, function (require) {

    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var useState = React.useState
    var useEffect = React.useEffect
    var useRef = React.useRef
    var useSyncExternalStore = React.useSyncExternalStore

    var LAUNCHER_SLOT = `settings.launcher`
    var MENU_SLOT = `easy.shell.menu`
    // 宿主「打开官方设置弹窗」回调的模块级留存：Launcher（settings.launcher 条目）
    // 渲染时写入，easy-settings 的「官方设置」动作页签点击时读取。
    var hostOpenSettings = null
    // easy-settings 弹窗的 owner props（含 open/close）：「官方设置」页签渲染时留存。
    // 官方弹窗关闭（settingsOpen 下降沿）后用 open() 把 easy设置 拉回来——用户不该
    // 每次看完官方设置再手动重开一遍。
    var hubTabProps = null
    var pendingReopen = false
    // 官方 AccountMenu 注册时用默认 priority（0）。single 槽同值会抛异常并炸掉整条
    // 注册流，必须更低才顶得掉它。
    var PRIORITY = -1

    // 样式只走注入 <style> + 官方设计令牌（禁硬编码颜色）。
    var css = [
      `.esm-trigger{border:0;background:none;border-radius:var(--dsw-radius-lg,12px);`,
      `color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;align-items:center;`,
      `gap:8px;width:100%;display:flex;padding:6px 8px}`,
      `.esm-trigger:hover{background:var(--dsw-alias-bg-raised-secondary,transparent)}`,
      `.esm-trigger[data-collapsed=true]{justify-content:center;padding:6px}`,
      `.esm-avatar{border-radius:var(--dsw-radius-lg,12px);`,
      `background:var(--dsw-alias-bg-raised-secondary,transparent);`,
      `color:var(--dsw-alias-label-secondary);flex:none;justify-content:center;align-items:center;`,
      `width:24px;height:24px;font-size:12px;font-weight:600;display:flex}`,
      `.esm-who{flex-direction:column;flex:1;min-width:0;display:flex}`,
      `.esm-name{text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);`,
      `font-size:13px;font-weight:500;line-height:18px;overflow:hidden}`,
      `.esm-role{text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);`,
      `font-size:11px;line-height:14px;overflow:hidden}`,
    ].join(`\n`)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-shell-menu/launcher.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.setAttribute(`data-plugin-css`, `easy-shell-menu/launcher.css`)
      tag.textContent = css
      document.head.appendChild(tag)
    }

    // ---------- 身份 store（只读 dsh-easy-account，全模块一份）----------
    // 选择器只返回标量或整份引用：渲染路径里造 || {} 会让快照每次都变（React #185）。
    var state = { me: null, status: `idle` } // status: idle | loading | ready | missing
    var listeners = new Set()
    function set(patch) {
      state = Object.assign({}, state, patch)
      listeners.forEach(function (l) { l() })
    }
    function subscribe(l) {
      listeners.add(l)
      return function () { listeners.delete(l) }
    }
    function useSlice(sel) { return useSyncExternalStore(subscribe, function () { return sel(state) }) }

    var loadRequested = 0
    function loadMe() {
      if (loadRequested) return
      loadRequested = 1
      set({ status: `loading` })
      fetch(`/dsh-easy-account/api/me`, { credentials: `same-origin` })
        .then(function (r) { return r.ok ? r.json() : null })
        .then(function (d) { set(d && d.user ? { me: d, status: `ready` } : { me: null, status: `missing` }) })
        .catch(function () { set({ me: null, status: `missing` }) })
    }
    // 官方那块菜单没有登出入口（它只有平台账号的退出），换人历来只能清 cookie。
    function doLogout() {
      var go = function () { location.href = `/dsh-easy-account/login` }
      fetch(`/dsh-easy-account/api/logout`, { method: `POST`, credentials: `same-origin` }).then(go, go)
    }

    function LogoutIcon() {
      return jsx(`svg`, {
        width: 16, height: 16, viewBox: `0 0 16 16`, "aria-hidden": `true`,
        children: jsx(`path`, {
          d: `M6.2 2.6H3.6A1.6 1.6 0 0 0 2 4.2v7.6a1.6 1.6 0 0 0 1.6 1.6h2.6` +
            `M10.4 5.2 13.2 8l-2.8 2.8M13.2 8H6.2`,
          fill: `none`, stroke: `currentColor`, strokeWidth: `1.4`,
          strokeLinecap: `round`, strokeLinejoin: `round`,
        }),
      })
    }

    // 槽 props（由 settings-general 的 renderSlot 给出）：wide / settingsOpen /
    // openSettings / settingsShortcut?，外加运行期标配的 renderSlot。
    function Launcher(props) {
      var wide = props.wide !== false
      var me = useSlice(function (s) { return s.me })
      var status = useSlice(function (s) { return s.status })
      var openState = useState(false)
      var open = openState[0]
      var setOpen = openState[1]
      var trigger = useRef(null)
      var t = props.t

      useEffect(function () { loadMe() }, [])

      // 三种画面：拿到身份 / 明确拿不到（没装 rbac、会话已失效）/ 还不知道（首帧）。
      // 「还不知道」不能显示成「未登录」——那是句假话，下一帧就会自己打脸。
      var signedIn = status === `ready` && !!me && !!me.user
      var name = signedIn ? me.user.username : status === `missing` ? t(`signedOut`) : t(`loading`)
      var role = signedIn && me.role && me.role.name ? me.role.name : ``

      // 「通用设置」不再占菜单行：官方设置弹窗改由 easy-settings 的「官方设置」动作
      // 页签唤起（见 apply 里的 easy-settings.tab 注册）。这里把宿主给的 openSettings
      // 存到模块级——Launcher 常驻侧栏，任何页签点击都发生在它渲染之后。
      if (typeof props.openSettings === `function`) hostOpenSettings = props.openSettings
      // 官方设置弹窗关闭沿：把之前跳过去的 easy设置 重新打开（页签选中态本来就记着）。
      var prevOfficialOpen = useRef(false)
      useEffect(function () {
        var now = !!props.settingsOpen
        if (prevOfficialOpen.current && !now && pendingReopen) {
          pendingReopen = false
          if (hubTabProps && hubTabProps.open) hubTabProps.open()
        }
        prevOfficialOpen.current = now
      })

      function close() { setOpen(false) }

      return jsx(P.Menu, {
        open: open,
        side: `top`,
        portal: true,
        autoFocus: true,
        minWidthFromAnchor: true,
        anchor: jsxs(`button`, {
          ref: trigger,
          type: `button`,
          className: `esm-trigger`,
          "data-collapsed": !wide,
          "data-signed-out": !signedIn,
          "aria-label": t(`menu`),
          "aria-haspopup": `menu`,
          "aria-expanded": open,
          onClick: function () { setOpen(function (v) { return !v }) },
          children: [
            jsx(`span`, { className: `esm-avatar`, "aria-hidden": `true`, children: name.charAt(0).toUpperCase() || `?` }, `a`),
            wide ? jsxs(`span`, { className: `esm-who`, children: [
              jsx(`span`, { className: `esm-name`, title: name, children: name }, `n`),
              role ? jsx(`span`, { className: `esm-role`, title: role, children: role }, `r`) : null,
            ] }, `w`) : null,
          ],
        }),
        items: [],
        // 第三方项住这里：官方把它渲染在内置项之后（内置项已清空）；退出行再压在
        // 贡献项之后，菜单顺序即「easy设置 → 退出登录」。
        children: [
          typeof props.renderSlot === `function`
            ? props.renderSlot(MENU_SLOT, { close: close, wide: wide, openSettings: props.openSettings })
            : null,
          signedIn ? jsx(P.MenuItemButton, {
            icon: jsx(LogoutIcon, {}),
            onSelect: function () { close(); doLogout() },
            children: t(`logout`),
          }) : null,
        ],
        onClose: close,
      })
    }

    var zh = {
      menu: `账户菜单`,
      official: `官方设置`,
      logout: `退出登录`,
      loading: `加载中…`,
      signedOut: `未登录`,
    }
    var en = {
      menu: `Account menu`,
      official: `Official Settings`,
      logout: `Sign out`,
      loading: `Loading…`,
      signedOut: `Signed out`,
    }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyShellMenu`, { zh: zh, en: en }) })
      var t = ctx.locale.bind(`easyShellMenu`)
      ctx.effect(function () {
        ctx.slots.inject(LAUNCHER_SLOT, function () {
          return ctx.slots.register({
            name: LAUNCHER_SLOT,
            id: `easy-shell-menu`,
            priority: PRIORITY,
            locale: `easyShellMenu`,
            // 子槽必须在这儿声明（官方同款做法：AccountMenu 就是这样给它的通知项开的
            // settings.launcher.notifications），否则 renderSlot 找不到槽规格。
            children: (function () { var spec = {}; spec[MENU_SLOT] = { kind: `list`, scope: `root` }; return spec })(),
          }, function (slotProps) {
            return jsx(Launcher, Object.assign({ t: t }, slotProps))
          })
        })
      })
      // 「官方设置」动作页签：官方设置弹窗的分区（通用/模型/账户/插件管理）实现在
      // 官方包内、挪不进 easy设置，就在这里放一个入口——点击先收起 easy设置弹窗，
      // 再唤起官方设置弹窗。easy-settings 缺席时 inject 等待声明，无害。
      ctx.effect(function () {
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `easy-official-settings`, order: 90 },
            function (p) {
              hubTabProps = p // 留存 open()：官方弹窗关闭后用
              return p.Tab({
                id: `easy-official-settings`, label: t(`official`),
                onClick: function () {
                  if (!hostOpenSettings) return
                  pendingReopen = true
                  if (p.close) p.close()
                  hostOpenSettings()
                },
              })
            })
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
    })

    // ======== 件：rbac（以下工厂体原样来自 lib/client-src/rbac.js）========
    __feat(`rbac`, function (require) {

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
    })

    // ======== 件：workspace（以下工厂体原样来自 lib/client-src/workspace.js）========
    __feat(`workspace`, function (require) {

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
      remove: guard(async function (id, confirmName) {
        await api(String(id), { method: `DELETE`, body: JSON.stringify({ confirmName: confirmName }) })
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
      var me = data && data.me
      function submitCreate() {
        var name = form[0].name.trim()
        if (!name) return
        actions.create(name, data && data.isAdmin ? form[0].ownerUsername.trim() : ``)
        creating[1](false)
        form[1]({ name: ``, ownerUsername: `` })
      }
      function openMenu(w) {
        menu[1](w); delName[1](``)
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
                jsx(`span`, { className: `ewh-usage`, children: `仅摘掉工作区登记，磁盘目录与会话记录都会保留；如需清理目录请自行在终端或访达删除。` }),
                jsx(P.Input, { placeholder: `输入工作区名以确认：` + w.name, "aria-label": `确认名`, value: delName[0], onChange: function (e) { delName[1](e.target.value) } }, `c`),
                jsx(`div`, { className: `ews-acts`, children: jsx(P.Button, {
                  variant: `primary`, size: `sm`, className: `ews-danger`,
                  disabled: delName[0].trim() !== w.name,
                  onClick: function () { actions.remove(w.id, delName[0].trim()); menu[1](null) },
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
                  onClick: function () { del[1](w) },
                  children: `删除`,
                }, `d`) }),
            ] }),
            jsx(`span`, { className: `ews-sess-meta`, children: `创建于 ` + new Date(w.createdAt).toLocaleDateString() }, `c`),
          ] }, w.id)
        }) }),
        del[0] ? jsx(P.Modal, {
          open: true, onClose: function () { del[1](null) }, title: `删除工作区`,
          description: `仅摘掉 “` + del[0].name + `” 的工作区登记，目录 ` + del[0].path + ` 与会话记录都会保留；如需清理目录请自行在终端或访达删除。`,
          closeLabel: `取消`,
          footer: jsxs(`div`, { className: `ews-acts`, children: [
            jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { del[1](null) }, children: `取消` }, `c`),
            jsx(P.Button, { variant: `primary`, size: `sm`, className: `ews-danger`, onClick: function () { actions.remove(del[0].id, del[0].name); del[1](null) }, children: `删除` }, `d`),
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
    })

    // ======== 件：workspace-files（以下工厂体原样来自 lib/client-src/workspace-files.js）========
    __feat(`workspace-files`, function (require) {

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
    })

    // ======== 件：ws-viewer（以下工厂体原样来自 lib/client-src/ws-viewer.js）========
    __feat(`ws-viewer`, function (require) {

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
    })

    // ======== 件：admin-lock（以下工厂体原样来自 lib/client-src/admin-lock.js）========
    __feat(`admin-lock`, function (require) {

    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var useState = React.useState
    var useEffect = React.useEffect

    var css = [
      `.eal-section{max-width:820px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:14px;display:flex;padding-bottom:8px}`,
      `.eal-head{flex-direction:column;gap:4px;display:flex}`,
      `.eal-heading{font-size:18px;font-weight:600;margin:0}`,
      `.eal-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}`,
      `.eal-grid{flex-direction:column;gap:10px;display:flex}`,
      `.eal-row{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);padding:12px 14px;flex-direction:column;gap:8px;display:flex}`,
      `.eal-rowhead{align-items:center;gap:8px;display:flex}`,
      `.eal-label{font-size:13px;font-weight:600}`,
      `.eal-items{flex-wrap:wrap;gap:6px;display:flex}`,
      `.eal-mono{border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-raised-secondary,transparent);padding:1px 6px;font-size:12px;font-family:var(--dsw-typography-font-mono,monospace)}`,
      `.eal-hits{flex-direction:column;gap:6px;display:flex}`,
      `.eal-hit{color:var(--dsw-alias-label-tertiary);font-size:12px;gap:8px;display:flex}`,
      `.eal-hit b{color:var(--dsw-alias-label-secondary);font-weight:500}`,
      `.eal-empty{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px}`,
      `.eal-errline{color:var(--dsw-alias-state-error-primary);margin:0;font-size:13px}`,
      `.eal-locked{max-width:560px;margin-top:48px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:8px;display:flex;padding:0 24px}`,
      // 非管理员的影子侧栏条目（label 即哨兵）自藏：行是我们自己注册的，规则只命中它。
      // !important 是必需的：官方行样式（CSS 模块 .panelRow 的 display:flex）与本规则
      // 同为单属性选择器权重，胜负取决于注入顺序，不能赌。DOM 清扫（sweep）兜底。
      `[aria-label="easy-admin-lock.locked"]{display:none!important}`,
    ].join(`\n`)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-admin-lock/admin.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.setAttribute(`data-plugin-css`, `easy-admin-lock/admin.css`)
      tag.textContent = css
      document.head.appendChild(tag)
    }

    async function api() {
      var r = await fetch(`/easy-admin-lock/api/state`, { credentials: `same-origin` })
      var d = await r.json().catch(function () { return {} })
      if (!r.ok) throw new Error(d.error || `请求失败（` + r.status + `）`)
      return d
    }

    function Row(props) {
      return jsxs(`div`, { className: `eal-row`, children: [
        jsx(`div`, { className: `eal-rowhead`, children: jsx(`span`, { className: `eal-label`, children: props.label }) }),
        jsx(`div`, { className: `eal-items`, children: props.items.map(function (it) {
          return jsx(`span`, { className: `eal-mono`, children: it }, it)
        }) }),
      ] })
    }

    function Section(props) {
      var t = props.t
      var st = useState(null), data = st[0], setData = st[1]
      var er = useState(``), err = er[0], setErr = er[1]
      useEffect(function () {
        api().then(setData).catch(function (e) { setErr(String(e && e.message || e)) })
      }, [])
      if (err) return jsxs(`div`, { className: `eal-section`, children: [
        jsx(`h1`, { className: `eal-heading`, children: t(`nav`) }),
        // 403 是预期路径：普通用户看得见入口但看不到内容，不渲染成故障
        jsx(`p`, { className: `eal-empty`, children: err.indexOf(`管理员`) >= 0 ? t(`adminOnly`) : err }),
      ] })
      if (!data) return jsxs(`div`, { className: `eal-section`, children: [
        jsx(`h1`, { className: `eal-heading`, children: t(`nav`) }),
        jsx(`p`, { className: `eal-empty`, children: t(`loading`) }),
      ] })
      var modeTag = data.mode === `enforce` ? t(`modeEnforce`) : data.mode === `observe` ? t(`modeObserve`) : t(`modeOff`)
      return jsxs(`div`, { className: `eal-section`, children: [
        jsxs(`header`, { className: `eal-head`, children: [
          jsx(`h1`, { className: `eal-heading`, children: t(`nav`) }, `h`),
          jsx(`p`, { className: `eal-intro`, children: t(`sectionIntro`) }, `i`),
        ] }),
        jsxs(`div`, { className: `eal-rowhead`, children: [
          jsx(`span`, { className: `eal-label`, children: t(`mode`) }),
          jsx(P.Tag, { tone: data.mode === `enforce` ? `info` : `neutral`, children: modeTag }),
        ] }),
        jsx(`div`, { className: `eal-grid`, children: jsxs(`div`, { className: `eal-row`, children: [
          jsx(`div`, { className: `eal-rowhead`, children: [
            jsx(`span`, { className: `eal-label`, children: t(`presets`) }),
            jsx(P.Tag, { tone: `neutral`, children: t(`presetsHint`) }),
          ] }),
          jsx(`div`, { className: `eal-items`, children: data.presets.map(function (p) {
            return jsx(`span`, { className: `eal-mono`, children: p }, p)
          }) }),
        ] }) }),
        jsx(Row, { label: t(`userNs`), items: data.userNs }),
        jsx(Row, { label: t(`adminOnly`), items: data.adminOnly }),
        jsx(Row, { label: t(`adminEps`), items: data.adminEndpoints || [] }),
        jsx(Row, { label: t(`commands`), items: data.commands }),
        jsxs(`div`, { className: `eal-row`, children: [
          jsx(`div`, { className: `eal-rowhead`, children: jsx(`span`, { className: `eal-label`, children: t(`hits`) }) }),
          data.hits.length === 0 ? jsx(`p`, { className: `eal-empty`, children: t(`hitsEmpty`) }) : null,
          jsx(`div`, { className: `eal-hits`, children: data.hits.map(function (h, i) {
            return jsxs(`div`, { className: `eal-hit`, children: [
              jsx(`b`, { children: new Date(h.at).toLocaleString() }, `t`),
              jsx(`b`, { children: h.who }, `w`),
              jsx(`span`, { className: `eal-mono`, children: h.endpoint }, `e`),
              jsx(`span`, { children: h.reason + (h.mode === `observe` ? `（仅记录）` : ``) }, `r`),
            ] }, i)
          }) }),
        ] }),
      ] })
    }

    // 插件管理入口收口（非管理员）：用官方注册表的同 id 影子覆盖（priority 更低者渲染），
    // 把「插件管理」三个入口的内容全部换成只读提示——
    //   main(key)            主面板（侧栏点开的路径）
    //   settings.section(id) 设置页分区内容（列表分派按 id 取影子胜者）
    //   sidebar.panellist    侧栏图标行（侧栏条目枚举走影子裁决，我们的空组件胜出即官方行消失；
    //                        空行本身由上面 [aria-label] 哨兵规则自藏）
    // 设置导航那一行本身删不掉（官方用未裁决的原始 entries() 枚举建行），保留但点进来只有提示页。
    // 服务端写面仍由 RPC 闸执法（pluginManager/* 全在 adminEndpoints），这里只是收 UI 入口。
    var PLUGINS_ID = `plugins`
    var LOCK_SENTINEL = `easy-admin-lock.locked`
    function Locked(props) {
      var t = props.t
      return jsxs(`div`, { className: `eal-locked`, children: [
        jsx(`h1`, { className: `eal-heading`, children: t(`pluginsLockedTitle`) }, `h`),
        jsx(`p`, { className: `eal-intro`, children: t(`pluginsLockedBody`) }, `b`),
      ] })
    }

    var zh = {
      nav: `权限加固`,
      description: `机器级配置只归管理员：设置写面、插件装卸、权限档`,
      sectionIntro: `dsh 的数据面原本对任何登录账户开放机器级写操作（含把默认权限改成「完全权限」）。本插件把这些写面收归管理员，并让普通用户在权限下拉里只看得到开放档位。策略由部署环境变量决定，本页如实显示当前生效内容。`,
      loading: `加载中…`,
      adminOnly: `此页仅管理员可见。`,
      mode: `执法模式`,
      modeEnforce: `生效中`,
      modeObserve: `仅记录（不拦）`,
      modeOff: `未启用`,
      presets: `普通用户可用权限档`,
      presetsHint: `其余档位（如 danger-full-access）对普通用户隐藏且切不过去`,
      userNs: `普通用户可写的设置项`,
      adminOnly: `仅管理员的端点前缀`,
      adminEps: `仅管理员的单个端点`,
      commands: `收管的斜杠命令`,
      hits: `最近拦截`,
      hitsEmpty: `还没有拦截记录。`,
      pluginsLockedNav: `插件管理（仅管理员）`,
      pluginsLockedTitle: `插件管理仅管理员可用`,
      pluginsLockedBody: `启用、禁用、装卸插件会改动这台机器上所有人的运行环境，已收归管理员操作。如需要变更，请联系管理员。`,
    }
    var en = {
      nav: `Hardened Permissions`,
      description: `Machine-level writes stay with admins: settings, plugin installs, permission presets`,
      sectionIntro: `By default dsh exposes machine-level writes to every signed-in account (including switching the default permission to full access). This plugin keeps those writes for admins and hides non-open permission presets from everyone else. The policy comes from deployment environment variables; this page shows what is actually in force.`,
      loading: `Loading…`,
      adminOnly: `Admins only.`,
      mode: `Mode`,
      modeEnforce: `Enforced`,
      modeObserve: `Log only`,
      modeOff: `Disabled`,
      presets: `Permission presets open to users`,
      presetsHint: `Other presets (e.g. danger-full-access) are hidden and cannot be selected`,
      userNs: `Settings users may write`,
      adminOnly: `Admin-only endpoint prefixes`,
      adminEps: `Admin-only endpoints`,
      commands: `Gated slash commands`,
      hits: `Recent blocks`,
      hitsEmpty: `Nothing blocked yet.`,
      pluginsLockedNav: `Plugins (admins only)`,
      pluginsLockedTitle: `Plugin management is for admins`,
      pluginsLockedBody: `Enabling, disabling, installing and removing plugins changes the runtime environment for every account on this machine, so these actions are reserved for admins. Contact an admin if something needs to change.`,
    }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyAdminLock`, { zh: zh, en: en }) })
      var t = ctx.locale.bind(`easyAdminLock`)
      // easy-settings 设置中心接入：页签 + 整页（执法在服务端写面黑名单，这里只是界面）。
      ctx.effect(function () {
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `easy-admin-lock`, order: 30 },
            function (p) { return p.Tab({ id: `easy-admin-lock`, label: t(`nav`) }) })
        })
        ctx.slots.inject(`easy-settings.page`, function () {
          return ctx.slots.register({ name: `easy-settings.page`, key: `easy-admin-lock` },
            function () { return Section({ t: t }) })
        })
      })
      // 插件管理入口收口：先问 dsh-easy-account 当前账户身份（唯一数据源 /dsh-easy-account/api/me），
      // 确认是普通用户才挂影子条目；dsh-easy-account 缺席/未登录/查询失败 → 不动 UI
      // （服务端执法不依赖这里）。影子 priority=-10，低于官方默认 0，同 cell 我们胜出。
      ctx.effect(function () {
        var alive = true
        var off = []
        function lockin(name, opts, Comp) {
          off.push(ctx.slots.inject(name, function () { return ctx.slots.register(opts, Comp) }))
        }
        // DOM 清扫兜底（注册表能改内容，改不掉官方容器行；见 README）：
        //  1) 侧栏：按哨兵 aria-label 找到我们自己影子的行，连外层行容器一起隐藏；
        //  2) 设置导航：官方用未裁决的原始 entries() 枚举建行，影子会在导航多出一行，
        //     按「文本恰好等于我们注册的 label」只隐藏我们那一行，官方行保留
        //     （点官方行进内容分派，胜者仍是我们的提示页）。
        // 只碰自家注册的产物；轻量轮询（设置弹层打开时才有节点可扫）。
        function sweep() {
          try {
            var rows = document.querySelectorAll(`[aria-label="${LOCK_SENTINEL}"]`)
            for (var i = 0; i < rows.length; i++) {
              var el = rows[i]
              var target = (el.closest && el.closest(`[class*="panelEntry"]`)) || el
              if (target.style.display !== `none`) target.style.display = `none`
            }
            var navLabel = t(`pluginsLockedNav`)
            var btns = document.querySelectorAll(`[data-shortcut-modal="settings"] nav button`)
            for (var j = 0; j < btns.length; j++) {
              var b = btns[j]
              if (b.textContent.trim() === navLabel && b.style.display !== `none`) b.style.display = `none`
            }
          } catch (e) {}
        }
        fetch(`/dsh-easy-account/api/me`, { credentials: `same-origin` })
          .then(function (r) { return r && r.ok ? r.json() : null })
          .then(function (me) {
            if (!alive || !me || me.isAdmin !== false) return
            lockin(`sidebar.panellist`, { name: `sidebar.panellist`, id: PLUGINS_ID, order: 0, priority: -10, label: LOCK_SENTINEL }, function () { return null })
            lockin(`main`, { name: `main`, key: PLUGINS_ID, priority: -10, locale: `easyAdminLock` }, Locked)
            lockin(`settings.section`, { name: `settings.section`, id: PLUGINS_ID, order: 15, priority: -10, label: function () { return t(`pluginsLockedNav`) }, locale: `easyAdminLock` }, Locked)
            sweep()
            var timer = setInterval(sweep, 400)
            off.push(function () { clearInterval(timer) })
          })
          .catch(function () {})
        return function () {
          alive = false
          off.forEach(function (f) { try { f() } catch (e) {} })
        }
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
    })

    // ======== 件：always-allow（以下工厂体原样来自 lib/client-src/always-allow.js）========
    __feat(`always-allow`, function (require) {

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

    // ---------- 规则数据 store（选择器必须返回稳定引用，同 dsh-easy-account 口径）----------
    var EMPTY_LIST = []
    var state = { data: null, err: ``, loading: false }
    var listeners = new Set()
    function set(patch) {
      state = Object.assign({}, state, typeof patch === `function` ? patch(state) : patch)
      listeners.forEach(function (l) { l() })
    }
    function subscribe(l) { listeners.add(l); return function () { listeners.delete(l) } }
    function useStore(sel) { return useSyncExternalStore(subscribe, function () { return sel(state) }) }

    async function api(path, opts) {
      var r = await fetch(`/easy-always-allow/api/` + path, Object.assign({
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
    var actions = {
      reload: function () {
        set({ err: ``, loading: true })
        return api(`list`).then(function (d) { set({ data: d }) })
          .catch(function (e) { set({ err: String(e && e.message || e) }) })
          .finally(function () { set({ loading: false }) })
      },
      // 面板上的「总是允许」：存规则失败要冒泡给面板显示（不静默吞）。
      // scope:'workspace' 只是意愿——会话归属认不出时宿主会降为账户档（响应 row.scope 为准）。
      addRule: function (tool, sessionId, scope) {
        return api(`add`, {
          method: `POST`,
          body: JSON.stringify({ tool: tool, sessionId: sessionId || null, scope: scope || null }),
        }).then(function (r) { actions.reload(); return r })
      },
    }

    // ---------- 样式：官方设计令牌；卡片版式对齐官方审批卡 ----------
    var css = [
      `.eaa-panel{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-raised-primary,transparent);flex-direction:column;gap:10px;padding:12px 14px;display:flex;margin-block-end:8px}`,
      `.eaa-strip{color:var(--dsw-alias-label-tertiary);align-items:center;gap:6px;font-size:12px;display:flex}`,
      `.eaa-headline{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary)}`,
      `.eaa-reason{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px;margin:0}`,
      `.eaa-acts{align-items:center;gap:8px;display:flex}`,
      `.eaa-err{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px}`,
      `.eaa-section{max-width:760px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex;padding-bottom:8px}`,
      `.eaa-head{flex-direction:column;gap:2px;display:flex}`,
      `.eaa-heading{margin:0;font-size:18px;font-weight:600}`,
      `.eaa-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}`,
      `.eaa-cards{flex-direction:column;gap:10px;margin:0;padding:0;list-style:none;display:flex}`,
      `.eaa-card{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);padding:12px 14px;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;display:flex}`,
      `.eaa-cardmain{min-width:0;align-items:baseline;gap:8px;flex-wrap:wrap;display:flex}`,
      `.eaa-tool{font-size:14px;font-weight:500;font-family:var(--dsw-typography-font-mono,monospace)}`,
      `.eaa-meta{color:var(--dsw-alias-label-tertiary);font-size:12px}`,
      `.eaa-actsrow{align-items:center;gap:8px;flex-shrink:0;display:flex}`,
      `.eaa-empty{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px}`,
      `.eaa-errline{color:var(--dsw-alias-state-error-primary);margin:0;font-size:13px}`,
      `.eaa-danger{color:var(--dsw-alias-state-error-primary)}`,
    ].join(``)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-always-allow/admin.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.dataset.plugin = `easy-always-allow`
      tag.dataset.pluginCss = `easy-always-allow/admin.css`
      tag.textContent = css
      document.head.appendChild(tag)
    }

    // ---------- 审批面板：composer chain 选举获胜后以 matched=官方 PendingApproval 渲染 ----------
    function ApprovalPanel(props) {
      var pending = props.matched
      var t = props.t
      var resolveReason = props.resolveReason
      var busy = useState(false)
      var done = useState(null)          // 'once' | 'always' | 'reject'
      var ruleErr = useState(``)
      if (!pending || !pending.answerable) return null
      function send(fn) {
        if (busy[0]) return
        busy[1](true)
        Promise.resolve().then(fn).catch(function (e) {
          busy[1](false)
          done[1](null)
          ruleErr[1](String(e && e.message || e))
        })
      }
      function onAllowOnce() {
        if (done[0]) return
        done[1](`once`)
        send(function () { pending.answer(`allowed-once`) })
      }
      function onReject() {
        if (done[0]) return
        done[1](`reject`)
        send(function () { pending.answer(`rejected`) })
      }
      function onAlways(scope) {
        if (done[0]) return
        // 先落规则再放行：存不上就把错误显示出来、不假装成功
        done[1](`always`)
        send(function () {
          return actions.addRule(pending.toolName, pending.sessionId, scope)
            .then(function () { pending.answer(`allowed-once`) })
        })
      }
      function onKeydown(event) {
        if (event.defaultPrevented || event.repeat || busy[0]) return
        var el = event.target
        if (el && el.closest && el.closest(`input, textarea, select, [contenteditable="true"], button, a[href]`) !== null) return
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
        if (event.key === `Enter`) { event.preventDefault(); event.stopPropagation(); onAllowOnce() }
        else if (event.key === `Escape`) { event.preventDefault(); event.stopPropagation(); onReject() }
      }
      var raw = pending.displayReason === undefined ? pending.reason : pending.displayReason
      var reason = typeof raw === `string` ? raw : (resolveReason ? resolveReason(raw) : undefined)
      var answered = done[0] !== null
      return jsxs(`div`, { className: `eaa-panel`, onKeyDown: onKeydown, children: [
        jsxs(`div`, { className: `eaa-strip`, children: [
          jsx(P.StateDot, { state: answered ? `ongoing` : `warning` }),
          jsx(`span`, { children: t(`waiting`) }),
        ] }),
        jsx(`div`, { className: `eaa-headline`, children: t(`escalation`, { toolName: pending.toolName }) }),
        reason ? jsx(`p`, { className: `eaa-reason`, children: reason }) : null,
        ruleErr[0] ? jsx(`p`, { className: `eaa-err`, children: ruleErr[0] }) : null,
        jsxs(`div`, { className: `eaa-acts`, children: [
          jsx(P.Button, { variant: `outline`, size: `sm`, disabled: answered || busy[0], onClick: onReject, children: t(`reject`) }),
          jsx(P.Button, { variant: `outline`, size: `sm`, disabled: answered || busy[0], onClick: onAllowOnce, children: t(`allowOnce`) }),
          jsx(P.Button, { variant: `outline`, size: `sm`, disabled: answered || busy[0], onClick: function () { onAlways(`user`) }, children: t(`allowEverywhere`) }),
          jsx(P.Button, { variant: `primary`, size: `sm`, disabled: answered || busy[0], onClick: function () { onAlways(`workspace`) }, children: t(`allowAlwaysHere`) }),
        ] }),
      ] })
    }

    // ---------- 设置分区：我的总是允许规则 ----------
    function Section(props) {
      var t = props.t
      var data = useStore(function (s) { return s.data })
      var err = useStore(function (s) { return s.err })
      var rules = useStore(function (s) { return (s.data && s.data.rules) || EMPTY_LIST })
      useEffect(function () { if (!state.data) actions.reload() }, [])
      return jsxs(`div`, { className: `eaa-section`, children: [
        jsxs(`header`, { className: `eaa-head`, children: [
          jsx(`h1`, { className: `eaa-heading`, children: t(`nav`) }, `t`),
          jsx(`p`, { className: `eaa-intro`, children: t(`sectionIntro`) }, `i`),
        ] }),
        rules.length === 0 ? jsx(`p`, { className: `eaa-empty`, children: t(`empty`) }) : null,
        jsx(`ul`, { className: `eaa-cards`, children: rules.map(function (r) {
          var wsLabel = r.scope === `workspace`
            ? (r.wsName || String(r.wsPath || ``).split(`/`).filter(Boolean).pop() || r.wsPath)
            : null
          return jsxs(`li`, { className: `eaa-card`, children: [
            jsxs(`div`, { className: `eaa-cardmain`, children: [
              jsx(`span`, { className: `eaa-tool`, children: r.tool }),
              jsx(P.Tag, { tone: wsLabel ? `info` : `neutral`, children: wsLabel ? t(`scopeWorkspace`, { name: wsLabel }) : t(`scopeUser`) }),
              data && data.isAdmin ? jsxs(`span`, { className: `eaa-meta`, children: [`对 `, r.ns, ` 生效`] }) : null,
              jsx(`span`, { className: `eaa-meta`, children: `创建于 ` + new Date(r.createdAt).toLocaleDateString() }),
            ] }),
            jsx(`div`, { className: `eaa-actsrow`, children: jsx(P.Button, {
              variant: `ghost`, size: `sm`, className: `eaa-danger`,
              onClick: function () {
                api(String(r.id), { method: `DELETE` }).then(actions.reload).catch(function (e) {
                  set({ err: String(e && e.message || e) })
                })
              },
              children: t(`remove`),
            }, `d`) }),
          ] }, r.id)
        }) }),
        err ? jsx(`p`, { className: `eaa-errline`, children: err }) : null,
      ] })
    }

    var zh = {
      nav: `工具授权`,
      description: `「总是允许」的工具规则管理`,
      sectionIntro: `审批时点「在此工作区总是允许」，该账户在此工作区内同工具不再询问；「总是全局允许」则账户全域生效。删除规则即恢复询问。`,
      empty: `还没有总是允许的工具。`,
      remove: `删除`,
      waiting: `等待审批`,
      escalation: `工具 {toolName} 请求执行`,
      reject: `拒绝`,
      allowOnce: `允许一次`,
      allowAlwaysHere: `在此工作区总是允许`,
      allowEverywhere: `总是全局允许`,
      scopeWorkspace: `工作区 {name}`,
      scopeUser: `全账户`,
    }
    var en = {
      nav: `Tool Approvals`,
      description: `Manage "always allow" tool rules`,
      sectionIntro: `"Always allow in this workspace" silences future prompts for this tool in that workspace; "Always allow globally" applies account-wide. Delete a rule to ask again.`,
      empty: `No always-allow tools yet.`,
      remove: `Remove`,
      waiting: `Waiting for approval`,
      escalation: `Tool {toolName} requests execution`,
      reject: `Reject`,
      allowOnce: `Allow once`,
      allowAlwaysHere: `Always allow in this workspace`,
      allowEverywhere: `Always allow globally`,
      scopeWorkspace: `Workspace {name}`,
      scopeUser: `Everywhere`,
    }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyAlwaysAllow`, { zh: zh, en: en }) })
      var t = ctx.locale.bind(`easyAlwaysAllow`)

      // composer 链选举：官方审批面板 priority=1，我们 0 排它前面；
      // select 认领官方 PendingApproval 本体（kind==='approval'），应答直接打在它身上。
      ctx.effect(function () {
        ctx.slots.inject(`conversation.composer`, function () {
          return ctx.slots.register({
            name: `conversation.composer`,
            priority: 0,
            select: function (owner) {
              var pi = owner && owner.pendingInteraction
              return pi && pi.kind === `approval` ? pi : null
            },
            locale: `easyAlwaysAllow`,
            inject: function () {
              return { resolveReason: function (reason) {
                try { return ctx.locale.resolveText(reason) } catch { return typeof reason === `string` ? reason : undefined }
              } }
            },
          }, ApprovalPanel)
        })
      })

      // easy-settings 设置中心接入：页签 + 整页（执法在服务端，这里只是界面）。
      ctx.effect(function () {
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `easy-always-allow`, order: 40 },
            function (p) { return p.Tab({ id: `easy-always-allow`, label: t(`nav`) }) })
        })
        ctx.slots.inject(`easy-settings.page`, function () {
          return ctx.slots.register({ name: `easy-settings.page`, key: `easy-always-allow` },
            function () { return Section({ t: t }) })
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
    })

    // ======== 件：remote-machines（以下工厂体原样来自 lib/client-src/remote-machines.js）========
    __feat(`remote-machines`, function (require) {

    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })
    var React = require(`react`)
    var jsx = require(`react/jsx-runtime`).jsx
    var jsxs = require(`react/jsx-runtime`).jsxs
    var P = require(`@deepseek-ai/dsh-client-ui-primitives`)
    var useState = React.useState
    var useEffect = React.useEffect

    var css = [
      `.erm-section{max-width:900px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:14px;display:flex;padding-bottom:8px}`,
      `.erm-head{flex-direction:column;gap:4px;display:flex}`,
      `.erm-heading{font-size:18px;font-weight:600;margin:0}`,
      `.erm-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}`,
      `.erm-block{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);padding:12px 14px;flex-direction:column;gap:10px;display:flex}`,
      `.erm-blockhead{align-items:center;gap:8px;display:flex}`,
      `.erm-label{font-size:13px;font-weight:600}`,
      `.erm-hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}`,
      `.erm-mono{border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-raised-secondary,transparent);padding:1px 6px;font-size:12px;font-family:var(--dsw-typography-font-mono,monospace)}`,
      `.erm-rows{flex-direction:column;gap:6px;display:flex}`,
      `.erm-row{align-items:center;gap:8px;font-size:13px;display:flex}`,
      `.erm-row .erm-grow{flex:1;min-width:0;overflow-wrap:anywhere}`,
      `.erm-form{border-top:.5px solid var(--dsw-alias-border-l2);flex-direction:column;gap:8px;padding-top:10px;display:flex}`,
      `.erm-formgrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;display:grid}`,
      `.erm-acts{align-items:center;gap:6px;display:flex}`,
      `.erm-empty{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px}`,
      `.erm-errline{color:var(--dsw-alias-state-error-primary);margin:0;font-size:13px}`,
      `.erm-hit{color:var(--dsw-alias-label-tertiary);font-size:12px;gap:8px;display:flex}`,
      `.erm-hit b{color:var(--dsw-alias-label-secondary);font-weight:500}`,
    ].join(`\n`)
    if (typeof document !== `undefined` && document.querySelector(`style[data-plugin-css="easy-remote-machines/admin.css"]`) === null) {
      var tag = document.createElement(`style`)
      tag.setAttribute(`data-plugin-css`, `easy-remote-machines/admin.css`)
      tag.textContent = css
      document.head.appendChild(tag)
    }

    async function apiGet(path) {
      var r = await fetch(path, { credentials: `same-origin` })
      var d = await r.json().catch(function () { return {} })
      if (!r.ok) throw new Error(d.error || `请求失败（` + r.status + `）`)
      return d
    }
    async function apiPost(path, body) {
      var r = await fetch(path, {
        method: `POST`, credentials: `same-origin`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      })
      var d = await r.json().catch(function () { return {} })
      if (!r.ok) throw new Error(d.error || `请求失败（` + r.status + `）`)
      return d
    }

    var EMPTY_LIST = []

    function Section(props) {
      var t = props.t
      var st = useState(null), data = st[0], setData = st[1]
      var er = useState(``), err = er[0], setErr = er[1]
      var mform = useState(null), mf = mform[0], setMf = mform[1]
      var bform = useState(null), bf = bform[0], setBf = bform[1]
      var del = useState(null) // {kind:'machine', id, alias}
      var busy = useState(false)
      var patchM = function (p) { setMf(Object.assign({}, mf, p)) }
      var patchB = function (p) { setBf(Object.assign({}, bf, p)) }
      var reload = function () { return apiGet(`/easy-remote-machines/api/state`).then(setData) }
      useEffect(function () { reload().catch(function (e) { setErr(String(e && e.message || e)) }) }, [])
      var run = function (fn) {
        busy[1](true)
        fn().then(reload).catch(function (e) { setErr(String(e && e.message || e)) })
          .finally(function () { busy[1](false); setErr(``) })
      }

      if (err && !data) return jsxs(`div`, { className: `erm-section`, children: [
        jsx(`h1`, { className: `erm-heading`, children: t(`nav`) }),
        jsx(`p`, { className: `erm-errline`, children: err }),
      ] })
      if (!data) return jsxs(`div`, { className: `erm-section`, children: [
        jsx(`h1`, { className: `erm-heading`, children: t(`nav`) }),
        jsx(`p`, { className: `erm-empty`, children: t(`loading`) }),
      ] })

      var head = jsxs(`header`, { className: `erm-head`, children: [
        jsx(`h1`, { className: `erm-heading`, children: t(`nav`) }, `h`),
        jsx(`p`, { className: `erm-intro`, children: t(`sectionIntro`) }, `i`),
      ] })

      // ---- 普通用户：只读展示自己可用的机器 ----
      if (!data.isAdmin) {
        var mine = data.bindings || EMPTY_LIST
        return jsxs(`div`, { className: `erm-section`, children: [
          head,
          jsxs(`div`, { className: `erm-block`, children: [
            jsx(`div`, { className: `erm-blockhead`, children: jsx(`span`, { className: `erm-label`, children: t(`myMachines`) }) }),
            jsx(`p`, { className: `erm-hint`, children: t(`myMachinesHint`) }),
            mine.length === 0 ? jsx(`p`, { className: `erm-empty`, children: t(`myNone`) }) : jsx(`div`, { className: `erm-rows`, children: mine.map(function (b) {
              return jsxs(`div`, { className: `erm-row`, children: [
                jsx(`span`, { className: `erm-grow`, children: b.displayName || b.alias }),
                jsx(`span`, { className: `erm-mono`, children: b.rootPath }),
                b.enabled ? null : jsx(P.Tag, { tone: `neutral`, children: t(`disabledTag`) }, b.alias),
              ] }, b.handle)
            }) }),
          ] }),
        ] })
      }

      // ---- 管理员视图 ----
      var machines = data.machines || EMPTY_LIST
      var bindings = data.bindings || EMPTY_LIST
      var users = data.users || EMPTY_LIST
      return jsxs(`div`, { className: `erm-section`, children: [
        head,
        err ? jsx(`p`, { className: `erm-errline`, children: err }) : null,

        jsxs(`div`, { className: `erm-block`, children: [
          jsxs(`div`, { className: `erm-blockhead`, children: [
            jsx(`span`, { className: `erm-label`, children: t(`enabledSwitch`) }),
            jsx(P.Tag, { tone: data.mode === `enforce` ? `info` : `neutral`, children: data.mode === `enforce` ? t(`modeEnforce`) : data.mode === `observe` ? t(`modeObserve`) : t(`modeOff`) }),
          ] }),
          jsx(`p`, { className: `erm-hint`, children: t(`enabledHint`) }),
          jsx(P.Switch, {
            label: data.enabled ? t(`on`) : t(`off`), checked: !!data.enabled, disabled: busy[0],
            // 官方 Switch 的 onChange 参数是新值布尔（role=switch 按钮，onClick 调
            // onChange(!checked)），不是事件对象——按事件取值会在点击时抛。
            onChange: function (next) { run(function () { return apiPost(`/easy-remote-machines/api/settings/save`, { enabled: !!next }) }) },
          }),
        ] }),

        jsxs(`div`, { className: `erm-block`, children: [
          jsxs(`div`, { className: `erm-blockhead`, children: [
            jsx(`span`, { className: `erm-label`, children: t(`machines`) }),
            jsx(`span`, { className: `erm-mono`, children: data.sshConfigFile || `` }),
          ] }),
          jsx(`p`, { className: `erm-hint`, children: t(`machinesHint`) }),
          machines.length === 0 ? jsx(`p`, { className: `erm-empty`, children: t(`machinesEmpty`) }) : jsx(`div`, { className: `erm-rows`, children: machines.map(function (m) {
            return jsxs(`div`, { className: `erm-row`, children: [
              jsx(`span`, { className: `erm-mono`, children: m.alias }),
              jsx(`span`, { className: `erm-grow`, children: m.display_name || m.alias }),
              jsx(`span`, { className: `erm-mono`, children: (m.ssh_user ? m.ssh_user + `@` : ``) + m.host_name + (m.port && m.port !== 22 ? `:` + m.port : ``) }),
              m.enabled ? null : jsx(P.Tag, { tone: `neutral`, children: t(`disabledTag`) }),
              jsx(P.Button, { variant: `ghost`, size: `sm`, disabled: busy[0], onClick: function () { setMf({ id: m.id, alias: m.alias, displayName: m.display_name, hostName: m.host_name, sshUser: m.ssh_user, port: String(m.port), identityFile: m.identity_file, note: m.note, enabled: !!m.enabled }) }, children: t(`edit`) }),
              jsx(P.Button, { variant: `ghost`, size: `sm`, disabled: busy[0], onClick: function () { del[1]({ kind: `machine`, id: m.id, alias: m.alias }) }, children: t(`remove`) }),
            ] }, m.id)
          }) }),
          mf ? jsxs(`div`, { className: `erm-form`, children: [
            jsx(`div`, { className: `erm-formgrid`, children: jsxs(React.Fragment, { children: [
              jsx(P.Input, { className: `erm-input`, placeholder: `别名（Host）`, "aria-label": `别名`, value: mf.alias || ``, onChange: function (e) { patchM({ alias: e.target.value }) } }, `a`),
              jsx(P.Input, { className: `erm-input`, placeholder: `显示名（可空）`, "aria-label": `显示名`, value: mf.displayName || ``, onChange: function (e) { patchM({ displayName: e.target.value }) } }, `d`),
              jsx(P.Input, { className: `erm-input`, placeholder: `主机地址（HostName）`, "aria-label": `主机地址`, value: mf.hostName || ``, onChange: function (e) { patchM({ hostName: e.target.value }) } }, `h`),
              jsx(P.Input, { className: `erm-input`, placeholder: `远端账号（可空，默认 ssh 配置）`, "aria-label": `远端账号`, value: mf.sshUser || ``, onChange: function (e) { patchM({ sshUser: e.target.value }) } }, `u`),
              jsx(P.Input, { className: `erm-input`, placeholder: `端口`, "aria-label": `端口`, value: mf.port || `22`, onChange: function (e) { patchM({ port: e.target.value }) } }, `p`),
              jsx(P.Input, { className: `erm-input`, placeholder: `私钥路径（可空）`, "aria-label": `私钥路径`, value: mf.identityFile || ``, onChange: function (e) { patchM({ identityFile: e.target.value }) } }, `k`),
            ] }) }),
            jsx(P.Input, { className: `erm-input`, placeholder: `备注（可空）`, "aria-label": `备注`, value: mf.note || ``, onChange: function (e) { patchM({ note: e.target.value }) } }),
            jsxs(`div`, { className: `erm-acts`, children: [
              jsx(P.Checkbox, { label: t(`enabledCol`), checked: !!mf.enabled, onChange: function (next) { patchM({ enabled: !!next }) } }),
              jsx(P.Button, { variant: `primary`, size: `sm`, disabled: busy[0] || !mf.alias || !mf.hostName, onClick: function () {
                run(function () { return apiPost(`/easy-remote-machines/api/machines/save`, { id: mf.id, alias: mf.alias, displayName: mf.displayName, hostName: mf.hostName, sshUser: mf.sshUser, port: Number(mf.port || 22), identityFile: mf.identityFile, note: mf.note, enabled: !!mf.enabled }) })
                setMf(null)
              }, children: t(`save`) }),
              jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { setMf(null) }, children: t(`cancel`) }),
            ] }),
          ] }) : null,
          !mf ? jsx(`div`, { className: `erm-acts`, children: jsx(P.Button, { variant: `outline`, size: `sm`, disabled: busy[0], onClick: function () { setMf({ alias: ``, displayName: ``, hostName: ``, sshUser: ``, port: `22`, identityFile: ``, note: ``, enabled: true }) }, children: t(`addMachine`) }) }) : null,
        ] }),

        jsxs(`div`, { className: `erm-block`, children: [
          jsx(`div`, { className: `erm-blockhead`, children: jsx(`span`, { className: `erm-label`, children: t(`bindings`) }) }),
          jsx(`p`, { className: `erm-hint`, children: t(`bindingsHint`) }),
          bindings.length === 0 ? jsx(`p`, { className: `erm-empty`, children: t(`bindingsEmpty`) }) : jsx(`div`, { className: `erm-rows`, children: bindings.map(function (b) {
            return jsxs(`div`, { className: `erm-row`, children: [
              jsx(`span`, { className: `erm-mono`, children: b.username }),
              jsx(`span`, { className: `erm-grow`, children: b.displayName || b.alias }),
              jsx(`span`, { className: `erm-mono`, children: b.rootPath }),
              jsx(P.Button, { variant: `ghost`, size: `sm`, disabled: busy[0], onClick: function () { del[1]({ kind: `binding`, id: b.id, alias: b.alias, username: b.username }) }, children: t(`remove`) }),
            ] }, b.id)
          }) }),
          bf ? jsxs(`div`, { className: `erm-form`, children: [
            users.length > 0 ? jsx(P.SegmentedControl, {
              id: `erm-bind-user`, label: t(`userCol`),
              value: bf.userId == null ? `` : String(bf.userId),
              options: users.map(function (u) { return { value: String(u.id), label: u.username } }),
              onChange: function (v) { patchB({ userId: Number(v) }) },
            }) : jsx(`p`, { className: `erm-empty`, children: t(`noUsers`) }),
            machines.length > 0 ? jsx(P.SegmentedControl, {
              id: `erm-bind-machine`, label: t(`machineCol`),
              value: bf.machineId == null ? `` : String(bf.machineId),
              options: machines.map(function (m) { return { value: String(m.id), label: m.display_name || m.alias } }),
              onChange: function (v) { patchB({ machineId: Number(v) }) },
            }) : null,
            jsx(P.Input, { className: `erm-input`, placeholder: t(`rootPlaceholder`), "aria-label": t(`rootCol`), value: bf.rootPath || ``, onChange: function (e) { patchB({ rootPath: e.target.value }) } }),
            jsxs(`div`, { className: `erm-acts`, children: [
              jsx(P.Button, { variant: `primary`, size: `sm`, disabled: busy[0] || !bf.userId || !bf.machineId || !bf.rootPath, onClick: function () {
                run(function () { return apiPost(`/easy-remote-machines/api/bindings/save`, { userId: bf.userId, machineId: bf.machineId, rootPath: bf.rootPath }) })
                setBf(null)
              }, children: t(`save`) }),
              jsx(P.Button, { variant: `ghost`, size: `sm`, onClick: function () { setBf(null) }, children: t(`cancel`) }),
            ] }),
          ] }) : null,
          !bf ? jsx(`div`, { className: `erm-acts`, children: jsx(P.Button, { variant: `outline`, size: `sm`, disabled: busy[0] || machines.length === 0, onClick: function () { setBf({ userId: users[0] && users[0].id, machineId: machines[0] && machines[0].id, rootPath: `` }) }, children: t(`addBinding`) }) }) : null,
        ] }),

        jsxs(`div`, { className: `erm-block`, children: [
          jsx(`div`, { className: `erm-blockhead`, children: jsx(`span`, { className: `erm-label`, children: t(`hits`) }) }),
          (data.hits || EMPTY_LIST).length === 0 ? jsx(`p`, { className: `erm-empty`, children: t(`hitsEmpty`) }) : jsx(`div`, { className: `erm-rows`, children: data.hits.map(function (h, i) {
            return jsxs(`div`, { className: `erm-hit`, children: [
              jsx(`b`, { children: new Date(h.at).toLocaleString() }, `t`),
              jsx(`b`, { children: h.who }, `w`),
              jsx(`span`, { className: `erm-mono`, children: h.endpoint }, `e`),
              jsx(`span`, { children: h.reason + (h.mode === `observe` ? `（仅记录）` : ``) }, `r`),
            ] }, i)
          }) }),
        ] }),

        del[0] ? jsx(P.Modal, {
          open: true, onClose: function () { del[1](null) },
          title: del[0].kind === `machine` ? t(`delMachineTitle`) : t(`delBindingTitle`),
          description: del[0].kind === `machine`
            ? t(`delMachineDesc`).replace(`{alias}`, del[0].alias)
            : t(`delBindingDesc`).replace(`{user}`, del[0].username).replace(`{alias}`, del[0].alias),
          closeLabel: t(`cancel`),
          footer: jsxs(`div`, { className: `erm-acts`, children: [
            jsx(P.Button, { variant: `outline`, size: `sm`, onClick: function () { del[1](null) }, children: t(`cancel`) }, `c`),
            jsx(P.Button, { variant: `primary`, size: `sm`, onClick: function () {
              var d = del[0]
              del[1](null)
              run(function () { return apiPost(d.kind === `machine` ? `/easy-remote-machines/api/machines/delete` : `/easy-remote-machines/api/bindings/delete`, { id: d.id }) })
            }, children: t(`remove`) }, `d`),
          ] }),
        }) : null,
      ] })
    }

    var zh = {
      nav: `远程执行环境`,
      description: `登记远程机器并给用户绑定专属目录；执行环境切换按绑定关系执法（写隔离）`,
      sectionIntro: `把会话工具调用切到远程机器（执行环境）的入口对所有账户开放，但按人执法：普通用户只能选管理员绑定给自己的机器，且工作目录只能落在自己的专属目录内；写越界由官方沙箱在内核层兜底。读边界依赖远端文件权限本身（同一远端账号，无读隔离）。`,
      loading: `加载中…`,
      enabledSwitch: `对非管理员开放远程环境`,
      enabledHint: `关闭后，普通用户一律不能把会话切到远程机器（管理员不受影响）。`,
      on: `已开放`, off: `已关闭`,
      modeEnforce: `执法生效`, modeObserve: `仅记录`, modeOff: `未启用`,
      machines: `机器登记`,
      machinesHint: `保存后自动写入托管 ssh_config，官方 environment-ssh-config 提供方监听到变更即注册/注销环境，无需重启。环境句柄固定为 ssh-<别名>。`,
      machinesEmpty: `还没有登记机器。`,
      addMachine: `添加机器`, edit: `编辑`, remove: `删除`, save: `保存`, cancel: `取消`,
      enabledCol: `启用`,
      disabledTag: `已停用`,
      bindings: `用户绑定`,
      bindingsHint: `一台机器可绑定多个用户，各配各的专属目录；普通用户选择执行环境时只看到自己绑定的机器，且只能在自己的目录之下选择工作目录。`,
      bindingsEmpty: `还没有绑定。`,
      addBinding: `添加绑定`,
      userCol: `用户`, machineCol: `机器`, rootCol: `专属目录`,
      rootPlaceholder: `远端专属目录（绝对路径，如 /home/work/users/alice）`,
      noUsers: `没有可选用户。`,
      hits: `最近拦截`,
      hitsEmpty: `还没有拦截记录。`,
      delMachineTitle: `删除机器`, delMachineDesc: `删除 {alias}？该机器上的用户绑定会一并删除。`,
      delBindingTitle: `删除绑定`, delBindingDesc: `解除 {user} 在 {alias} 上的绑定？`,
      myMachines: `我的远程机器`,
      myMachinesHint: `以下是管理员为你绑定的远程机器与专属目录。会话里选择执行环境时，只能在这些机器的自己目录之下工作。`,
      myNone: `管理员还没有为你绑定远程机器。`,
    }
    var en = {
      nav: `Remote Environments`,
      description: `Register remote machines and bind per-user directories; environment switching is enforced per binding (write isolation)`,
      sectionIntro: `The entry to run session tools on a remote machine is open to every account, but enforced per user: regular users can only pick machines bound to them, and the working directory must stay inside their own directory. Out-of-bounds writes are blocked by the official sandbox at kernel level. Read isolation relies on remote file permissions (shared remote account, no read isolation).`,
      loading: `Loading…`,
      enabledSwitch: `Remote environments open to users`,
      enabledHint: `When off, regular users cannot switch sessions to remote machines (admins are unaffected).`,
      on: `Open`, off: `Closed`,
      modeEnforce: `Enforced`, modeObserve: `Log only`, modeOff: `Disabled`,
      machines: `Machines`,
      machinesHint: `Saving rewrites the managed ssh_config; the official environment-ssh-config provider registers/deregisters environments on file change without a restart. Handles are ssh-<alias>.`,
      machinesEmpty: `No machines registered.`,
      addMachine: `Add machine`, edit: `Edit`, remove: `Remove`, save: `Save`, cancel: `Cancel`,
      enabledCol: `Enabled`,
      disabledTag: `Disabled`,
      bindings: `Bindings`,
      bindingsHint: `A machine may serve many users, each with its own directory. Users only see bound machines and can only pick working directories inside their own root.`,
      bindingsEmpty: `No bindings yet.`,
      addBinding: `Add binding`,
      userCol: `User`, machineCol: `Machine`, rootCol: `Directory`,
      rootPlaceholder: `Remote directory (absolute, e.g. /home/work/users/alice)`,
      noUsers: `No users available.`,
      hits: `Recent blocks`,
      hitsEmpty: `Nothing blocked yet.`,
      delMachineTitle: `Remove machine`, delMachineDesc: `Remove {alias}? Bindings on this machine will be removed too.`,
      delBindingTitle: `Remove binding`, delBindingDesc: `Unbind {user} from {alias}?`,
      myMachines: `My remote machines`,
      myMachinesHint: `Machines and directories bound to you. When choosing an environment in a session, you can only work inside your own directory on these machines.`,
      myNone: `No machines bound to you yet.`,
    }

    var inject = [`slots`, `locale`]
    function apply(ctx) {
      ctx.effect(function () { ctx.locale.register(`easyRemoteMachines`, { zh: zh, en: en }) })
      var t = ctx.locale.bind(`easyRemoteMachines`)
      // easy-settings 设置中心接入：页签 + 整页（执法在服务端，这里只是界面）。
      ctx.effect(function () {
        ctx.slots.inject(`easy-settings.tab`, function () {
          return ctx.slots.register({ name: `easy-settings.tab`, id: `easy-remote-machines`, order: 50 },
            function (p) { return p.Tab({ id: `easy-remote-machines`, label: t(`nav`) }) })
        })
        ctx.slots.inject(`easy-settings.page`, function () {
          return ctx.slots.register({ name: `easy-settings.page`, key: `easy-remote-machines` },
            function () { return Section({ t: t }) })
        })
      })
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
    })

    // ======== 装配器 ========
    const injects = []
    for (const m of FEATURE_MODS) {
      for (const dep of (m && m.inject) || []) if (!injects.includes(dep)) injects.push(dep)
    }
    exports.inject = injects
    exports.apply = ctx => {
      const failed = []
      for (let i = 0; i < FEATURE_MODS.length; i++) {
        const m = FEATURE_MODS[i]
        try {
          if (m && typeof m.apply === `function`) m.apply(ctx)
        } catch (e) {
          failed.push(FEATURE_ORDER[i])
          console.error(`[dsh-easy-account] 客户端件「${FEATURE_ORDER[i]}」挂载失败（其余件继续）`, e)
        }
      }
      if (failed.length) console.error(`[dsh-easy-account] 客户端件挂载失败清单：${failed.join(', ')}`)
    }
    return module.exports
  },
})
