// easy-workspace：工作区（目录）绑定账户——服务端半侧。
//
// 对外契约：
// 1. 同进程其他插件：`import { registry, callerIsAdmin } from 'easy-workspace'`
//    - registry.rootsForUser(user)      该用户可访问的工作区根集合（管理员 null=不受限）
//    - registry.canAccessCwd(user, cwd) 会话/终端 cwd 是否允许
//    - registry.workspaceForPath(p)     路径 → 归属工作区行
//    - callerIsAdmin()                  当前 RPC 调用链是否管理员（终端围栏豁免用）
// 2. 浏览器：
//    - GET    /easy-workspace/api/list   我的工作区（自动补开本人默认区；admin 得全量，含 me 字段）
//    - POST   /easy-workspace/api/create {name, ownerUsername?}  人人可建；路径由注册表生成，
//      普通用户恒落自己命名空间（ownerUsername 指定他人需 easy-workspace.manage 写权限）
//    - DELETE /easy-workspace/api/:id    {confirmName}   本人或 admin；只摘登记不删目录；默认区删不掉
//    - GET    /easy-workspace/api/usage/:id  目录存储占用（du 扫描，TTL 缓存，本人或 admin）
//    默认工作区随账户自动开通（root/<user>/ 整个命名空间），不需要谁"创建"。
// 身份完全走 rbac 件的会话 cookie 与角色判定；本件不碰认证、不存账号。
import { rbac } from '../rbac/index.js'
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { WorkspaceRegistry } from './lib/registry.js'
import { installBridge, currentCaller } from './lib/bridge.js'
import { createPolicy } from './lib/gate.js'
import { installUploadSync } from './lib/upload-sync.js'
import { pathToIdMap, workspaceRowsFromLedger } from './lib/ledger.js'

// 套件内部件：name/inject 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
export const inject = ['webServer', 'typertGateway', 'workspaceRegistry']

// 单例：其他插件 import 即用；apply 前访问会抛（同 dsh-easy-account 口径）。
export const registry = new (class {
  get _r() {
    if (!this.__r) throw new Error('easy-workspace 未挂载（bundle 未启用？）')
    return this.__r
  }
  listAll() { return this._r.listAll() }
  listForUser(u) { return this._r.listForUser(u) }
  rootsForUser(u) { return this._r.rootsForUser(u) }
  canAccessCwd(u, cwd) { return this._r.canAccessCwd(u, cwd) }
  workspaceForPath(p) { return this._r.workspaceForPath(p) }
  // 归属反查（会话/路径 → 属主）：easy-always-allow 的喂养与裁决依赖它；
  // 代理白名单漏转发过（2026-12-29 修），运行时 typeof 为 undefined 静默走兜底。
  ownerForPath(p) { return this._r.ownerForPath(p) }
  getById(id) { return this._r.getById(id) }
})()

/**
 * 当前 RPC 调用链里的登录用户（无则 null）。供同进程插件做身份归属
 * （如 easy-always-allow 记「谁建的会话」）。只认桥认得出的调用。
 */
export function currentCallerUser() {
  try {
    const caller = currentCaller()
    return (caller && caller.user) || null
  } catch {
    return null
  }
}

/**
 * unary RPC 只读观察位（endpoint, payload, result, caller）→ 解绑函数。
 * easy-always-allow 用它喂养「会话 → 属主」映射；观察者异常不影响执法链。
 */
export { onUnaryObserved } from './lib/bridge.js'

/**
 * 同进程执法闸注册位：`registerRpcGate({ onUnary, onUnaryResult })` → 解绑函数。
 * - onUnary(endpoint, payload, caller) → {deny:{code,message}} | null 拦 RPC；
 *   闸自身抛异常按拒绝处理（fail-closed）。
 * - onUnaryResult(endpoint, payload, result, caller) → result 收窄响应可见内容。
 * 借用本桥已解析好的调用者身份（dsh-easy-account 会话），peer 插件无需自己包网关
 * 或解析 cookie（easy-admin-lock 的机器级写面闸就走这里）。
 */
export { registerRpcGate } from './lib/bridge.js'

/**
 * 当前 RPC 调用链里的调用者是否管理员（供同进程插件做豁免判定，如 easy-terminal-fenced）。
 * 认不出身份（非浏览器调用/桥未装/rbac 未挂）一律 false——fail-closed，宁可多管不可漏管。
 */
