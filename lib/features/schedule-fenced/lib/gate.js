// easy-schedule-fenced 裁决内核：纯函数（依赖全部注入），不碰 cordis/rbac，可单测。
//
// 要解决的问题（2026-12-03 源码+现网双实锤）：官方 dsh 的自动化任务（dsh-schedule）
// 是整机共享的一张表——任务记录没有归属字段，schedule/list 没有归属过滤，实测
// bob 能读到 admin 任务的提示词全文、还能一条 schedule/edit 直接删掉它。
// 官方没有可配置的隔离开关，归属只能在插件层自建：
//
//   请求侧（decide）    —— 别人的任务不可查看/编辑/删除/立即运行；deleteInactive
//                          这种全机清扫只许管理员；新建任务的目标必须过归属校验。
//   响应侧（shape）     —— list/catalog 按归属过滤（复制语义，禁原地改——官方响应
//                          数组可能冻结，见 easy-workspace 0.8.0 的进程级事故）。
//   记账（onUnaryResult）—— create 成功才落账（失败不留幽灵行）；delete 成功销账。
//
// 归属未知的任务（agent 工具在进程内建的、账本建立前的存量）：非管理员不可见不可动
// （fail-closed），管理员全量兜底。列表流经时会尝试按「目标会话/目标目录的主人」
// 收养（adopt）归属，收养得来的行带 adopted 标记，账目可查。
//
// 口径边界（README 同步记录）：
// - 投递触发是 dsh 进程内部动作，不经浏览器 RPC，闸不经过它；但任务能挂的会话/
//   目录在建任务时已过闸，出不了建任务人的工作区。
// - 官方分页是全局分页，过滤后跨页会有空洞（单机任务量小，单页 limit 足够；
//   total 只调小不调大，不借分页泄露他人任务数量）。

const ADMIN_ONLY = new Set(['schedule/deleteInactive'])
// 带任务 id 的读写面：owner 校验（view/history 是读面，run/edit 是写面，同一把尺子）
const BY_ID = new Set(['schedule/view', 'schedule/history', 'schedule/run', 'schedule/edit'])
// 读面整表（响应整形，不拦请求）
const LIST_LIKE = new Set(['schedule/list', 'schedule/catalog'])
// 无归属语义的全局只读参数
const OPEN_READ = new Set(['schedule/deliveryLimits'])

