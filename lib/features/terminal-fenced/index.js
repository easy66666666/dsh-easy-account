// easy-terminal-fenced：用户终端工作区围栏——服务端半侧（无 UI）。
//
// 在官方 TerminalController.userLaunch 外包一层 sandbox.confine：
// 用户终端全盘只读、仅当前会话工作目录（工作区）+ /tmp 可写。
// 管理员豁免：easy-workspace 在场时用其 callerIsAdmin()（当前请求者是 admin 就不套围栏）；
// easy-workspace 缺席或身份桥未装 → 无人豁免，全员围栏（fail-closed）。
// 关闭：EASY_TF=off。执法细节与依据见 lib/fence.js 头注。
// 套件内部件：name 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
import { TerminalController } from '@deepseek-ai/dsh-api-terminal-controller'
import { applyFence } from './lib/fence.js'
import * as workspaceMod from '../workspace/index.js'

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-terminal-fenced] ${message}`) }
  }
  if ((process.env.EASY_TF || 'enforce') === 'off') {
    log('easy-terminal-fenced: EASY_TF=off —— 终端围栏未启用')
    return
  }
  // 依赖在本套件内恒在（workspace=管理员豁免判定 callerIsAdmin），静态直连；
  // 保留原探针形状（Promise + shape 校验）仅为下游代码零改动。
  const wsProbe = Promise.resolve(typeof workspaceMod.callerIsAdmin === 'function' ? workspaceMod.callerIsAdmin : null)
  wsProbe.then(probe => {
    if (!probe) log('easy-terminal-fenced: 未检测到 easy-workspace，管理员豁免不可用（全员围栏）')
  })
  // 启动自检 fail-closed：形状不符直接抛，插件 fiber 失败，绝不半围栏放行。
  const dispose = applyFence(TerminalController, { log, isExempt: async () => !!(await wsProbe)?.() })
  ctx.effect(() => dispose)
  log('easy-terminal-fenced: 用户终端围栏已挂载（全盘只读 + 会话工作目录可写，管理员豁免）')
}
