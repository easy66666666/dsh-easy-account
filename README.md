# dsh-easy-account — Easy 多租户执法套件

一个包装齐多租户执法链：账户 RBAC（用户/角色/资源点/路由闸/审批闸）、工作区隔离
（目录归属、数据面围栏、只读文件、终端围栏、自动化任务隔离、远程执行环境按人执法），
外加机器级写面收归、审批「总是允许」、Easy 设置中心与账户菜单。

- 包名：`@easy66666666/dsh-easy-account`；cordis 插件 id：`dsh-easy-account`
- npm：`https://www.npmjs.com/package/@easy66666666/dsh-easy-account`
- 仓库：`https://github.com/easy66666666/dsh-easy-account`

## 件清单

服务端半侧（`lib/features/<件>/`，由包根 `index.js` 按序装配）：

| 件 | 职责 | 开关 |
|---|---|---|
| rbac | 账户/角色/资源点、登录页、HTTP 路由闸、审批闸 | `DSH_EASY_ACCOUNT_APPROVAL` |
| workspace | 工作区注册表 + 身份桥（数据面围栏，含 ws 流面） | `EASY_WS_*` |
| workspace-files | 工作区只读文件端点（list/read/raw/highlight） | — |
| admin-lock | 机器级写面收归管理员 | `EASY_LOCK` |
| always-allow | 工具审批「总是允许」规则 | `EASY_AA` |
| schedule-fenced | 自动化任务按账户隔离 | `EASY_SF` |
| terminal-fenced | 用户终端工作区围栏 | `EASY_TF` |
| remote-machines | 远程执行主机按人执法 | `EASY_REMOTE` |

纯客户端件（只存在于合并 bundle，无服务端行为）：settings（Easy 设置中心）、
shell-menu（账户菜单）、ws-viewer（工作区文件预览）。

## 跨宿主版本的兼容口径（升级宿主时先看这节）

- **执行主机切换端点：两个命名空间同时执法**。该端点族在 dsh <=0.2.3-alpha.4 叫
  `environmentOption/*`，dsh >=0.3.0-alpha.1 起官方整体改名 `execHostOption/*`（包名
  `dsh-client-ui-environment`→`dsh-client-ui-exec-host`、Cordis 服务、RPC 端点、错误码同步
  改名，语义不变）。只认一个前缀会在换版后**静默失配 → 退化成放行**（不报错、不降级），所以
  `remote-machines/lib/policy.js` 的 `RPC_NAMESPACES` 与 `workspace/lib/gate.js` 的
  `REMOTE_HOST_NAMESPACES` 两处各列两个前缀（跨件不硬 import，各自声明，改动要同步）。
- **工具定义的执行主机字段**：`ToolDefinition.environment`（旧）/ `host`（新），取值集合
  `bound|explicit|independent` 不变。`defineTool` 只读具名属性、忽略未知键，所以贡献方工具插件
  对工具**双写**两个字段（实测 0.3.0-rc.1：双写产出 `host:'independent'` 且无多余键）。
- **响应整形钩子收到的是 envelope**：`registerRpcGate` 的 `onUnaryResult` 与桥的
  `onUnaryResult` 拿到的第三个参数是 `dispatchRpc` 的返回值 `{ok:true,value:{…}}`，不是裸
  `value`。过滤器按裸值取字段会**静默不过滤**（真机验出：主机菜单把全部已注册主机
  回显给非管理员）。写整形一律先 `result.ok === true ? result.value : null` 解包。
- **升宿主的顺序**：先放宽本仓全部 `engines.dsh` 与 dsh 系 peerDependencies 的上界并发版，
  再升宿主；反了会因版本校验拒绝激活，整套执法链不加载。profile 侧同步换 bundle 名
  （`@deepseek-ai/dsh-client-ui-environment` → `@deepseek-ai/dsh-client-ui-exec-host`），
  并把 dsh 系 bundle 与 dshmarket 一起升线（旧 dshmarket 的 peer 不含新 dsh-settings 会被拒）。
- 已核实跨版本不变的对接面（0.2.3-alpha.4 → 0.3.0-rc.1 实测）：`@deepseek-ai/dsh-api-gateway`
  的 `dispatchRpc`/`openWireStream` 签名零 diff、RPC envelope（`client-request`/`rpcId`）零
  diff、挂载的 6 个官方槽位仍在渲染、primitives 只增不减、`approval/request` waterfall
  不变、`TerminalController.userLaunch` 与 `sandbox.confine` 形状不变、webServer 路由的
  `auth:'anonymous'` 声明继续有效（新版另加 `deny`）。
