// easy-workspace 执法策略：RPC 面的请求闸 + 响应过滤（纯逻辑，可脱离 dsh 单测）。
//
// 口径：
// - caller=undefined → 本机 host 内部调用，放行（bridge 已保证只有浏览器链路带 caller）。
// - caller.user=null（无 dsh-easy-account 会话）→ 一律拒绝：把登录闸硬化到数据面上。
// - 管理员（roots=null）→ 全放行。
// - 普通用户：会话/终端只认自己工作区；会话归属经 sessionCache（由流经网关的全量
//   list/create 结果喂养）；缓存里没有的会话对非管理员不可见（fail-closed）。
// - 服务端目录浏览（directoryPicker/*）：官方语义是「宿主替浏览器列目录/开原生选择框」，
//   缺省路径是宿主用户的家目录——任何登录用户都能借此翻整台机器（实测能看到 ~/.dsh，
//   里面有用户库与工作区库）。这里把它变成「只看自己的那棵树」：缺省路径改写成本人
//   工作区根、越界路径拒绝、原生选择框直接拒、响应里的 home/crumbs 砍到根内
//   （官方界面把 crumbs 渲染成可点面包屑，不砍的话点一下就爬到根上去了）。
// - 桌面打开面（desktopFiles/open，dsh ≥0.3.0）：request.path 是宿主绝对路径，点名按
//   工作区裁决（线名 path 不进 PATH_KEYS 的理由见下方注释）。
// - mode：'off' 不执法；'observe' 只记账不拦截（上线初期摸底真实参数）；'enforce' 拦截。
import path from 'node:path'

const LIST_ENDPOINTS = new Set(['session/list'])
const PAGE_ENDPOINTS = new Set(['session/page'])
// 响应里可能带 cwd 的行集合（list/page/terminal/list/create 结果都归一成 items 数组处理）
const SESSION_MUTATE_PREFIX = 'session/'
// 服务端目录浏览面（args 形状与别的端点不同：路径直接在 args.path，不在 args.request 里）
const DIR_LIST = 'directoryPicker/list'
const DIR_MKDIR = 'directoryPicker/createDirectory'
const DIR_PICK = 'directoryPicker/pick'
// 官方 UI（左侧目录树）的工作区写面：放行前提下要与本插件注册表同步（两本账合一）。
const WS_WRITE_ENDPOINTS = new Set(['workspace/create', 'workspace/delete', 'workspace/rename'])
// dsh >=0.4 多目录：一个工作区=一个环境，环境挂 N 个目录，主目录=resources[0]。
// 这两个端点直接改/查宿主绝对路径，必须按本人权限根裁决（否则普通用户可把别人目录或
// 系统目录塞进自己的工作空间，或改写别人的工作空间配置）。
const WS_CHECK_RESOURCES = 'workspace/checkResources'
const WS_UPDATE_ENV = 'workspace/updateEnvironment'
// 远程执行主机切换面（easy-remote-machines 执法）的 RPC 命名空间：dsh <=0.2.3-alpha.4 为
// 'environmentOption/'，dsh >=0.3.0-alpha.1 起官方整体改名 'execHostOption/'（语义不变）。
// 两个前缀都必须认：失配会把远端机器上的 cwd/path 误按本地工作区规则裁决，拦掉合法选择。
// 与 remote-machines 件 lib/policy.js 的 RPC_NAMESPACES 保持同步（跨件不硬 import，各自声明）。
const REMOTE_HOST_NAMESPACES = ['environmentOption/', 'execHostOption/']
const isRemoteHostEndpoint = endpoint => REMOTE_HOST_NAMESPACES.some(ns => endpoint.startsWith(ns))