export function createScheduleGate(deps) {
  const {
    ledger, mode = 'enforce', log = () => {},
    isAdmin = () => false,            // (user) → boolean
    canAccessCwd = () => false,       // (user, cwd) → boolean（easy-workspace registry）
    sessionLookup = () => null,       // (sessionId) → {cwd} | null（index.js 喂养的会话缓存）
    ownerOfPath = () => null,         // (cwd) → {id, name} | null（路径 → 工作区属主）
  } = deps

  const whoIs = caller => (caller && caller.user && (caller.user.username || String(caller.user.id))) || 'anon'

  // 任务 id 在 args 里的位置：wire 统一 {request:{id}}，个别端点（无参 descriptor）直接 args.id。
  function idOf(args) {
    const req = (args && args.request) || {}
    const id = req.id ?? (args && args.id)
    return typeof id === 'string' && id ? id : null
  }

  function own(row, user) {
    // 只认用户 id，不认用户名：同名冒充的教训在 easy-workspace（rootsForUser 同名测试）。
    return !!row && row.creatorId === user.id
  }

  // 新建/改目标时的目标校验：会话必须是本人可见会话，目录必须落在本人工作区。
  // target 省略＝官方缺省在宿主目录建新会话——对普通用户不开放（宿主目录是别人的家）。
  function checkTarget(target, user) {
    if (target && typeof target === 'object' && target.kind === 'session') {
      const sid = String(target.sessionId || '')
      if (!sid) return { deny: { code: 'easy-schedule-fenced/bad-target', message: '目标会话缺失' } }
      const hit = sessionLookup(sid)
      if (!hit) {
        return { deny: { code: 'easy-schedule-fenced/unknown-session', message: '目标会话不在你的可见范围（没见过或不属于你的工作区），请从自己的会话里创建任务' } }
      }
      if (!canAccessCwd(user, hit.cwd)) {
        return { deny: { code: 'easy-schedule-fenced/forbidden-session', message: '目标会话不在你的工作区' } }
      }
      return null
    }
    const cwd = target && target.create && typeof target.create.cwd === 'string' ? target.create.cwd : null
    if (!cwd) {
      return { deny: { code: 'easy-schedule-fenced/need-cwd', message: '定时任务的目标目录必须显式选择且落在你的工作区内（缺省目录是宿主机目录，不开放）' } }
    }
    if (!canAccessCwd(user, cwd)) {
      return { deny: { code: 'easy-schedule-fenced/forbidden-path', message: `目标目录不在你的工作区：${cwd}` } }
    }
    return null
  }

  function checkActor(args, user) {
    // agent 工具建任务时带的会话上下文（args.actorSessionId）同样要过可见性——
    // 否则可以拿别人的会话当「名义创建者」混归属。
    const actor = args && (args.actorSessionId || (args.request && args.request.actorSessionId))
    if (typeof actor !== 'string' || !actor) return null
    const hit = sessionLookup(actor)
    if (!hit || !canAccessCwd(user, hit.cwd)) {
      return { deny: { code: 'easy-schedule-fenced/forbidden-session', message: '发起会话不在你的可见范围' } }
    }
    return null
  }

  function ownerCheck(endpoint, args, user) {
    const id = idOf(args)
    if (!id) return null // 没带 id 交给官方参数校验拒绝，闸不越权判
    const row = ledger.get(id)
    if (!row) {
      return { deny: { code: 'easy-schedule-fenced/unknown-owner', message: '该任务归属未知（存量或会话内 agent 创建），普通用户不可操作，请联系管理员' } }
    }
    if (!own(row, user)) {
      return { deny: { code: 'easy-schedule-fenced/not-yours', message: '这是别人的自动化任务，不可查看或修改' } }
    }
    return null
  }

  // 纯判定（不含 mode 语义）：{deny:{code,message}} | null。
  function decide(endpoint, payload, caller) {
    const args = (payload && payload.args) || {}
    const user = caller.user
    if (ADMIN_ONLY.has(endpoint)) {
      return { deny: { code: 'easy-schedule-fenced/admin-only', message: '清理历史任务是机器级操作，只有管理员能做' } }
    }
    if (BY_ID.has(endpoint)) {
      const d = ownerCheck(endpoint, args, user)
      if (d) return d
      if (endpoint === 'schedule/edit') {
        const patch = (args.request || {}).patch || {}
        if (patch.target) {
          const t = checkTarget(patch.target, user)
          if (t) return t
        }
        return checkActor(args, user)
      }
      return null
    }
    if (endpoint === 'schedule/create') {
      const req = args.request || {}
      return checkTarget(req.target, user) || checkActor(args, user)
    }
    if (LIST_LIKE.has(endpoint) || OPEN_READ.has(endpoint)) return null // 可见性在响应侧收窄
    // 白名单外的 schedule/*（官方升级新增的写面等）→ fail-closed。
    return { deny: { code: 'easy-schedule-fenced/unknown-endpoint', message: `自动化任务端点 ${endpoint} 未开放给普通用户，请联系管理员` } }
  }

  function onUnary(endpoint, payload, caller) {
    if (!endpoint.startsWith('schedule/')) return null
    if (!caller) return null // host 内部链路（agent 工具等），那条链上没有浏览器身份可判
    if (!caller.user) {
      return { deny: { code: 'easy-schedule-fenced/anon', message: '未登录，禁止访问自动化任务' } }
    }
    if (isAdmin(caller.user)) return null // 管理员全量（运维兜底）
    const v = decide(endpoint, payload || {}, caller)
    if (!v) return null
    if (mode === 'observe') {
      log(`observe ${endpoint} would-deny=${v.deny.code} user=${whoIs(caller)}`)
      return null
    }
    log(`拦截 ${whoIs(caller)} → ${endpoint}（${v.deny.code}）`)
    return v
  }

  // 流面：今天的 schedule 家族没有合法流端点（changed 是 $events 空载通知）。
  // 官方将来加流就撞在这条 fail-closed 上——按 easy-admin-lock 双载具铁律补裁决。
  function onStream(endpoint, payload, caller) {
    if (!endpoint.startsWith('schedule/')) return null
    if (!caller) return null
    if (caller.user && isAdmin(caller.user)) return null
    const v = { deny: { code: 'easy-schedule-fenced/no-stream', message: `自动化任务流 ${endpoint} 未向普通用户开放` } }
    if (mode === 'observe') { log(`observe stream ${endpoint} would-deny user=${whoIs(caller)}`); return null }
    return v
  }

  // ---- 归属收养：账本没有的任务，按「目标会话/目标目录的主人」推断归属。
  // agent 在进程内建的任务走不了浏览器记账，收养是它唯一的归属来源；
  // 收不来的（宿主目录 new 任务）留归属未知——非管理员不可见，管理员可管。
  function inferOwner(entry) {
    const t = entry.target
    if (t && typeof t === 'object') {
      if (t.kind === 'session' && typeof t.sessionId === 'string') {
        const hit = sessionLookup(t.sessionId)
        if (hit) { const o = ownerOfPath(hit.cwd); if (o) return o }
      }
      const cwd = t.create && typeof t.create.cwd === 'string' ? t.create.cwd : null
      if (cwd) { const o = ownerOfPath(cwd); if (o) return o }
    }
    for (const sid of (Array.isArray(entry.involvedSessionIds) ? entry.involvedSessionIds : [])) {
      const hit = sessionLookup(sid)
      if (hit) { const o = ownerOfPath(hit.cwd); if (o) return o }
    }
    return null
  }

  function feed(entries) {
    if (!Array.isArray(entries)) return
    for (const e of entries) {
      if (!e || typeof e !== 'object' || typeof e.id !== 'string') continue
      if (ledger.has(e.id)) continue
      const o = inferOwner(e)
      if (o) {
        ledger.set(e.id, { creatorId: o.id, creator: o.name, title: e.title, adopted: true })
        log(`收养任务归属：${e.id}（${e.title || '?'}）→ ${o.name}`)
      }
    }
  }

  function filterEntries(entries, user) {
    // 复制语义（禁原地删——官方响应可能冻结，见 easy-workspace 0.8.0 事故注记）。
    return entries.filter(e => e && typeof e === 'object' && own(ledger.get(e.id), user))
  }

  // 记账 + 整形（peer 闸约定：返回 undefined = 不改结果）。
  function onUnaryResult(endpoint, payload, result, caller) {
    if (!endpoint.startsWith('schedule/')) return undefined
    const v = result && result.ok === true ? result.value : null

    // 记账只认成功响应（两本账合一铁律：失败不留幽灵行）。
    if (endpoint === 'schedule/create' && v && typeof v.id === 'string') {
      if (caller && caller.user) {
        ledger.set(v.id, { creatorId: caller.user.id, creator: caller.user.username, title: v.title })
      }
      return undefined
    }
    if (endpoint === 'schedule/edit' && v && v.deleted === true) {
      const id = idOf((payload && payload.args) || {})
      if (id) ledger.remove(id)
      return undefined
    }

    if (endpoint === 'schedule/list' && v && Array.isArray(v.items)) {
      feed(v.items) // 养账不分身份（收养要喂全场景），砍行才分
      if (!caller || !caller.user || isAdmin(caller.user)) return undefined
      const kept = filterEntries(v.items, caller.user)
      if (mode === 'observe') {
        if (kept.length < v.items.length) log(`observe list would-hide ${v.items.length - kept.length}/${v.items.length} user=${whoIs(caller)}`)
        return undefined
      }
      if (kept.length === v.items.length) return undefined
      return {
        ...result,
        value: {
          ...v,
          items: kept,
          shown: kept.length,
          // 总数只调小不调大：官方 total 是全机计数，原样回传会把别人任务的数量漏出去。
          total: Math.min(typeof v.total === 'number' ? v.total : kept.length, (v.offset || 0) + kept.length),
        },
      }
    }
    if (endpoint === 'schedule/catalog' && Array.isArray(v)) {
      feed(v)
      if (!caller || !caller.user || isAdmin(caller.user)) return undefined
      const kept = filterEntries(v, caller.user)
      if (mode === 'observe') {
        if (kept.length < v.length) log(`observe catalog would-hide ${v.length - kept.length}/${v.length} user=${whoIs(caller)}`)
        return undefined
      }
      if (kept.length === v.length) return undefined
      return { ...result, value: kept }
    }
    return undefined
  }

  return {
    onUnary,
    onUnaryResult,
    onStream,
    // 单测/排障视角
    _debug: { decide, idOf, own, checkTarget, inferOwner, feed, filterEntries },
  }
}
