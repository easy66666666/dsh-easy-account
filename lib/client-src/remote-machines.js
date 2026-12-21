// easy-remote-machines 件客户端：设置侧栏「远程执行环境」分区。
// 管理员：总开关 + 机器登记表（增删改，写入托管 ssh_config 即时生效）+ 用户绑定表
// （用户↔机器↔root 目录）+ 最近拦截记录。普通用户：只读展示自己可用的机器与目录。
// 视觉：官方 primitives + 设计令牌，与其余件版式一致。
window.__ModuleLoader__.load({
  id: `easy-remote-machines`,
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
  },
})
