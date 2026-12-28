// easy-admin-lock 判定内核：纯函数，不碰 cordis / rbac，可单测。
//
// 要解决的问题：dsh 的数据面（typert RPC）是单机软件口径——凡是登录进来的浏览器
// 连接，都能写机器级配置：settings 命名空间（含权限预设默认值 defaultPreset、
// 模型网关 baseURL、bash 沙箱参数）、插件装卸、凭据、MCP 注册、目录选择器……
// 权限下拉里的「完全权限」只是其中最扎眼的一个：它能跳过沙箱，而同机所有账户
// 共用一个 OS 用户，沙箱一撤就等于整台机器。
//
// 口径：读放行、写归管理员。
//   - settings 写操作：只允许「用户自己的界面偏好」那几个 ns，其余一律管理员；
//     新出现的 ns 默认管理员（fail-closed，宁拦不漏）。
//   - 机器级危险端点（插件装卸/启停、凭据写面、MCP probe/restart、平台账号面）：
//     仅管理员——逐个点名，不封整前缀：官方 UI 加载期普通用户必调的只读方法
//     （credentials/describe、pluginManager/listPlugins…）一旦误伤，页面直接打挂。
//   - 斜杠命令：/permission 只允许在「普通用户可用权限档」内切换。
//   - 权限档目录（permissionPresets/catalog）：非管理员只看到可用档。
// 管理员不受限（保留完全权限作为运维手段）。

export const DEFAULTS = {
  // 非管理员可用的权限预设档（预设 key，见 dsh docs/subsystems/permission-presets.zh.md）
  presets: ['read-only', 'workspace-write'],
  // 非管理员可写的 settings 命名空间：只有本人界面偏好，其余皆机器级
  userNs: [
    'ui-theme', 'locale', 'ui-chat', 'ui-conversation',
    'ui-settings', 'ui-settings-general', 'ui-settings-account',
  ],
  // 仅管理员的端点前缀（命中即拦，不看参数）——名字取自 dsh-api-remotes 的真实端点表。
  // 注意：官方 UI 加载期普通用户也要调的只读方法（credentials/describe、
  // pluginManager/listPlugins、mcpManager/watch 等）绝不能整前缀封——2026-12-03 现网
  // credentials/ 整前缀拦截把普通用户页面打进重载循环。写面/危险面逐个点名进
  // adminEndpoints，宁可啰嗦，不可误伤。
  adminOnly: [
    'account/',                 // 官方 DeepSeek 平台账号面（getState/startSignIn/watch…）：
                                // 本部署模型走内网网关，普通用户没有绑定平台账号的理由。
                                // 界面入口本来已被 easy-shell-menu 顶掉，这里关的是 RPC 后门。
    'dsh-easy-genimage/',       // 图片生成面板远程方法（含 config/submit/文件读取），管理员专属
    'dsh-easy-genvideo/',       // 视频生成面板远程方法（含 config/submit/文件读取），管理员专属
  ],
  // 仅管理员的工具（host 工具执行面，tools/execute 瀑布判定；名字为插件 defineTool 的精确 name）
  adminTools: [
    'easy_image_generate',
    'easy_video_generate',
    'easy_video_status',
    'easy_video_cancel',
    'easy_video_extract_frame',
  ],
  // 仅管理员的单个端点（同族其他方法是只读，放行）
  adminEndpoints: [
    'pluginMarket/setIndexes',      // 插件源指向（listIndexes/search 等只读放行）
    'permissionPresets/set',        // /permission 命令已限可用档，这里堵住直接调 RPC 切「完全权限」的后门
    'agentPresets/select',          // 切换全局 agent 预设
    'credentials/set',              // 凭据写面（describe 是 UI 加载期只读探测，放行）
    'credentials/unset',
    // 插件装卸/启停 = 宿主任意代码执行面（listPlugins/listBundles/registries/
    // listVersions*/readBundleDetail 等只读方法放行——设置页普通用户要看插件列表）
    'pluginManager/installBundle',
    'pluginManager/cancelInstall',
    'pluginManager/waitForInstall',
    'pluginManager/inspect',
    'pluginManager/removeBundle',
    'pluginManager/updateBundle',
    'pluginManager/setBundleEnabled',
    'pluginManager/setPluginEnabled',
    'pluginManager/setVersionExemption',
    // MCP：probe/restart 会拉起 server 进程；watch 是状态流（设置页要订阅），放行
    'mcpManager/probe',
    'mcpManager/restart',
    // 设备与远程接入面（dsh >=0.3.0-alpha.1 新增 deviceHub/remoteConnection 命名空间）：
    // create 生成远程登录链接、decidePairing 批准外部设备的配对请求——两者都是把这台
    // 机器的会话入口交给浏览器之外，普通账户没有正当理由使用；requestLogout 能把别人
    // 的设备踢下线（可用性面）。同族只读探测（status/pairingRequests/list/presence）
    // 是官方界面加载期要调的，放行。
    'remoteConnection/create',
    'remoteConnection/decidePairing',
    'deviceHub/requestLogout',
    // 计算机操作（CUA）的系统级授权面（dsh >=0.3.0-alpha.1 新增，桌面宿主才注册）：
    // 常驻控制授权、屏蔽系统输入、吊销应用授权都是机器级（一改就影响这台机器上所有人
    // 的输入与授权账）。只读探测（systemStatus/applications/previewAvailable/
    // animationsAvailable）与用户自己会话内的应用图标放行——官方界面加载期要调。
    'cuaAccess/enablePersistentPtc',
    'cuaAccess/setSystemInputBlocked',
    'cuaAccess/revoke',
  ],
  // dynamicCordisRunner/* 不锁：它不是「管理面」而是插件面板的运行基座（插件注册的
  // host-half 由安装环节把关，装卸已归管理员）；整面封锁会废掉所有插件面板（含官方
  // dockkit 面板）。inventory/getClientCode 等是面板加载路径，普通用户页面必调。
  // directoryPicker/* 不归本插件：那是「路径归属」问题（判据在工作区归属表），
  // 由 easy-workspace 围栏裁决——普通用户可浏览/新建自己工作区内的目录，越界拒。
  // 需要收管的斜杠命令（首词精确匹配）
  commands: ['/permission'],
}

