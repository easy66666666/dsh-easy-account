// dsh-easy-account：Easy 多租户执法套件——服务端半侧聚合器。
//
// 一个包合并 8 个服务端件（按装配顺序）：
//   rbac（账户/角色/资源点 + HTTP 路由闸 + 审批闸）→ workspace（工作区注册表 +
//   身份桥/数据面围栏）→ workspace-files（只读文件端点）→ admin-lock（机器级
//   写面收归）→ always-allow（审批「总是允许」规则）→ schedule-fenced（自动化
//   任务按账户隔离）→ terminal-fenced（用户终端工作区围栏）→ remote-machines
//   （远程执行环境按人执法）。
// 纯客户端件（settings 设置中心 / shell-menu 账户菜单 / ws-viewer 文件预览）
// 没有服务端行为，只存在于合并 bundle lib/client.js。
//
// 装配语义：
// - rbac / workspace 是执法链根基：装配失败直接上抛（cordis 会终止启动）——
//   宁可起不来，不可半执法裸奔。
// - 叶子件失败记日志继续（单个件失败不影响其余件运行）。
// - 各件数据目录（~/.dsh/<feature>/）、HTTP 路径（/easy-*/api/*）、env 开关
//   由各件自行声明；插件 id 与 npm 包名统一。
//
// 对包外的稳定契约：cordis 服务 `dsh-easy-account`（由 apply 通过 ctx.provide 注册，
// 消费方 inject: ['dsh-easy-account'] 后用 ctx.get('dsh-easy-account') 取用，
// 不要 import 包路径绕过插件总线）；
// 同时保留 ESM 导出 rbac、registry、callerIsAdmin、currentCallerUser、
// onUnaryObserved、registerRpcGate 供同进程工具直接复用。
// 注：npm 包名与下面 cordis 导出的插件 id（export const name）保持一致；
// 插件 id 决定资源点命名空间、数据目录与槽位归属。
import { apply as applyRbac, rbac } from './lib/features/rbac/index.js'
import {
  apply as applyWorkspace, registry, callerIsAdmin, currentCallerUser,
  onUnaryObserved, registerRpcGate,
} from './lib/features/workspace/index.js'
import { apply as applyWorkspaceFiles } from './lib/features/workspace-files/index.js'
import { apply as applyAdminLock } from './lib/features/admin-lock/index.js'
import { apply as applyAlwaysAllow } from './lib/features/always-allow/index.js'
import { apply as applyScheduleFenced } from './lib/features/schedule-fenced/index.js'
import { apply as applyTerminalFenced } from './lib/features/terminal-fenced/index.js'
import { apply as applyRemoteMachines } from './lib/features/remote-machines/index.js'

export const name = 'dsh-easy-account'
// 各件 inject 的并集（cordis 只认包根这一份）：
// rbac/workspace-files/admin-lock/always-allow/remote-machines 要 webServer；
// workspace 数据面桥要 typertGateway，默认区补登记到官方账本要 workspaceRegistry，
// 上传同步读官方附件只读路径要 attachments。
// attachments 是上传同步的可选依赖，不写进 inject：用 ctx.get('attachments', false) 现取，
// 宿主未提供时只跳过同步，不让整个账号门禁连带装配失败。
export const inject = ['webServer', 'typertGateway', 'workspaceRegistry']

export { rbac, registry, callerIsAdmin, currentCallerUser, onUnaryObserved, registerRpcGate }

const FEATURES = [
  ['rbac', applyRbac, { core: true }],
  ['workspace', applyWorkspace, { core: true }],
  ['workspace-files', applyWorkspaceFiles, { core: false }],
  ['admin-lock', applyAdminLock, { core: false }],
  ['always-allow', applyAlwaysAllow, { core: false }],
  ['schedule-fenced', applyScheduleFenced, { core: false }],
  ['terminal-fenced', applyTerminalFenced, { core: false }],
  ['remote-machines', applyRemoteMachines, { core: false }],
]

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[dsh-easy-account] ${message}`) }
  }
  let mounted = 0
  for (const [label, fn, { core }] of FEATURES) {
    try {
      fn(ctx)
      mounted++
    } catch (e) {
      if (core) throw e
      log(`dsh-easy-account: 件「${label}」装配失败（其余件继续）：${e && e.stack || e}`)
    }
  }
  // cordis 服务契约：rbac 件是 core，装配失败已在上方抛出，到这里必然可用。
  // 服务名与包名/插件 id 统一，符合 dsh「自有服务加辨识度前缀/命名空间」规范。
  ctx.provide('dsh-easy-account', rbac)
  // workspace 件的只读权限判定同样经总线暴露，供其他插件软取复用
  // （ctx.get('easy-workspace', false)：rootsForUser / canAccessCwd / workspaceForPath），
  // 不要求消费方硬 import 本包内部实现。
  ctx.provide('easy-workspace', registry)
  log(`dsh-easy-account 已装配：${mounted}/${FEATURES.length} 件，已提供 dsh-easy-account / easy-workspace 服务`)
}