export function callerIsAdmin() {
  try {
    const caller = currentCaller()
    return !!(caller && caller.user && rbac.isAdmin(caller.user))
  } catch {
    return false
  }
}

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-workspace] ${message}`) }
  }

  const [file, root] = WorkspaceRegistry.defaults()
  const reg = new WorkspaceRegistry(file, root)
  reg.isAdmin = user => rbac.isAdmin(user)
  registry.__r = reg

  // 官方账本文件（workspace/follow 流的真相源；v3 environments[].resources[0] 即主目录）：
  // 只读、mtime 缓存。ctx.uiWorkspace.startSession(workspaceId) 要的是 dsh 原生 id。
  const dshLedgerFile = process.env.EASY_WS_LEDGER ||
    path.join(process.env.HOME || process.env.USERPROFILE || '.', '.dsh', 'storages', 'workspace.json')
  let dshIdsCache = { mtimeMs: -1, map: new Map() }
  function readDshWorkspaceIds() {
    try {
      const st = fs.statSync(dshLedgerFile)
      if (dshIdsCache.mtimeMs === st.mtimeMs) return dshIdsCache.map
      const map = new Map()
      for (const [p, id] of pathToIdMap(JSON.parse(fs.readFileSync(dshLedgerFile, 'utf8')))) {
        map.set(path.posix.normalize(p), id)
      }
      dshIdsCache = { mtimeMs: st.mtimeMs, map }
      return map
    } catch {
      return dshIdsCache.map // 账本读不到就全部注 null，前端退化为提示
    }
  }

  ctx.effect(() => rbac.registerPoints('easy-workspace', [
    { code: 'easy-workspace.manage', name: '工作区管理', description: '以管理员身份代他人创建 / 删除工作区' },
  ]))
  const detach = rbac.onUserDeleted(id => reg.dropUser(id))
  ctx.effect(() => () => detach())
  // 把本插件账本的工作区同步登记进 dsh 官方账本（~/.dsh/storages/workspace.json）：
  // 官方 create 对同一规范路径幂等（重复返回已有实体、不改标题），best-effort 不影响主流程。
  // 已存在同主目录的官方工作区时跳过，避免迁移后建出两条同目录的工作区。
  function syncOfficial(row) {
    if (!row || !ctx.workspaceRegistry || typeof ctx.workspaceRegistry.create !== 'function') return
    if (readDshWorkspaceIds().has(path.posix.normalize(row.path))) return
    Promise.resolve(ctx.workspaceRegistry.create(row.path, row.name))
      .then((entity) => {
        // 官方 create 对同路径幂等且不改标题：只把存量「home」标题对齐到账号名，
        // 用户自己改过的标题不动。
        if (entity && entity.title === 'home' && typeof entity.setTitle === 'function') {
          return entity.setTitle(row.name)
        }
      })
      .catch(e => log(`easy-workspace: 登记到 dsh 工作区账本失败（${row.path}）：${e && e.message || e}`))
  }

  // 新建账户实时开通默认工作区（目录 + 登记 + 官方账本），不等下一次查询或重启。
  const detachCreated = rbac.onUserCreated(user => {
    try {
      const row = reg.ensureHome(user)
      if (row) {
        syncOfficial(row)
        log(`easy-workspace: 新账户 ${user.username} 默认工作区已开通 ${row.path}`)
      }
    } catch (e) { log(`easy-workspace: 新账户默认工作区开通失败（${user && user.username}）：${e && e.message || e}`) }
  })
  ctx.effect(() => () => detachCreated())

  // 存量默认区主目录迁移（2026-12-28，一次性幂等）：老版本每个用户的默认工作区主目录
  // 是姓名根 root/<user>，用户文件已整体移入 root/<user>/main。走官方 environments.setResources
  // 把主目录（resources[0]）改到 main，保留其余目录；用户自己设过主目录的不会命中。
  // 必须在存量补开 syncOfficial 之前跑完，否则会把 main 重复登记成第二条官方工作区。
  async function migrateOfficialMain() {
    const environments = ctx.workspaceRegistry && ctx.workspaceRegistry.environments
    if (!environments || typeof environments.setResources !== 'function') return
    let doc
    try { doc = JSON.parse(fs.readFileSync(dshLedgerFile, 'utf8')) } catch { return }
    const envs = doc && doc.tables && doc.tables.environments
    if (!envs) return
    for (const [id, env] of Object.entries(envs)) {
      const resources = Array.isArray(env && env.resources) ? env.resources : []
      const first = resources[0] && resources[0].path
      if (typeof first !== 'string' || !first.startsWith(root + '/')) continue
      const parts = first.slice(root.length + 1).split('/')
      if (parts.length !== 1 || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(parts[0])) continue
      const main = path.join(root, parts[0], 'main')
      try { if (!fs.statSync(main).isDirectory()) continue } catch { continue }
      try {
        await environments.setResources(id, [{ kind: 'dir', path: main }, ...resources.slice(1)])
        log(`easy-workspace: 官方默认区主目录已迁移 ${first} → ${main}`)
      } catch (e) { log(`easy-workspace: 官方主目录迁移失败（${main}）：${e && e.message || e}`) }
    }
  }

  // 存量账户补开默认工作区（有一个账户就有一个工作区）；新账户走上面的创建事件实时开通，
  // listForUser 仍保留惰性兜底（比如建号回调时目录创建失败的场景）。
  // 先完成官方主目录迁移，再补登记，避免重复建官方工作区。
  Promise.resolve().then(migrateOfficialMain).then(() => {
    try {
      for (const u of rbac._listUsers()) {
        const row = reg.ensureHome(u)
        if (row) syncOfficial(row)
      }
    } catch (e) { log(`easy-workspace: 存量账户默认工作区补开失败：${e && e.message || e}`) }
  }).catch(e => log(`easy-workspace: 存量默认区迁移异常：${e && e.message || e}`))

  // ---- HTTP ----
  const json = (res, code, body) => {
    const buf = Buffer.from(JSON.stringify(body))
    res.writeHead(code, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      'cache-control': 'no-store',
    })
    res.end(buf)
  }
  const readJson = async req => {
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > 64 * 1024) throw new Error('body too large')
      chunks.push(chunk)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  }

  // auth:'anonymous'：dsh >=0.2.3-alpha 起 webServer 路由默认准入要求机器票；本插件的
  // API 在 handler 内用 dsh-easy-account-session 身份自行执法，须对未持票客户端可达。旧宿主忽略该字段。
  const route = ctx.webServer.register({
    kind: 'prefix',
    path: '/easy-workspace/api',
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        await api(req, res)
      } catch (e) {
        log(`easy-workspace api error: ${e && e.stack || e}`)
        if (!res.headersSent) json(res, 400, { error: String(e && e.message || e) })
      }
    },
  })
  ctx.effect(() => () => route())

  // ---- 存储占用：du -sk 子进程 + 30s TTL 缓存（大目录扫描贵，卡片点开才查） ----
  const USAGE_TTL_MS = 30000
  const usageCache = new Map()
  function duBytes(dir) {
    return new Promise((resolve, reject) => {
      const p = spawn('du', ['-sk', '--', dir])
      let out = ''
      let err = ''
      p.stdout.on('data', (d) => { out += d })
      p.stderr.on('data', (d) => { err += d })
      p.on('error', reject)
      p.on('close', (code) => {
        const kb = Number.parseInt(out.split('\t')[0], 10)
        if (Number.isFinite(kb)) resolve(kb * 1024)
        else reject(new Error(err || 'du exit ' + code))
      })
    })
  }
  async function usageOf(row) {
    const hit = usageCache.get(row.id)
    const now = Date.now()
    if (hit && now - hit.at < USAGE_TTL_MS) return { id: row.id, bytes: hit.bytes, cached: true }
    try {
      const bytes = await duBytes(row.path)
      usageCache.set(row.id, { at: now, bytes })
      return { id: row.id, bytes, cached: false }
    } catch (e) {
      if (hit) return { id: row.id, bytes: hit.bytes, cached: true, stale: true }
      return { id: row.id, bytes: null, error: String((e && e.message) || e) }
    }
  }

  async function api(req, res) {
    const user = rbac.userFrom(req)
    if (!user) return json(res, 401, { error: '未登录' })
    const path = new URL(req.url, 'http://x').pathname
    const seg = path.slice('/easy-workspace/api'.length).split('/').filter(Boolean)
    const method = req.method || 'GET'
    const isAdmin = rbac.isAdmin(user)

    if (method === 'GET' && seg[0] === 'list') {
      const dshIds = readDshWorkspaceIds()
      const annotate = (rows) => rows.map((r) => ({ ...r, dshWorkspaceId: dshIds.get(r.path) || null }))
      const list = isAdmin ? annotate(reg.listAll()) : annotate(reg.listForUser(user))
      // 兜底补登记仅限默认工作区：新账户惰性开通时确保进官方账本，消除「未登记 dsh」。
      // 普通工作区由 create / 官方 UI 新建镜像同步；左侧删除后不能被这里复活，
      // 否则用户删了工作区却会在下次打开设置页时又看见它。
      for (const r of list) {
        if (r.dshWorkspaceId == null && reg.isDefaultWorkspace(r.path)) syncOfficial(r)
      }
      return json(res, 200, {
        root,
        isAdmin,
        canCreate: true, // 人人可建：路径由注册表生成，普通用户恒落自己命名空间（registry.create）
        me: { id: user.id, username: user.username },
        workspaces: list,
      })
    }
    if (method === 'POST' && seg[0] === 'create') {
      const body = await readJson(req)
      let owner = user
      if (body.ownerUsername && body.ownerUsername !== user.username) {
        if (!rbac.can(user, 'easy-workspace.manage', 'write')) return json(res, 403, { error: '需要 easy-workspace.manage 写权限' })
        const target = rbac._listUsers().find(u => u.username === body.ownerUsername)
        if (!target) return json(res, 404, { error: `用户不存在：${body.ownerUsername}` })
        owner = { id: target.id, username: target.username }
      }
      const out = reg.create(owner, body.name)
      if (!out.error) syncOfficial(out)
      return json(res, out.error ? 400 : 200, out)
    }
    if (method === 'GET' && seg[0] === 'usage') {
      const m = String(seg[1] || '').match(/^(\d+)$/)
      if (!m) return json(res, 400, { error: 'bad id' })
      const row = reg.listAll().find((r) => r.id === Number(m[1]))
      if (!row) return json(res, 404, { error: '工作区不存在' })
      if (!isAdmin && row.ownerId !== user.id) return json(res, 403, { error: '不是你的工作区' })
      return json(res, 200, await usageOf(row))
    }
    const del = String(seg[0] || '').match(/^(\d+)$/)
    if (method === 'DELETE' && del) {
      const body = await readJson(req).catch(() => ({}))
      const row = reg.listAll().find(r => r.id === Number(del[1]))
      if (!row) return json(res, 404, { error: '工作区不存在' })
      if (!isAdmin && row.ownerId !== user.id) return json(res, 403, { error: '不是你的工作区' })
      if (String(body.confirmName || '') !== row.name) return json(res, 400, { error: '确认名与工作区名不一致' })
      const out = reg.remove(user, row.id)
      return json(res, out.error ? 400 : 200, out)
    }
    json(res, 404, { error: 'not found' })
  }

  // ---- 身份桥 + 数据面围栏（RPC 可见性/准入）。mode: off | observe | enforce。
  // 上线口径：先 observe 跑一段看 dsh 日志里 observe 行的真实参数，确认无误伤后 EASY_WS_MODE=enforce。
  const mode = process.env.EASY_WS_MODE || 'observe'
  if (mode === 'off') {
    log('easy-workspace: EASY_WS_MODE=off —— 数据面围栏未启用（仅目录管理页可用）')
  } else {
    // 官方账本文件（workspace/follow 流的真相源）：冷缓存补账只读它，
    // 不绕 gateway（插件侧代订流要造 peer 上下文，不值当）。
    const ledgerFile = process.env.EASY_WS_LEDGER ||
      path.join(process.env.HOME || process.env.USERPROFILE || '.', '.dsh', 'storages', 'workspace.json')
    // 官方账本 environmentId → resources 缓存（mtime）；供多目录写面裁决环境归属。
    let envMapCache = { mtimeMs: -1, map: new Map() }
    function readEnvironmentMap() {
      try {
        const st = fs.statSync(dshLedgerFile)
        if (envMapCache.mtimeMs === st.mtimeMs) return envMapCache.map
        const doc = JSON.parse(fs.readFileSync(dshLedgerFile, 'utf8'))
        const map = new Map()
        for (const [id, env] of Object.entries((doc && doc.tables && doc.tables.environments) || {})) {
          map.set(id, Array.isArray(env && env.resources) ? env.resources : [])
        }
        envMapCache = { mtimeMs: st.mtimeMs, map }
        return map
      } catch { return envMapCache.map }
    }
    const policy = createPolicy({
      registry: reg,
      mode,
      log,
      hooks: {
        // 0.4 多目录：核对 environmentId 归属，禁止改别人工作空间的目录列表（fail-closed）。
        environmentAllowed: (caller, envId, roots) => {
          const resources = readEnvironmentMap().get(envId)
          if (!resources || !resources.length) return false
          return resources.every(r => {
            const p = r && r.path
            if (typeof p !== 'string' || !p.startsWith('/')) return false
            const abs = path.normalize(p)
            return roots.some(root => abs === root || abs.startsWith(root + '/'))
          })
        },
        // 官方 UI（左侧目录树）写面 ↔ 注册表同步——「两本账合一」（2026-12-03 用户口径）：
        // 左侧新建的设置页也可见；左侧删的设置页也消失（只摘账，磁盘目录一律不动）；
        // 改名同步。闸保证只在官方响应成功后调用（失败不留幽灵行）。
        onWorkspaceWriteResult: (endpoint, caller, info) => {
          if (endpoint === 'workspace/create') {
            if (!info.dir) return
            const row = reg.mirrorOfficial(caller.user, info.dir, info.title)
            log(row
              ? `mirror: UI 新建工作区已登记 ${row.path}（user=${caller.user.username}）`
              : `mirror: UI 新建工作区 ${info.dir} 越界或不合法，未登记`)
            return
          }
          if (endpoint === 'workspace/delete') {
            const r = reg.dropByPath(caller.user, info.path)
            if (!r) log(`mirror: UI 删除的工作区 ${info.path} 本就无账可摘`)
            else if (r.error) log(`mirror: ${info.path} 摘账被拒：${r.error}`)
            else log(`mirror: UI 删除工作区已摘账 ${info.path}（磁盘目录保留）`)
            return
          }
          const row = reg.renameByPath(info.path, info.title)
          if (row) log(`mirror: UI 改名已同步 ${info.path} → ${row.name}`)
        },
        // 冷缓存补账（dsh 刚重启/页面直达时 workspaceId 解析不出来的兜底）。
        refillWorkspaceAccount: () => {
          const doc = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'))
          for (const r of workspaceRowsFromLedger(doc)) {
            policy.rememberWorkspace({ workspaceId: r.id, path: r.path })
          }
          return true
        },
      },
    })
    // WS 升级闸默认开：dsh 的 WS 面只有机器级认证（启动 token 换的 dsh-auth cookie），
    // 而桥的闸是「身份未知 → 跳过执法」，所以闸一关这条载具上所有执法都不生效。
    // 显式关（EASY_WS_WSGATE=0）只应出现在排障现场，故留一条响一点的日志。
    const wsGate = process.env.EASY_WS_WSGATE !== '0'
    const bridge = installBridge(ctx, policy, {
      userFrom: req => { try { return rbac.userFrom(req) } catch { return null } },
      wsGate,
      log,
    })
    ctx.effect(() => () => bridge.dispose())
    // 聊天上传成功后自动复制一份到会话所属工作区的 uploads/（官方附件不动，仅副本）。
    const detachUploadSync = installUploadSync(ctx, {
      reg,
      policy,
      ledgerFile,
      userFrom: req => { try { return rbac.userFrom(req) } catch { return null } },
      log,
    })
    ctx.effect(() => () => detachUploadSync())
    log(`easy-workspace: 数据面围栏 mode=${mode} wsGate=${bridge.wsPatched ? 'on' : 'off'}`)
    if (!bridge.wsPatched) {
      log('easy-workspace: ⚠ WS 升级闸未挂载——/api/remote.mux 上的流 RPC 不做账户裁决（只认机器票），'
        + '按工作区归属的过滤全部不生效。非排障场景请去掉 EASY_WS_WSGATE=0')
    }
  }

  log(`easy-workspace 已挂载：root=${root} db=${file}`)
}
