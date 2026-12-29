// easy-always-allow 件客户端：
// 1. 审批面板——接管 conversation.composer 链（官方 ui-approval 的选举 priority 为 1，
//    我们注册 0：chain 按 priority 升序选举、第一个非 null 获选），select 认领官方
//    PendingApproval（kind==='approval'）本体——不动官方 $on 应答链，只是在官方面板
//    之前渲染我们自己的面板：拒绝/允许一次之外补「总是允许」（先存规则再答 allowed-once）。
// 2. 设置侧栏「工具授权」分区——查看/删除我的总是允许规则。
// 数据走 /easy-always-allow/api/*（fetch + cookie，dsh-easy-account 会话；无 rbac 时单机全开）。
// 视觉：官方 primitives + 设计令牌，与其余件版式一致。
window.__ModuleLoader__.load({
  id: `easy-always-allow`,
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
  },
})
