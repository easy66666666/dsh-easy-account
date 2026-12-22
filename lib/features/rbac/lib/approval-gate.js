// dsh-easy-account 审批闸判定核心（纯逻辑，无 I/O，冒烟直接可测；接线见 index.js）。
//
// 背景：dsh 宿主的账户体系只隔离身份与会话可见性，不是权限域——任何能开会话的
// 账户在工具审批弹窗连点「允许」，就能让 agent 越出工作区沙箱写任意路径（agent
// 以宿主进程账户执行），或经 plugin_manager 持久修改共享 profile（install_bundle /
// remove_bundle / set_bundle / set_plugin / set_version_exemption，每次调用都要求
// danger-full-access 沙箱升级审批）。人工应答者只是 approval/request 瀑布上的普通
// 监听器，本闸以 prepend 注册排在其之前：命中直接返回 'rejected'（不发弹窗，宿主
// 照常记 approval/asked + approval/decided 审计对），不命中 next() 交还。
//
// 纳管口径（目标：非管理员会话的 agent 只能操作自己工作区内部）：
//   1. 沙箱升级审批一律纳管——宿主 reason 形如 `escalate sandbox to <mode>: <tool>
//      <参数摘要>`；参数摘要是模型自述文本、非可信字段，判不了目标路径，只能拒
//      「出沙箱」这个动作本身。bash/write 等一切工具的升级都算。
//   2. plugin_manager 例外细分：变更动作（含 action 解析不出，收紧方向）拒绝；
//      只读动作（list_plugins / list_bundles / list_version_exemptions）放行——
//      读宿主插件清单不改变任何状态。
//   3. reason 未标升级但命中 profile 目录标记的（best-effort 补面）。
// 身份口径：认不出属主的会话（CLI/本地会话、子代理父会话不可查时）放行——与宿主
// 进程操作者同信任级（同 easy-always-allow 归属口径）；认得出属主但账户已不在库
// （被删）按非管理员处理，宁可多管。
// 应答者异常交还官方审批链（fail-open 到人工弹窗）；但 next() 已委托后再抛的
// 异常原样上抛——approval 服务对抛错的应答者按 'unavailable' fail-closed 处理，
// 不得重复调用 next()。

// plugin_manager 只读动作（tool-catalog.md 的 action 枚举中不改变 profile 的三个）。
export const PLUGIN_MANAGER_READ_ACTIONS = new Set([
  'list_plugins',
  'list_bundles',
  'list_version_exemptions',
])

// 从审批 reason 文本解析 plugin_manager 的 action。
// 形状（宿主 tool-bash/tools 实现，实测样本）：
//   escalate sandbox to danger-full-access: plugin_manager {"action":"set_bundle",...}
export function pluginManagerAction(reason) {
  const text = String(reason || '')
  const brace = text.indexOf('{')
  if (brace >= 0) {
    try {
      const parsed = JSON.parse(text.slice(brace))
      if (parsed && typeof parsed.action === 'string') return parsed.action
    } catch { /* 尾部非纯 JSON，退化为正则 */ }
  }
  const m = text.match(/"action"\s*:\s*"([a-z_]+)"/)
  return m ? m[1] : null
}

// reason 是否提到 profile 目录（沙箱升级直写宿主配置的启发式标记，大小写不敏感）。
export function mentionsProfileWrite(reason, markers) {
  const text = String(reason || '').toLowerCase()
  return (markers || []).some(marker => marker && text.includes(String(marker).toLowerCase()))
}

// reason 是否为沙箱升级审批。宿主格式（实测两类样本）：
//   escalate sandbox to danger-full-access: plugin_manager {"action":...}
//   escalate sandbox to danger-full-access: <模型自述自由文本>   ← bash 等工具冒号后没有工具名
// 冒号后的参数摘要是模型自述文本、非可信字段；可信的只有本前缀与结构化的 req.toolName。
export function isSandboxEscalation(reason) {
  return /^escalate sandbox to\b/i.test(String(reason || ''))
}

/**
 * 构造 approval/request 瀑布监听器。
 * @param deps.mode           'enforce' | 'observe'（observe 只记日志不拦截）
 * @param deps.log            日志函数
 * @param deps.profileMarkers reason 文本的 profile 目录标记（字符串数组，可含 null）
 * @param deps.lookupOwner    agentId → 属主用户名（认不出返回 null/''）
 * @param deps.isAdminOwner   用户名 → 是否管理员（dsh-easy-account 口径：'*' 或 admin 写权限）
 * @param deps.audit          拒绝（含 observe 的本应拒绝）记录回调：record => void
 * @returns async function (req, next) —— 供 ctx.on('approval/request', fn, { prepend: true })
 */
export function createApprovalGate({
  mode = 'enforce',
  log = () => {},
  profileMarkers = [],
  lookupOwner = () => null,
  isAdminOwner = () => false,
  audit = () => {},
}) {
  return async function (req, next) {
    const toolName = String((req && req.toolName) || '')
    const agentId = (req && req.agent && req.agent.id) || (req && req.agentId) || null
    let delegated = false
    const pass = () => { delegated = true; return next() }
    try {
      const reason = String((req && req.reason) || '')
      const isManager = toolName === 'plugin_manager'
      const escalated = isSandboxEscalation(reason)
      // 三条纳管判据都不命中：普通沙箱内审批，与闸无关，直接交还。
      if (!isManager && !escalated && !mentionsProfileWrite(reason, profileMarkers)) return pass()
      const owner = lookupOwner(agentId) || null
      if (!owner) return pass() // 身份认不出：CLI/本地会话，与宿主进程操作者同信任级
      if (isAdminOwner(owner)) return pass()
      let what = '疑似写 profile 目录'
      if (isManager) {
        const action = pluginManagerAction(reason)
        if (action && PLUGIN_MANAGER_READ_ACTIONS.has(action)) return pass()
        what = `plugin_manager:${action || '动作不可解析'}`
      } else if (escalated) {
        what = `沙箱升级（越出工作区，工具 ${toolName || '未知'}）`
      }
      const decision = mode === 'observe' ? 'observe-would-reject' : 'rejected'
      try {
        audit({ t: Date.now(), decision, tool: toolName || null, session: agentId || null, owner, what, reason: reason.slice(0, 500) })
      } catch { /* 审计失败不影响执法 */ }
      if (mode === 'observe') {
        log(`dsh-easy-account 审批闸(observe): 本应拒绝但放行 tool=${toolName} owner=${owner} —— ${what}`)
        return pass()
      }
      log(`dsh-easy-account 审批闸: 已拒绝 tool=${toolName} session=${agentId} owner=${owner} —— ${what}（非管理员会话的 agent 只允许在工作区沙箱内操作）`)
      return 'rejected'
    } catch (e) {
      if (delegated) throw e // 已交还下游：不得重复 next()，抛错由 approval 服务 fail-closed
      log(`dsh-easy-account 审批闸: 判定异常，交还官方审批链: ${e && e.message || e}`)
      return next()
    }
  }
}