// settings 的写面（describe 是读面，不在此列）
export const SETTINGS_WRITE = new Set([
  'settings/mutate', 'settings/update', 'settings/replace', 'settings/openSettingsDocument',
])

function csvList(raw, fallback) {
  if (typeof raw !== 'string' || !raw.trim()) return fallback.slice()
  return raw.split(',').map(s => s.trim()).filter(Boolean)
}

/**
 * 环境变量装配（部署事实，不进仓）：
 *   EASY_LOCK_PRESETS   普通用户可用权限档
 *   EASY_LOCK_USER_NS   普通用户可写的 settings 命名空间
 *   EASY_LOCK_DENY      追加的仅管理员端点前缀
 *   EASY_LOCK_CMDS      收管的斜杠命令
 */
export function configFromEnv(env = process.env) {
  return {
    presets: csvList(env.EASY_LOCK_PRESETS, DEFAULTS.presets),
    userNs: csvList(env.EASY_LOCK_USER_NS, DEFAULTS.userNs),
    adminOnly: DEFAULTS.adminOnly.concat(csvList(env.EASY_LOCK_DENY, [])),
    adminTools: DEFAULTS.adminTools.slice(),
    adminEndpoints: DEFAULTS.adminEndpoints.slice(),
    commands: csvList(env.EASY_LOCK_CMDS, DEFAULTS.commands),
  }
}

function firstToken(line) {
  return String(line || '').trim().split(/\s+/)[0] || ''
}

/**
 * 这条 RPC 是否该拦。
 * ctx: { admin:boolean } → null 放行 | { code, message, reason } 拦截理由。
 */
