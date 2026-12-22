// easy-admin-lock 件客户端：设置侧栏「权限加固」分区（仅管理员可见内容）
// + 非管理员的插件管理入口收口（见文件下半部《插件管理入口收口》注释）。
// 只读展示当前闸策略（模式 / 普通用户可用权限档 / 用户可写设置项 / 仅管理员端点）
// 与最近拦截记录——策略本身走环境变量（部署事实，不进仓），页面负责"现在到底拦了什么"。
// 视觉：官方 primitives + 设计令牌，与其余件版式一致。
window.__ModuleLoader__.load({
  id: `easy-admin-lock`,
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
  },
})
