// easy-shell-menu 件客户端：接管左下角那块账户入口（官方单槽 settings.launcher）。
//
// 为什么要抢：那块住的是官方 dsh-client-ui-settings-account 的 AccountMenu，它读的是
// DeepSeek 平台账号——未登录平台时常年显示「…」+「更多」；点开三项硬编码在
// 组件里：设置 / 意见反馈 / 登录。后两项在纯本地部署里不可用（没有平台账号），
// 而它们是纯前端渲染、没有 RPC 入口可拦，官方也没留「摘掉别人注册项」的接口。唯一干净的
// 做法：用更低的 priority 抢占这个 single 槽自己渲染（数值最低者渲染；同 priority
// 撞官方注册会抛异常炸掉整条注册流）。
//
// 显示什么：本机账户，不是平台账号。用户名 + 角色名取自 GET /dsh-easy-account/api/me——
// dsh-easy-account 已声明那是「前端显隐的唯一数据源」，本插件只读它，不新造第二份「当前是谁」。
//
// 对外契约（「以后这里要加菜单」的正路，别再来改本插件）：子槽 easy.shell.menu（list）。
//   ctx.slots.inject('easy.shell.menu', () => ctx.slots.register(
//     { name: 'easy.shell.menu', id: 'my-item', order: 10 }, MyRow))
// 官方 Menu 的 children 渲染在内置项之后（已核其 lib/client.js：viewport 的
// children = [items.map(...), children]），所以第三方项自己就是一行，官方导出的
// MenuItemButton 直接可用。传给子槽的 props：{ close, wide, openSettings }。
// 内置项已清空（「通用设置」行撤下，官方弹窗改由 easy-settings 的「官方设置」动作
// 页签唤起）；「退出登录」是 children 里跟在贡献项之后的常驻行。
window.__ModuleLoader__.load({
  id: `easy-shell-menu`,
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
  },
})
