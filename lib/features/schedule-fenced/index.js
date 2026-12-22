// easy-schedule-fenced：自动化任务（schedule）按账户隔离——服务端半侧，无 UI。
//
// 背景（2026-12-03 源码+现网双实锤）：官方 dsh-schedule 是整机共享的一张任务表，
// 无归属概念——任何登录账户能看到全机任务（含提示词全文），还能编辑/删除别人的。
// 本插件不碰官方存储，只在数据面补「归属」这一层账：
//   create 成功 → 记 creator（浏览器链路才有身份；agent 进程内建的靠目标收养）；
//   list/catalog → 响应整形，只回本人任务（管理员全量）；
//   view/history/run/edit → 非 owner 拒；deleteInactive（全机清扫）→ 仅管理员；
//   create/edit 的目标（会话/目录）→ 必须是本人可见会话、本人工作区目录。
// 执法不自己包网关：向 easy-workspace 的身份桥注册 peer 闸（registerRpcGate），
// 与 easy-admin-lock 同款接法。闸自身抛异常按拒绝处理（桥的 fail-closed 语义）。
//
// 模式：EASY_SF=off|observe|enforce（默认 enforce）。
// 存储：EASY_SF_DB || ~/.dsh/easy-schedule-fenced/owners.json（归属账本，插件自己的账）。
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { OwnerLedger } from './lib/ledger.js'
import { createScheduleGate } from './lib/gate.js'

// 套件内部件：name 由 dsh-easy-account 顶层聚合声明（见包根 index.js）。
// 依赖在本套件内恒在（workspace=身份桥+工作区归属，rbac=管理员判定），静态直连；
// 保留原探针形状（Promise + shape 校验）仅为下游代码零改动。
import { rbac as rbacMod } from '../rbac/index.js'
import * as workspaceMod from '../workspace/index.js'
const bridgeProbe = Promise.resolve(typeof workspaceMod.registerRpcGate === 'function' && workspaceMod.registry ? workspaceMod : null)
const rbacProbe = Promise.resolve(rbacMod && typeof rbacMod.isAdmin === 'function' ? rbacMod : null)

export function apply(ctx) {
  const log = message => {
    try { ctx.logger.info(message) } catch { console.log(`[easy-schedule-fenced] ${message}`) }
  }
  const mode = process.env.EASY_SF || 'enforce'
  if (mode === 'off') {
    log('easy-schedule-fenced: EASY_SF=off —— 自动化任务隔离未启用（全机共享，互相可见可改）')
    return
  }
  bridgeProbe.then(bridge => {
    if (!bridge) {
      log('easy-schedule-fenced: 未检测到 easy-workspace 身份桥（或版本过旧），隔离未执法')
      return
    }
    rbacProbe.then(rbac => {
      if (!rbac) log('easy-schedule-fenced: ⚠ 未检测到 dsh-easy-account，管理员豁免不可用（管理员也会被当普通用户管控）')
    })

    // ---- 归属账本（插件自己的 JSON，同 easy-workspace 存储口径）----
    const home = process.env.HOME || process.env.USERPROFILE || os.homedir() || '.'
    const dbFile = process.env.EASY_SF_DB || path.join(home, '.dsh', 'easy-schedule-fenced', 'owners.json')
    const ledger = new OwnerLedger(dbFile)

    // ---- 会话缓存（sessionId → cwd）：目标会话可见性判定与归属收养的数据源 ----
    // 由流经桥的会话响应喂养（onUnaryObserved 只读观察位，不影响执法链）。
    const sessionCache = new Map()
    const remember = (id, cwd) => {
      if (typeof id !== 'string' || typeof cwd !== 'string' || !cwd) return
      sessionCache.set(id, { cwd })
      if (sessionCache.size > 5000) sessionCache.delete(sessionCache.keys().next().value)
    }
    const rememberRow = row => {
      if (!row || typeof row !== 'object') return
      const id = row.sessionId || row.id
      const cwd = row.cwd || (row.projections && row.projections.values && row.projections.values.workingDirectory) || null
      remember(id, cwd)
    }
    // session/create 的响应只有 sessionId 没有 cwd（同 easy-workspace 的踩坑注记）：
    // cwd 从请求里取；UI 传 workspaceId 时查官方工作区账本文件解析成路径。
    let wsLedgerCache = null
    const workspacePath = workspaceId => {
      const file = process.env.EASY_SF_WS_LEDGER || process.env.EASY_WS_LEDGER ||
        path.join(home, '.dsh', 'storages', 'workspace.json')
      try {
        const mtime = fs.statSync(file).mtimeMs
        if (!wsLedgerCache || wsLedgerCache.file !== file || wsLedgerCache.mtime !== mtime) {
          const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
          const rows = (doc && doc.tables && doc.tables.workspaces) || {}
          const map = new Map()
          for (const [id, w] of Object.entries(rows)) if (w && typeof w.path === 'string') map.set(id, w.path)
          wsLedgerCache = { file, mtime, map }
        }
        return wsLedgerCache.map.get(workspaceId) || null
      } catch { return null }
    }
    const observe = bridge.onUnaryObserved((endpoint, payload, result) => {
      try {
        const v = result && result.ok === true ? result.value : null
        if (!v) return
        if (endpoint === 'session/list' || endpoint === 'session/page') {
          const items = Array.isArray(v) ? v : Array.isArray(v.items) ? v.items : null
          if (items) for (const row of items) rememberRow(row)
          return
        }
        if (endpoint === 'session/create') {
          const sid = v.sessionId || v.id
          const req = (payload && payload.args && payload.args.request) || {}
          const cwd = req.cwd || (req.workspaceId ? workspacePath(String(req.workspaceId)) : null)
          remember(sid, cwd)
        }
      } catch { /* 观察位出错与执法无关 */ }
    })
    ctx.effect(() => () => observe())

    // ---- 裁决闸 ----
    const gate = createScheduleGate({
      ledger,
      mode,
      log,
      isAdmin: user => rbacProbe.cached ? rbacProbe.cached.isAdmin(user) : false,
      canAccessCwd: (user, cwd) => { try { return bridge.registry.canAccessCwd(user, cwd) } catch { return false } },
      sessionLookup: sid => sessionCache.get(String(sid)) || null,
      ownerOfPath: p => {
        try {
          const row = bridge.registry.workspaceForPath(p)
          return row ? { id: row.ownerId, name: row.ownerName } : null
        } catch { return null }
      },
    })
    // rbac 探针是 promise，闸的 isAdmin 需要同步函数：探针到货后缓存引用。
    rbacProbe.then(rbac => { rbacProbe.cached = rbac })

    const detach = bridge.registerRpcGate(gate)
    ctx.effect(() => () => detach())
    log(`easy-schedule-fenced 执法闸已挂到 easy-workspace 身份桥：mode=${mode} db=${dbFile}`)
  })
}
