// easy-terminal-fenced 核心：给官方 TerminalController 的 userLaunch 包一层沙箱执法。
//
// 事实（源码核实 2026-12，dsh ^0.2.2-rc.5）：
// - 官方 userLaunch 直接起 [shell.path, ...args]，无任何 confine；agentLaunch 才走
//   this.confine → sandbox 服务（bwrap / Landlock / Seatbelt 平台后端）。
// - sandbox provider 在 dsh-base 标准 bundle（service 名 "sandbox"），
//   confine(argv, policy, signal) → {argv}；无可用后端时官方自身抛错（fail-closed）。
// - policy 形状（@deepseek-ai/dsh-sandbox/roots）：{mode:'workspace-write', workspaceRoot}
//   → 全盘只读 + workspaceRoot、/tmp、os.tmpdir() 可写。
// - 会话 cwd 的可信性由 easy-workspace 的 RPC 闸保证（session/create cwd 前缀校验）；
//   本围栏在其上做平台级强制：出工作区的写一律 EPERM，绕过所有应用层判断。
//
// 执法面 = TerminalController.prototype.userLaunch 单点替换（运行时 patch，不改源码）。
// agent 启动路径（agentLaunch/tool-bash）官方已 confine，不在本插件范围。
// fence.js 的 wrapper 探针开关见 EASY_TF_DBG。
import fs from 'node:fs'

const FENCE = Symbol.for('easy-terminal-fenced')
const TF_DBG = process.env.EASY_TF_DBG || ''

export function buildPolicy(cwd) {
  return { mode: 'workspace-write', workspaceRoot: cwd }
}

/** 对单次 launch 结果加围栏。launch 形状不符 → 抛（fail-closed，绝不裸起 shell）。 */
export async function fenceLaunch(launch, sandbox, signal, log) {
  if (!launch || !Array.isArray(launch.argv) || !launch.info || typeof launch.info.cwd !== 'string') {
    throw new Error('easy-terminal-fenced: userLaunch 返回形状不符（argv/info.cwd），拒绝启动终端')
  }
  if (!sandbox || typeof sandbox.confine !== 'function') {
    throw new Error('easy-terminal-fenced: 沙箱服务（sandbox）不可用，拒绝无围栏启动终端')
  }
  const policy = buildPolicy(launch.info.cwd)
  const wrapped = await sandbox.confine(launch.argv, policy, signal)
  if (!wrapped || !Array.isArray(wrapped.argv)) {
    throw new Error('easy-terminal-fenced: sandbox.confine 返回形状不符，拒绝启动终端')
  }
  if (wrapped.enforcement && wrapped.enforcement !== 'full') {
    log(`easy-terminal-fenced: 沙箱执行强度 ${wrapped.enforcement}（cwd=${policy.workspaceRoot}）`)
  }
  if (TF_DBG) { try { fs.appendFileSync(TF_DBG, `fence ${launch.info.cwd} spawn=${launch.argv.slice(0, 2)} → ${wrapped.argv.slice(0, 4)} enf=${wrapped.enforcement}\n`) } catch {} }
  return { ...launch, argv: wrapped.argv }
}

/**
 * 在 TerminalController 类上安装围栏（幂等；形状不符直接抛）。
 * opts: { log, isExempt? }——isExempt() 返回真值则本次 launch 豁免（管理员不套围栏）。
 * isExempt 抛错按不豁免处理（fail-closed）。返回 dispose。
 */
export function applyFence(TerminalController, opts = {}) {
  const log = opts.log || (() => {})
  const proto = TerminalController && TerminalController.prototype
  if (!proto || typeof proto.userLaunch !== 'function') {
    throw new Error('easy-terminal-fenced: TerminalController.userLaunch 形状不符，拒绝挂载')
  }
  if (proto[FENCE]) return () => {} // 同进程重复 apply：围栏已在位
  const orig = proto.userLaunch
  const isExempt = opts.isExempt
  const DBG = process.env.EASY_TF_DBG || ''
  proto.userLaunch = async function (agent, request, signal) {
    if (DBG) { try { fs.appendFileSync(DBG, `userLaunch patched ${request && request.id}\n`) } catch {} }
    let exempt = false
    if (isExempt) {
      try { exempt = !!(await isExempt()) } catch { exempt = false }
    }
    const launch = await orig.call(this, agent, request, signal)
    if (exempt) {
      log('easy-terminal-fenced: 管理员终端，围栏豁免')
      if (DBG) { try { fs.appendFileSync(DBG, 'exempt admin\n') } catch {} }
      return launch
    }
    const sandbox = agent && typeof agent.ctx?.get === 'function' ? agent.ctx.get('sandbox') : undefined
    return fenceLaunch(launch, sandbox, signal, log)
  }
  proto[FENCE] = true
  return () => { proto.userLaunch = orig; delete proto[FENCE] }
}