export function decide(endpoint, payload, who, cfg) {
  if (who && who.admin) return null
  const args = (payload && payload.args) || {}

  if (SETTINGS_WRITE.has(endpoint)) {
    const ns = String(args.ns || '')
    if (cfg.userNs.includes(ns)) return null
    return {
      code: 'easy-admin-lock/settings-locked',
      message: `设置项「${ns || '?'}」属于机器级配置，只有管理员能改`,
      reason: `settings 写面 ns=${ns || '(空)'}`,
    }
  }

  const hitPrefix = cfg.adminOnly.find(p => endpoint.startsWith(p))
  if (hitPrefix) {
    return {
      code: 'easy-admin-lock/admin-only',
      message: '该操作属于机器级管理，只有管理员能做',
      reason: `端点前缀 ${hitPrefix}`,
    }
  }
  if (cfg.adminEndpoints && cfg.adminEndpoints.includes(endpoint)) {
    return {
      code: 'easy-admin-lock/admin-only',
      message: '该操作属于机器级管理，只有管理员能做',
      reason: `端点 ${endpoint}`,
    }
  }

  if (endpoint === 'commands/execute' && cfg.commands.length) {
    const line = typeof args.line === 'string' ? args.line
      : typeof args.command === 'string' ? args.command : ''
    const cmd = firstToken(line)
    if (cmd && cfg.commands.includes(cmd)) {
      // /permission 允许在可用档之间切换；越档（如 danger-full-access）拦下
      if (cmd === '/permission') {
        const target = line.trim().split(/\s+/)[1] || ''
        if (target && cfg.presets.includes(target)) return null
        return {
          code: 'easy-admin-lock/preset-locked',
          message: `权限档「${target || '?'}」不开放，可用档：${cfg.presets.join(' / ')}`,
          reason: `/permission ${target || '(空)'}`,
        }
      }
      return {
        code: 'easy-admin-lock/command-locked',
        message: '该命令只有管理员能执行',
        reason: `命令 ${cmd}`,
      }
    }
  }

  return null
}

/** host 工具执行面（tools/execute）是否仅管理员；ctx: { admin:boolean } → null 放行 | 拒绝理由。 */
export function decideTool(toolName, who, cfg) {
  if (who && who.admin) return null
  const name = String(toolName || '')
  if (!cfg.adminTools || !cfg.adminTools.includes(name)) return null
  return {
    code: 'easy-admin-lock/admin-only-tool',
    message: '该工具属于管理员功能，只有管理员能调用',
    reason: `工具 ${name}`,
  }
}

/**
 * 权限档目录整形：非管理员只看到可用档（下拉里根本不出「完全权限」）。
 * result 是网关的 {ok,value} 信封；形状不符原样返回。
 */
export function filterCatalog(result, cfg) {
  const v = result && result.ok === true ? result.value : null
  if (!v || !Array.isArray(v.options)) return result
  const keep = list => list.filter(o => o && cfg.presets.includes(o.value))
  const options = keep(v.options)
  const defaultOptions = Array.isArray(v.defaultOptions) ? keep(v.defaultOptions) : options
  // 目录里没有当前默认档时（管理员把默认设成了不开放档），回报首个可用档
  const defaultPreset = cfg.presets.includes(v.defaultPreset) ? v.defaultPreset
    : (options[0] && options[0].value) || v.defaultPreset
  if (options.length === v.options.length
    && defaultOptions.length === (v.defaultOptions || []).length
    && defaultPreset === v.defaultPreset) return result
  return { ...result, value: { ...v, options, defaultOptions, defaultPreset } }
}

/** plugin_manager 工具的只读动作（与审批闸同口径），其余写动作归管理员。 */
export const PLUGIN_MANAGER_READ_ACTIONS = new Set([
  'list_plugins', 'list_bundles', 'list_version_exemptions',
])

/**
 * 官方 tools/pre-execute 前置闸判定：在工具真正执行前按会话属主实时角色裁决。
 * call: { name, args, preset }——preset 取官方 permissionPresets.current(session)，
 * 由官方 derive 合并会话覆写与全局默认，认不出时传 null（放行）。
 * who: { admin:boolean } → null 放行 | { code, message, reason } 拒绝。
 */
export function decidePreExec(call, who, cfg) {
  if (who && who.admin) return null
  const name = String((call && call.name) || '')
  const args = (call && call.args) || {}
  if (name === 'plugin_manager') {
    const action = String(args.action || '')
    if (action && !PLUGIN_MANAGER_READ_ACTIONS.has(action)) {
      // 审批闸只挂在审批弹窗上；approval=never 的老会话不弹窗，必须前置拦工具。
      return {
        code: 'easy-admin-lock/admin-only-tool',
        message: '插件装卸属于机器级管理，只有管理员能做',
        reason: `plugin_manager:${action}`,
      }
    }
  }
  const preset = call && call.preset
  if (preset && !cfg.presets.includes(preset)) {
    // 覆盖存量 danger-full-access 老会话：降权不回收官方会话权限档，
    // 因此每次工具执行前按实时角色复核，非管理员一律不放行越档会话。
    return {
      code: 'easy-admin-lock/preset-locked',
      message: `当前会话权限档「${preset}」不开放给普通用户，请切换到：${cfg.presets.join(' / ')}`,
      reason: `preset:${preset}`,
    }
  }
  return null
}
