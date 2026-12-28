// easy-settings 件客户端：设置中心。
// 1) 入口在左下角账户菜单（点名字弹出的那块，「设置」同款行）：注册 easy-shell-menu
//    开放的共享子槽 `easy.shell.menu`（list，props { close, wide, openSettings }），
//    点击关菜单并打开设置中心。easy-shell-menu 缺席时该项不存在，弹窗无处可达，
//    但本插件与贡献方注册都无害（可选搭档，同其他贡献方插件对 dsh-easy-account 的口径）。
// 2) 弹窗本体挂在常驻锚点上：`sidebar.footer.action` 条目渲染 null（不占位不可见），
//    只作为 overlay 的宿主。菜单面板是 portal 且关闭即整块卸载，弹窗绝不能渲染在
//    菜单行里——行一卸载弹窗就没了；锚点跟随侧栏常驻，与菜单开合无关。
//    弹窗尺寸：min(1200px, 100vw-64px) × min(840px, 视口高)（官方设置弹窗 824px
//    写死在宿主 CSS 里），材质照抄官方（遮罩/圆角/阴影/滚动条全取设计令牌）。
// 3) 自有槽位（锚点 entry 的 register children 运行时声明，官方
//    settings.general.group.acme.item 同款机制；声明随锚点生命周期存活，
//    弹窗关着也存活，贡献方随时可注册）：
//    - `easy-settings.tab`（list）：左栏页签按钮，owner 递 { active, select, open, close, Tab }——
//      Tab({ id, label, onClick? }) 是宿主提供的标准页签按钮（样式统一，贡献方不自绘）；
//      传 onClick 则替代默认 select（动作型页签：如「官方设置」= close + 唤起官方弹窗，
//      open() 供贡献方在外部事件后把弹窗拉回来）；
//    - `easy-settings.page`（keyed）：右栏整页，key=页签 id，与页签 id 对齐成对。
// 开合状态经模块级共享 store 同步（菜单行写、锚点读，同一 bundle 同一模块实例）。
// 约定：样式只走注入 <style> + 官方设计令牌，不硬编码颜色；不用 alert/confirm。
window.__ModuleLoader__.load({
  id: `easy-settings`,
  factory: require => {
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
  },
})
