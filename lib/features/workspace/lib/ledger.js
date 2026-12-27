// 官方 dsh 工作区账本（~/.dsh/storages/workspace.json）只读解析。
//
// v2（dsh <=0.3）：tables.workspaces[id] = { path, title, sessionIds, ... }
// v3（dsh >=0.4）：tables.workspaces[id] = { defaultEnvironmentId, title, sessionIds, ... }
//                  tables.environments[envId] = { resources: [{ kind: 'dir', path }, ...], ... }
//                  第一条 dir 资源是主目录（WorkspaceView.path 仍指向它）。
// 本模块兼容两版，返回统一的 { id, path, title, sessionIds } 行，供工作区注记、
// 上传副本定位、定时任务 cwd 解析、围栏冷缓存补账共用。
export function workspaceRowsFromLedger(doc) {
  const tables = (doc && doc.tables) || {}
  const envs = tables.environments || {}
  const rows = tables.workspaces || {}
  const out = []
  for (const [id, w] of Object.entries(rows)) {
    if (!w || typeof w !== 'object') continue
    let p = typeof w.path === 'string' ? w.path : null // v2
    if (!p && typeof w.defaultEnvironmentId === 'string') {
      const env = envs[w.defaultEnvironmentId]
      const main = env && Array.isArray(env.resources)
        && env.resources.find(r => r && r.kind === 'dir' && typeof r.path === 'string')
      if (main) p = main.path
    }
    if (typeof p !== 'string' || !p) continue
    out.push({
      id,
      path: p,
      title: typeof w.title === 'string' ? w.title : null,
      sessionIds: Array.isArray(w.sessionIds) ? w.sessionIds : [],
    })
  }
  return out
}

/** workspaceId → 主目录路径 */
export function idToPathMap(doc) {
  const map = new Map()
  for (const r of workspaceRowsFromLedger(doc)) map.set(r.id, r.path)
  return map
}

/** 主目录路径 → workspaceId */
export function pathToIdMap(doc) {
  const map = new Map()
  for (const r of workspaceRowsFromLedger(doc)) map.set(r.path, r.id)
  return map
}