export function createPolicy({ registry, mode = 'enforce', log = () => {}, hooks = {} }) {
  // 宿主注入的同步钩子（把官方 UI 的工作区写面镜像进注册表、冷缓存补账等）。
  // 钩子异常绝不影响裁决——同步是附带动作，不是执法（同响应整形铁律）。
  const runHook = (name, ...args) => { try { const f = hooks[name]; if (f) f(...args) } catch (e) { log(`hook ${name} error: ${e && e.message || e}`) } }
  // sessionId → { cwd }；由全量响应喂养（过滤前记录），容量粗限防泄漏增长。
  const sessionCache = new Map()
  // workspaceId → path：只由 workspace/follow 流下游喂养（wrapDownlink）。UI 的
  // 「在某某工作区新建会话」传 workspaceId 而非 cwd（0.4 时代一律拒是占位误伤：
  // 把普通用户的正常新建会话也堵死了——2026-12-03 现网 bob 无法聊天即此）。
  const workspaceCache = new Map()
  function rememberWorkspace(row) {
    if (!row || typeof row !== 'object') return
    if (typeof row.workspaceId === 'string' && typeof row.path === 'string') {
      workspaceCache.set(row.workspaceId, row.path)
      if (workspaceCache.size > 2000) workspaceCache.delete(workspaceCache.keys().next().value)
    }
  }

  function rememberRow(row) {
    if (!row || typeof row !== 'object') return
    const id = row.sessionId || row.id
    const cwd = row.cwd || (row.projections && row.projections.values && row.projections.values.workingDirectory) || null
    if (typeof id === 'string' && typeof cwd === 'string') {
      sessionCache.set(id, { cwd })
      if (sessionCache.size > 5000) sessionCache.delete(sessionCache.keys().next().value)
    }
  }
  function rememberRowsMaybe(result) {
    const v = result && result.ok === true ? result.value : null
    if (Array.isArray(v)) v.forEach(rememberRow)
    else if (v && Array.isArray(v.items)) v.items.forEach(rememberRow)
  }
  function rowAllowed(user, row) {
    const roots = registry.rootsForUser(user)
    if (roots === null) return true
    const cwd = row && (row.cwd || (row.projections && row.projections.values && row.projections.values.workingDirectory))
    if (typeof cwd !== 'string') return true // 无路径信息的行不透明，放行（可见性由所属会话兜底）
    return roots.some(r => cwd === r || cwd.startsWith(r + '/'))
  }
  function sessionAllowed(caller, sessionId) {
    const roots = registry.rootsForUser(caller.user)
    if (roots === null) return true
    const hit = sessionCache.get(sessionId)
    if (!hit) return false // fail-closed：没见过（没列出来过）的会话不可触碰
    return roots.some(r => hit.cwd === r || hit.cwd.startsWith(r + '/'))
  }
  function pathAllowed(caller, p) {
    const roots = registry.rootsForUser(caller.user)
    if (roots === null) return true
    return insideRoots(p, roots)
  }
  // 绝对路径 + 折叠 ../ 之后比对：不折叠的话 `/工作区/bob/../admin` 能骗过前缀判断，
  // 而服务端是按解析后的真实路径列目录的（相对路径同理不可控，直接算不允许）。
  function insideRoots(p, roots) {
    if (typeof p !== 'string' || !p.startsWith('/')) return false
    const abs = path.normalize(p)
    return roots.some(r => abs === r || abs.startsWith(r + '/'))
  }
  // 路径所属的最深工作区根（用于把目录浏览的 home/crumbs 钉在根内）
  function rootOf(p, roots) {
    if (typeof p !== 'string') return null
    const abs = path.normalize(p)
    let best = null
    for (const r of roots) if (abs === r || abs.startsWith(r + '/')) if (!best || r.length > best.length) best = r
    return best
  }

  // 归属识别：对 args 做深度扫描，收集一切「会话身份键」与绝对路径键。
  // 键名取自 typert remote 描述符的 wire 名（2026-12 与生成码对过）：
  // - sessionId / agentId：值都是会话身份（terminal 面用 agentId，值同 sessionId）；
  // - workspaceFileScopeId：workspaceFiles/*、officeKit/render 的 scope，codec 的
  //   typeSymbol 就是 dsh-session 的 SessionId——现网实测拿别人的 sessionId 当 scope，
  //   服务端直接回其工作区文件列表，所以它必须按会话裁决。
  // 为什么必须深扫而不是点名取（req.sessionId 那类浅取）：参数形状五花八门，
  // session/events 的 sessionId 嵌在 request.address.sessionId 里，浅取漏掉它，
  // bob 就能直读 admin 的会话历史（2026-12-02 现网实锤）。新端点换嵌套深度也自动覆盖。
  const ID_KEYS = new Set(['sessionId', 'agentId', 'workspaceFileScopeId'])
  // 软会话键：值也是 SessionId，但会话本身**不在会话列表快照里**（子代理会话由父会话
  // 内部派生），所以 sessionCache 认不出它——按硬键裁决会误伤「用户打断自己的子代理」
  // 这个正当操作（认不出即拒）。裁决规则：认得出且属他人 → 拒；认不出 → 交宿主裁决。
  // 残余风险：攻击者需先拿到他人子会话 id，而取得它的唯一途径（subagents/list 传
  // agentId）已被硬键执法，等于要猜 128 位 uuid。
  const SOFT_ID_KEYS = new Set(['childSessionId'])
  // 路径键只收绝对路径语义的（cwd/root/dir/directory）。path/file 故意不收：它们在
  // 附件、分页游标等语境里是相对会话根的相对路径，一律按工作区外拒绝会误伤合法请求；
  // 绝对路径的浏览面已由 directoryPicker 分支单独执法。
  const PATH_KEYS = new Set(['cwd', 'root', 'dir', 'directory'])
  // dsh >=0.4 的 workspaceFiles/* 六个 RPC 把路径包在 location: { path, hostId? } 里；
  // path 键本身不进 PATH_KEYS（附件/游标是相对路径），点名按端点补上绝对路径裁决。
  function targetsOf(endpoint, args) {
    const ids = []
    const softIds = []
    const paths = []
    let workspaceId = null
    const seen = new WeakSet()
    ;(function walk(v) {
      if (!v || typeof v !== 'object') return
      if (seen.has(v)) return // 参数对象可能有环
      seen.add(v)
      if (Array.isArray(v)) { for (const x of v) walk(x); return }
      for (const [k, x] of Object.entries(v)) {
        if (typeof x === 'string') {
          if (!x) continue
          if (ID_KEYS.has(k)) ids.push(x)
          else if (SOFT_ID_KEYS.has(k)) softIds.push(x)
          else if (k === 'workspaceId') workspaceId = workspaceId || x
          else if ((PATH_KEYS.has(k) || (k === 'path' && String(endpoint || '').startsWith('workspaceFiles/'))) && x.startsWith('/')) paths.push(x)
        } else {
          walk(x)
        }
      }
    })(args)
    return { ids, softIds, paths, workspaceId }
  }

  async function onUnary(endpoint, payload, caller) {
    if (mode === 'off') return null
    const verdict = await decide(endpoint, payload || {}, caller)
    if (!verdict) return null
    if (mode === 'observe') { // 只记账：上线初期摸底真实参数（含匿名流量），不动作
      const who = caller.user ? caller.user.username : 'anon'
      log(verdict.rewrite
        ? `observe ${endpoint} would-rewrite path=${verdict.rewrite.args && verdict.rewrite.args.path} user=${who}`
        : `observe ${endpoint} deny=${verdict.deny.code} user=${who}`)
      return null
    }
    return verdict
  }

  // 缺省浏览根：目录选择器开门停在姓名根 <user>，一眼能看见 main 与其余项目目录，
  // 方便把多个目录加进同一个工作空间；新建会话则仍落官方主目录（默认 main）。
  function defaultBrowseRoot(caller, roots) {
    let base = null
    try { base = registry.allowRoot && registry.allowRoot(caller.user) } catch { /* 用户名不合命名空间规则，退回顺序首个 */ }
    if (base && roots.includes(base)) return base
    return roots[0]
  }

  // 返回 {deny:{code,message}} | {rewrite:新payload} | null。纯判定，不含 mode 语义。
  async function decide(endpoint, payload, caller) {
    if (!caller.user) {
      return { deny: { code: 'easy-workspace/anon', message: '未登录，禁止访问数据面' } }
    }
    const roots = registry.rootsForUser(caller.user)
    if (roots === null) { // 管理员：一切放行，但 UI 写面照样要与注册表同步（他的设置页才看得见左侧建的工作区）
      if (WS_WRITE_ENDPOINTS.has(endpoint)) return await syncWorkspaceWrite(endpoint, payload.args || {}, caller)
      return null
    }
    const args = payload.args || {}

    if (endpoint === DIR_PICK) {
      return { deny: { code: 'easy-workspace/host-picker-denied', message: '不能在服务器上打开目录选择框，请从自己的工作区里选' } }
    }
    if (endpoint === DIR_LIST || endpoint === DIR_MKDIR) {
      const p = typeof args.path === 'string' && args.path ? args.path : null
      if (p === null) {
        // 官方缺省 = 宿主家目录。缺省就替他改成自己的工作区根（界面因此开门就见自己的目录）；
        // 建目录缺省无意义，交给下面的越界判定（没路径就拒）。
        const home = defaultBrowseRoot(caller, roots)
        if (!home) return { deny: { code: 'easy-workspace/no-workspace', message: '你还没有工作区，请联系管理员登记后再选目录' } }
        if (endpoint === DIR_MKDIR) return { deny: { code: 'easy-workspace/forbidden-path', message: '请在自己的工作区里指定目录' } }
        return { rewrite: { ...payload, args: { ...args, path: home } } }
      }
      if (!insideRoots(p, roots)) {
        return { deny: { code: 'easy-workspace/forbidden-path', message: `只能浏览自己的工作区：${p}` } }
      }
      return null
    }

    // 桌面打开面（dsh >=0.3.0-alpha.1 新增 desktopFiles/open）：request.path 是**宿主绝对
    // 路径**，拿桌面应用打开文件或在文件管理器里定位它。线名 `path` 故意不进 PATH_KEYS
    // （附件、游标等相对路径语境会被误伤），所以这里点名裁决：绝对路径必须落在本人工作区。
    // 端点未注册（无桌面会话的服务器宿主）时这条规则自然不触发。
    if (endpoint === 'desktopFiles/open') {
      const req = args.request || {}
      const p = typeof req.path === 'string' ? req.path : null
      if (p && p.startsWith('/') && !insideRoots(p, roots)) {
        return { deny: { code: 'easy-workspace/forbidden-path', message: `只能打开自己工作区里的文件：${p}` } }
      }
      return null
    }

    if (LIST_ENDPOINTS.has(endpoint) || PAGE_ENDPOINTS.has(endpoint)) return null // 响应侧过滤

    // 0.4 多目录写面：resources[] 里每项都是宿主绝对路径。
    // updateEnvironment 还要核对 environmentId 的既有资源归属，防止改别人的工作空间。
    if (endpoint === WS_CHECK_RESOURCES || endpoint === WS_UPDATE_ENV) {
      const list = Array.isArray(args.resources) ? args.resources : []
      if (endpoint === WS_UPDATE_ENV && !list.length) {
        return { deny: { code: 'easy-workspace/forbidden-path', message: '工作空间至少要保留一个目录' } }
      }
      for (const r of list) {
        const p = r && r.path
        if (!insideRoots(p, roots)) {
          return { deny: { code: 'easy-workspace/forbidden-path', message: `只能使用自己区域里的目录：${p || '(空)'}` } }
        }
      }
      if (endpoint === WS_UPDATE_ENV) {
        const envId = typeof args.environmentId === 'string' ? args.environmentId : ''
        if (!(await environmentAllowed(caller, envId, roots))) {
          return { deny: { code: 'easy-workspace/forbidden-environment', message: '只能修改自己的工作空间目录配置' } }
        }
      }
      return null
    }

    const { ids, softIds, paths, workspaceId } = targetsOf(endpoint, args)
    // 远程执行主机切换面（<ns>/*，easy-remote-machines 执法）：cwd/path
    // 是**远端机器**上的路径，本地工作区规则在这里不适用（按本地路径裁决会误伤合法
    // 选择）。会话归属（sessionId）仍由本闸执法；机器选择与远端路径交给按绑定关系
    // 执法的那道闸（easy-remote-machines 对前缀下未知端点 fail-closed）。
    if (isRemoteHostEndpoint(endpoint)) {
      for (const id of ids) {
        if (!sessionAllowed(caller, id)) return { deny: { code: 'easy-workspace/forbidden-session', message: `会话不在你的工作区：${id}` } }
      }
      return null
    }
    for (const id of ids) {
      if (!sessionAllowed(caller, id)) return { deny: { code: 'easy-workspace/forbidden-session', message: `会话不在你的工作区：${id}` } }
    }
    for (const p of paths) {
      if (!pathAllowed(caller, p)) return { deny: { code: 'easy-workspace/forbidden-path', message: `路径不在你的工作区：${p}` } }
    }
    // 软会话键（子代理会话）：sessionCache 认不出时不裁（否则用户打断自己的子代理会被
    // 误伤），认得出且属他人即拒。详见 SOFT_ID_KEYS 注释。
    for (const id of softIds) {
      if (sessionCache.has(id) && !sessionAllowed(caller, id)) {
        return { deny: { code: 'easy-workspace/forbidden-session', message: `子会话不在你的工作区：${id}` } }
      }
    }
    if (workspaceId && (endpoint === 'session/create' || endpoint.startsWith('workspace/'))) {
      // UI 新建会话/工作区操作传的是 workspaceId（不是路径），归属要用 follow 流
      // 喂出来的 workspaceCache 解析；没见过 = 不可裁决 = 拒（fail-closed：正常 UI
      // 用户先见列表后操作，缓存不可能缺自己工作区的条目）。
      let p = workspaceCache.get(workspaceId)
      if (!p) { // 冷缓存（dsh 刚重启/页面直达）：先让宿主代订一次 follow 补账再判
        if (await refillWorkspaceAccount(caller, workspaceId)) p = workspaceCache.get(workspaceId)
      }
      if (!p) return { deny: { code: 'easy-workspace/unknown-workspace', message: '无法解析该工作区（补账失败），请刷新页面后重试' } }
      if (!insideRoots(p, roots)) return { deny: { code: 'easy-workspace/forbidden-path', message: `工作区不在你的区域：${p}` } }
    }
    if (endpoint === 'workspace/create') {
      // 新建工作区＝登记一个已有目录；0.4 参数直接是 {path}，旧版包在 {request:{path}} 里。
      const req = args.request || {}
      const p = typeof args.path === 'string' ? args.path : typeof req.path === 'string' ? req.path : null
      if (p && !insideRoots(p, roots)) return { deny: { code: 'easy-workspace/forbidden-path', message: `只能在自己的区域里建工作区：${p}` } }
    }
    // 到这里请求已放行：UI 写面与注册表同步（镜像/摘账/改名 + 默认区护栏）。
    if (WS_WRITE_ENDPOINTS.has(endpoint)) return await syncWorkspaceWrite(endpoint, args, caller)
    return null
  }

  // 环境归属裁决：从官方账本读 environmentId → resources，要求全部落在本人 roots 内。
  // 查不到 envId（含冷缓存/账本暂不可读）fail-closed 拒绝。钩子异常按拒绝处理。
  async function environmentAllowed(caller, envId, roots) {
    const fn = hooks.environmentAllowed
    if (typeof fn !== 'function' || !envId) return false
    try { return (await fn(caller, envId, roots)) === true } catch { return false }
  }

  // 冷缓存补账（2026-12-03 补）：workspaceId→path 的账只由 follow 快照喂养，页面直达
  // 或 dsh 刚重启时会缺。让宿主代订一次 follow 补账，补不到才 fail-closed——
  // 否则「重启后第一枪」的合法操作会被 unknown-workspace 误伤。
  async function refillWorkspaceAccount(caller, workspaceId) {
    const fn = hooks.refillWorkspaceAccount
    if (typeof fn !== 'function') return false
    try { return (await fn(caller, workspaceId)) === true } catch { return false }
  }

  // 官方 UI（左侧目录树）写面的请求侧护栏。口径（2026-12-03 用户确认）：
  // 默认工作区（= <root>/<user> 命名空间根，官方 UI 里那个「默认工作区」）任何账户
  // 都不能从界面删——与设置页同口径，要腾地方就删它下面的子工作区。
  // 镜像同步（两本账合一）不在这里做：那要等官方干完活（响应 ok）才不留幽灵行，
  // 见 onUnaryResult 的 onWorkspaceWriteResult 钩子。
  // 请求侧记下待删 id→path：官方删完响应里已没有该工作区，workspaceCache 冷启动时
  // 也可能查不到，靠它保证响应侧 mirror 摘账不漏（两本账不脱节）。
  const pendingDeletePaths = new Map()

  async function syncWorkspaceWrite(endpoint, args, caller) {
    if (mode === 'off' || endpoint !== 'workspace/delete') return null
    const id = String((args && (args.workspaceId || args.id)) || ((args && args.request) || {}).workspaceId || '')
    let p = workspaceCache.get(id)
    if (!p && id && (await refillWorkspaceAccount(caller, id))) p = workspaceCache.get(id)
    if (p && registry.isDefaultWorkspace(p)) {
      return { deny: { code: 'easy-workspace/protected-workspace', message: '默认工作区不能删除（随账户自动配置）。需要腾地方请删除它下面的子工作区' } }
    }
    if (id && p) pendingDeletePaths.set(id, p)
    return null
  }

  // 目录浏览响应整形：官方界面用返回的 home/crumbs 渲染面包屑并可点击跳转，所以光拦请求
  // 不够——不砍的话点一下面包屑就翻到根外面（路径会被请求闸拒，但入口不该存在）。
  function clampListing(result, payload, roots, caller) {
    const v = result && result.ok === true ? result.value : null
    if (!v || typeof v.path !== 'string') return result
    const root = rootOf(v.path, roots)
    const who = caller.user ? caller.user.username : 'anon'
    if (!root) { // 服务端列了我们没放行过的目录（改写未生效或服务端另有缺省）→ 按越界处理
      if (mode === 'observe') { log(`observe ${DIR_LIST} 越界 path=${v.path} user=${who}`); return result }
      return { ok: false, error: { code: 'easy-workspace/forbidden-path', message: `只能浏览自己的工作区：${v.path}`, details: {} } }
    }
    const crumbs = Array.isArray(v.crumbs) ? v.crumbs.filter(c => c && insideRoots(c.path, [root])) : []
    if (mode === 'observe') {
      if (v.home !== root || (v.crumbs || []).length !== crumbs.length) {
        log(`observe ${DIR_LIST} would-clamp home=${v.home}→${root} crumbs=${(v.crumbs || []).length}→${crumbs.length} user=${who}`)
      }
      return result
    }
    return {
      ...result,
      value: {
        ...v,
        home: root,
        crumbs: crumbs.length ? crumbs : [{ name: path.basename(root), path: root, hidden: false }],
      },
    }
  }

  function onUnaryResult(endpoint, payload, result, caller) {
    if (mode === 'off') return result
    rememberRowsMaybe(result) // 全量喂养缓存（含管理员与 observe 模式）
    // 官方 UI（左侧目录树）写面 ↔ 注册表同步（「两本账合一」，2026-12-03 用户口径）：
    // 官方干成功（ok=true）才同步，失败不留幽灵行；delete 只摘账，**磁盘目录绝不触碰**。
    // observe 模式照样同步——镜像是账目对齐，不是执法。钩子异常由 runHook 吞掉。
    if (result && result.ok === true && caller && WS_WRITE_ENDPOINTS.has(endpoint)) {
      const a = (payload && payload.args) || {}
      const req = a.request || a
      if (endpoint === 'workspace/create') {
        const v = result.value && typeof result.value === 'object' ? result.value : {}
        runHook('onWorkspaceWriteResult', endpoint, caller, {
          dir: String(v.path ?? req.path ?? req.dir ?? req.cwd ?? ''),
          title: String(v.title ?? req.title ?? req.name ?? ''),
        })
      } else {
        const id = String(req.workspaceId ?? a.workspaceId ?? a.id ?? '')
        const p = (id && workspaceCache.get(id)) || pendingDeletePaths.get(id)
        if (id) pendingDeletePaths.delete(id)
        if (p) runHook('onWorkspaceWriteResult', endpoint, caller, { path: p, title: String(req.title ?? a.title ?? '') })
      }
    }
    // session/create 的响应只有 {sessionId}，不带 cwd → 用请求里已过路径闸的 cwd 喂养，
    // 否则新建会话立刻开终端会被 sessionCache fail-closed 误拒（2026-12 实测踩坑）。
    if (endpoint === 'session/create' && result && result.ok === true) {
      const sid = result.value && (result.value.sessionId || result.value.id)
      const req = payload && payload.args && payload.args.request
      const cwd = (req && req.cwd) || (req && req.workspaceId && workspaceCache.get(req.workspaceId)) || null
      if (typeof sid === 'string' && typeof cwd === 'string') sessionCache.set(sid, { cwd })
    }
    if (!caller.user) return result
    const roots = registry.rootsForUser(caller.user)
    if (roots === null) return result
    if (endpoint === DIR_LIST) return clampListing(result, payload, roots, caller)
    const v = result && result.ok === true ? result.value : null
    const arr = v && Array.isArray(v.items) ? v.items : Array.isArray(v) ? v : null
    if (!arr) return result
    const kept = arr.filter(row => rowAllowed(caller.user, row))
    if (mode === 'observe') { // 只记账可见性差异，不改变返回
      if (kept.length < arr.length) log(`observe ${endpoint} would-hide ${arr.length - kept.length}/${arr.length} rows user=${caller.user.username}`)
      return result
    }
    // 必须复制、禁止原地改：官方有些响应数组是**冻结的**（如 commands/list 返回
    // readonly 命令表，2026-12-03 现网 splice 原地删行直接 TypeError，还把 cordis
    // 打成 fatal 整进程退出）；且网关可能把同一对象扇出给多个订阅者，改了就是串数据。
    if (kept.length === arr.length) return result
    if (v.items) return { ...result, value: { ...v, items: kept } }
    return { ...result, value: kept }
  }

  // 流面与一元面共用一把尺子：登录 + 归属裁决（deep-scan 的 sessionId/agentId/
  // workspaceFileScopeId 走 sessionAllowed）。此前只要求登录，于是知道别人的会话号
  // 就能订阅别人的会话事件流/终端流——一元面上 session/events 的同类洞（见 targetsOf
  // 注释），流面上一个都不许留。缓存没喂养到的会话 fail-closed：界面先 list 后订阅，
  // 正常流程不受影响；若 observe 期发现有端点误伤（参数里没有可裁决的身份键、服务端
  // 另有归属语义），把端点名加进 STREAM_PASSTHROUGH 并在此记录依据。
  const STREAM_PASSTHROUGH = new Set(['account/watch'])
  async function onStream(endpoint, payload, caller) {
    if (mode === 'off') return null
    if (!caller.user) {
      if (mode === 'observe') { log(`observe stream ${endpoint} deny=easy-workspace/anon`); return null }
      return { deny: { code: 'easy-workspace/anon', message: '未登录，禁止访问数据面' } }
    }
    if (STREAM_PASSTHROUGH.has(endpoint)) return null // 只按账户自身走的面（无会话归属可言）
    const verdict = await decide(endpoint, payload || {}, caller)
    if (!verdict) return null
    if (mode === 'observe') {
      log(`observe stream ${endpoint} deny=${verdict.deny && verdict.deny.code} user=${caller.user.username}`)
      return null
    }
    return verdict
  }

  // workspace/follow 下行整形（dsh 0.4 v3 全帧协议）。原因（2026-12-03 现网）：
  // 服务端把工作区全表广播给每个订阅者（不按账户过滤），bob 的「我的」分组靠
  // sessionIds 兜住不至于点错别人工作区，但路径与标题全露出；且 UI 新建会话传
  // workspaceId，裁决需要 id→path 的账。喂账在砍之前（缓存尽量全，可见性靠砍行）。
  // 0.4 帧形：baseline/replace 带 {items:[WorkspaceView], environments:[EnvironmentView]}，
  // 另有 upsert/environment/order/remove/environmentRemoved 增量帧；只砍 items 会留下
  // 别人的 environments 与增量帧，必须逐帧按官方协议整形。
  // 帧来自网关扇出、多连接共享对象，改动必须复制，禁止原地 splice。
  const envCache = new Map() // environmentId → 主目录路径（由 follow 全量喂账）
  function isWsRow(n) {
    return !!n && typeof n === 'object' && typeof n.workspaceId === 'string' && typeof n.path === 'string'
  }
  function isEnvRow(n) {
    return !!n && typeof n === 'object' && typeof n.environmentId === 'string' && Array.isArray(n.resources)
  }
  function envMainPath(env) {
    return env && Array.isArray(env.resources) && env.resources[0] && env.resources[0].path
  }
  function feedWorkspaceRows(node) {
    if (Array.isArray(node)) { for (const x of node) feedWorkspaceRows(x); return }
    if (node && typeof node === 'object') {
      if (isWsRow(node)) rememberWorkspace(node)
      if (isEnvRow(node)) {
        const p = envMainPath(node)
        if (typeof p === 'string') {
          envCache.set(node.environmentId, p)
          if (envCache.size > 2000) envCache.delete(envCache.keys().next().value)
        }
      }
      for (const k of Object.keys(node)) feedWorkspaceRows(node[k])
    }
  }
  // 返回 null 表示整帧丢弃（不属于该用户），否则返回原帧或复制后的裁剪帧。
  function pruneFollowFrame(frame, roots) {
    if (!frame || typeof frame !== 'object') return frame
    const v = frame.value
    if ((frame.type === 'baseline' || frame.type === 'replace') && v && typeof v === 'object') {
      const items = Array.isArray(v.items) ? v.items.filter(w => isWsRow(w) && insideRoots(w.path, roots)) : v.items
      const keepEnvIds = new Set(Array.isArray(items) ? items.map(w => w.defaultEnvironmentId).filter(Boolean) : [])
      const environments = Array.isArray(v.environments)
        ? v.environments.filter(e => isEnvRow(e) && keepEnvIds.has(e.environmentId) && insideRoots(envMainPath(e), roots))
        : v.environments
      if (items === v.items && environments === v.environments) return frame
      return { ...frame, value: { ...v, items, environments } }
    }
    if (frame.type === 'upsert') {
      return frame.workspace && insideRoots(frame.workspace.path, roots) ? frame : null
    }
    if (frame.type === 'environment') {
      return isEnvRow(frame.environment) && insideRoots(envMainPath(frame.environment), roots) ? frame : null
    }
    if (frame.type === 'order' && Array.isArray(frame.workspaceIds)) {
      const ids = frame.workspaceIds.filter(id => {
        const p = workspaceCache.get(id)
        return p && insideRoots(p, roots)
      })
      return ids.length === frame.workspaceIds.length ? frame : { ...frame, workspaceIds: ids }
    }
    if (frame.type === 'remove') {
      const p = workspaceCache.get(frame.workspaceId)
      return p && insideRoots(p, roots) ? frame : null
    }
    if (frame.type === 'environmentRemoved') {
      const p = envCache.get(frame.environmentId)
      return p && insideRoots(p, roots) ? frame : null
    }
    return frame
  }
  function wrapDownlink(endpoint, payload, source, caller) {
    if (mode === 'off' || endpoint !== 'workspace/follow' || !caller || !caller.user) return source
    const roots = registry.rootsForUser(caller.user)
    const clamp = roots !== null && mode === 'enforce'
    return (async function* () {
      for await (const frame of source) {
        let out = frame
        try {
          // 注意帧形：流内帧是 {type:'baseline'|…, value}，ws 层的 {type:'item',…} 信封
          // 是复用协议加的，网关内部看不到（0.8.0 首版按 'item' 过滤=整条整形空转）。
          if (frame && typeof frame === 'object') {
            // 全量喂账在裁剪之前；异常按拒绝处理（不把越界帧透出去）。
            feedWorkspaceRows(frame)
            if (clamp) {
              const kept = pruneFollowFrame(frame, roots)
              if (kept === null) {
                log(`follow 下行整形：丢弃越界帧 type=${frame.type} user=${caller.user.username}`)
                continue
              }
              out = kept
            }
          }
        } catch (e) { log(`follow 下行整形异常（丢弃该帧）：${e && e.message || e}`); continue }
        yield out
      }
    })()
  }

  return {
    onUnary,
    onUnaryResult,
    onStream,
    wrapDownlink,
    sessionCache,
    rememberWorkspace, // 宿主补账入口（冷缓存 refill 用）
    // 单测/排障视角
    _debug: { targetsOf, sessionAllowed, pathAllowed, insideRoots, rootOf, clampListing, decide },
  }
}