- **新宿主端点普查口径**（升版后必做一次）：宿主 RPC 面的唯一
  真值是各包 `lib/typert.host.js` 里的 typert 描述符（`wire` 线名 + `codec.typeSymbol`）。
  普查方法：按 `typeSymbol` 落在 `dsh-session#SessionId` 上的线名，比对 `workspace/lib/gate.js`
  的 `ID_KEYS`；按路径语义线名比对 `PATH_KEYS`。0.3.0-rc.1 实测 56 个命名空间 326 个端点，
  会话键只有 `sessionId`/`agentId`/`workspaceFileScopeId` 三个在线名（全部已覆盖），外加
  `subagents/interruptByUser` 的 `childSessionId`——它是**子代理会话**，不出现在会话列表快照里，
  按硬键裁决会误伤「用户打断自己的子代理」，故走 `SOFT_ID_KEYS`：归属缓存认得出且属他人即拒，
  认不出交宿主裁决（取得他人子会话 id 的唯一途径 `subagents/list` 已按 `agentId` 执法）。
- 0.3.0 新增命名空间在本部署的注册实况（决定要不要执法）：`deviceHub`/`remoteConnection`/
  `desktopFiles`/`dynamicCordisRunner`/`subagents` 已注册；`cuaAccess`/`frameForwarding`/
  `liveshareShares` 未注册（无桌面会话、无中继），零暴露——**未注册不等于不执法**：请求闸在
  宿主注册表查询之前，将来宿主一旦注册这些端点，口径立即生效，不需要再改插件。
  **已落地的补闸**：
  - 进 admin-lock 的 `adminEndpoints`（逐个点名，同族只读放行以免误伤官方界面）：
    `remoteConnection/create`（生成远程登录链接）、`remoteConnection/decidePairing`（批准外部
    设备配对）、`deviceHub/requestLogout`（踢别的设备下线）、`cuaAccess/enablePersistentPtc`
    （常驻计算机操作授权）、`cuaAccess/setSystemInputBlocked`（屏蔽系统输入）、
    `cuaAccess/revoke`（吊销应用授权）。
  - 进 workspace 件的请求闸（点名端点规则，不改 `PATH_KEYS`）：`desktopFiles/open` 的
    `request.path` 是宿主绝对路径，必须落在本人工作区。线名 `path` 故意不进 `PATH_KEYS`
    ——它在附件、分页游标等语境里是相对会话根的相对路径，一律按工作区外拒绝会误伤合法请求。
  - `dynamicCordisRunner/*` 维持不锁——它是插件面板的运行基座，把关点在装卸环节（已归管理员）。
- **未注册命名空间的真机语义**：`cuaAccess/*` 这类未注册端点在 HTTP 载具上
  直接被宿主打成 `http-404`（RPC 注册表未命中即返回，`prepend` 闸拿不到那次调用）。
  所以本部署对它们是「零暴露」而非「我们拦住」；上面的点名补闸是**防御未来注册**——宿主升版
  或桌面会话起来之后无需再改插件，口径当场生效（裁决逻辑由 `easy-admin-lock/test/smoke-lock.cjs`
  断言，不依赖真机是否有桌面）。

## 装配语义

- `rbac` / `workspace` 是执法链根基：装配失败直接上抛（cordis 终止启动）——
  宁可起不来，不可半执法裸奔。
- 叶子件装配失败记日志继续（单个件失败不影响其余件运行）。
- 件间依赖全部套件内相对 import；rbac→workspace 归属探测走动态 `import()`
  避免模块初始化环（workspace 静态引 rbac，反向不能静态）。

## 客户端合并 bundle（lib/client.js）

【生成物，勿手改】。源头是 `lib/client-src/<件>.js`，`scripts/build-client.cjs` 只做两件事：
各件工厂包进 IIFE 实现顶层作用域隔离；合并 apply 按序调用各件、单件失败记日志继续。件代码零改写，件间协作只走宿主槽位（`easy-settings.tab`、`easy-workspace.tab` 等），零跨件私有协议。

改客户端行为：改 `lib/client-src/<件>.js` 后 `node scripts/build-client.cjs` 重新生成。

## 对包外的稳定契约（软探测）

其他插件可以动态 `import('@easy66666666/dsh-easy-account')` 软探测（带 fail-soft）拿：
`rbac`、`registry`、`callerIsAdmin`、`currentCallerUser`、`onUnaryObserved`、
`registerRpcGate`。探测方一律按**契约形状**校验（有 `rbac.userFrom` 才算命中），
避免误命中同名包。

## 冒烟

```
npm test   # node --test：包元信息 / 服务端 8 件 / 客户端 bundle / locale 结构断言
```

件级渲染回归不在这里：各件 client 的渲染行为由各自测试覆盖。

## 开发机特殊步骤

`terminal-fenced` 件要包宿主的 `TerminalController` 类，必须与 dsh 宿主加载同一
realpath（ESM 按 realpath 去重才是同一模块实例）。开发机跑一次
`bash scripts/dev-link-host.sh`；正式装机 pnpm store 去重天然满足，无需该脚本。
