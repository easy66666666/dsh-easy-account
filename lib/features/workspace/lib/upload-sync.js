// easy-workspace 上传同步：聊天上传成功后，把官方附件复制一份到会话所属工作区的 uploads/。
//
// 口径（2026-12-22 用户确认）：
// - 官方 ctx.attachments 是内容寻址的不可变对象（sha256 + 读时校验），历史会话全靠它；
//   绝不 mv、绝不改写官方对象，否则历史读取会直接失败。
// - 工作区里的是独立可编辑副本：官方那份 = 上传当时的快照，工作区那份 = 工作材料。
// - 上传走官方 POST /api/session/uploadFileBinary（ctx.connection.fetch 的流式路由），
//   经官方公开的 connection/request waterfall；在这里包 res 捕获成功响应，不动官方代码。
// - 同步是附带动作：异常一律吞掉记日志，绝不影响上传响应本身。
// - 防歧义：统一落到 <workspace>/uploads/，来源映射记在 .upload-sources.json；
//   同名副本已存在且内容不同（用户改过）时自动加序号，绝不覆盖。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const UPLOAD_ROUTE = '/api/session/uploadFileBinary'
export const UPLOADS_DIR = 'uploads'
export const SOURCES_FILE = '.upload-sources.json'
const MAX_RESPONSE_BYTES = 1024 * 1024

const IMAGE_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

/** 从官方工作区账本反查 sessionId → workspace.path（账本是真相源，冷缓存也可靠）。 */
export function sessionPathFromLedger(ledger, sessionId) {
  if (!sessionId || !ledger || !ledger.tables || !ledger.tables.workspaces) return null
  for (const row of Object.values(ledger.tables.workspaces)) {
    if (row && typeof row.path === 'string' && Array.isArray(row.sessionIds)
      && row.sessionIds.includes(sessionId)) return row.path
  }
  return null
}

/** 解析上传所属工作区根：官方账本 → 会话缓存 cwd → 用户默认区；全部落在本人 roots 内。 */
export function resolveWorkspacePath({ sessionId, user, reg, sessionCache, ledger }) {
  if (!user) return null
  const roots = reg.rootsForUser(user)
  const inside = p => typeof p === 'string' && p.startsWith('/')
    && (roots === null || (() => {
      const abs = path.normalize(p)
      return roots.some(r => abs === r || abs.startsWith(r + '/'))
    })())

  const candidates = [
    sessionPathFromLedger(ledger, sessionId),
    sessionCache && sessionCache.get(sessionId) && sessionCache.get(sessionId).cwd,
  ]
  for (const p of candidates) if (inside(p)) return path.normalize(p)
  try {
    const home = reg.homePath && reg.homePath(user)
    if (inside(home)) return home
  } catch { /* 用户名不合命名空间规则时退回顺序首个 */ }
  if (Array.isArray(roots) && roots.length && inside(roots[0])) return roots[0]
  return null
}

/** 计算文件 sha256（流式，避免大文件一次性读入内存）。 */
export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    const stream = fs.createReadStream(file)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

/** 在目标目录里挑一个不覆盖已有文件的名字；同内容返回原名（幂等）。 */
export async function nextAvailablePath(dir, name, expectedSha256) {
  const safe = path.basename(String(name || 'file')).replace(/[\u0000-\u001f\u007f/\\]/g, '_') || 'file'
  const ext = path.extname(safe)
  const stem = safe.slice(0, safe.length - ext.length) || 'file'
  for (let i = 0; i < 1000; i++) {
    const candidate = path.join(dir, i === 0 ? safe : `${stem}-${i + 1}${ext}`)
    if (!fs.existsSync(candidate)) return { path: candidate, action: i === 0 ? 'copied' : 'renamed' }
    if (expectedSha256) {
      try {
        if (fs.statSync(candidate).size > 0 && await sha256File(candidate) === expectedSha256) {
          return { path: candidate, action: 'dedup' }
        }
      } catch { /* 读不了就当不同内容，换名写 */ }
    }
  }
  return null
}

/** 从上传成功响应中取出官方附件引用与显示名（通用文件 / 图片两路）。 */
export function attachmentOfResult(result) {
  const v = result && result.ok === true ? result.value : null
  if (!v || typeof v !== 'object') return null
  if (v.file && typeof v.file.attachmentId === 'string') {
    const sha = String(v.file.attachmentId).replace(/^sha256:/, '')
    return { kind: 'file', sha, name: v.file.name || 'file', ref: v.file }
  }
  if (v.image && typeof v.image.attachmentId === 'string') {
    const sha = String(v.image.attachmentId).replace(/^sha256:/, '')
    const ext = IMAGE_EXT[v.image.mediaType] || ''
    const base = v.image.name
      ? String(v.image.name).replace(/\.[^.]+$/, '')
      : `image-${Date.now()}`
    return { kind: 'image', sha, name: `${base}${ext}`, ref: v.image }
  }
  return null
}

/** 读取官方账本（best-effort，失败返回空对象）。 */
export function readLedger(ledgerFile) {
  try {
    return JSON.parse(fs.readFileSync(ledgerFile, 'utf8'))
  } catch {
    return {}
  }
}

/**
 * 安装上传同步。挂官方 connection/request waterfall，只拦上传路由的成功响应。
 * opts: { reg, policy, userFrom(req), ledgerFile, log }
 */
export function installUploadSync(ctx, opts) {
  const { reg, policy, userFrom, ledgerFile, log = () => {} } = opts
  // 同一工作区的多个上传串行落盘，防并发时 nextAvailablePath 撞名；
  // 全部延后到响应结束之后执行，绝不拖慢上传响应。
  const queues = new Map()
  const enqueue = (key, job) => {
    const prev = queues.get(key) || Promise.resolve()
    const next = prev.then(job, job).catch(e => log(`upload-sync: ${e && e.message || e}`))
    queues.set(key, next)
    next.finally(() => { if (queues.get(key) === next) queues.delete(key) })
  }

  return ctx.on('connection/request', (req, res, next) => {
    let url
    try { url = new URL(req.url || '', 'http://localhost') } catch { return next() }
    if (req.method !== 'POST' || url.pathname !== UPLOAD_ROUTE) return next()
    // attachments 为可选服务：按请求现取（此时依赖已激活），宿主未提供时直接放行上传。
    const attachments = ctx.get && ctx.get('attachments', false)
    if (!attachments) return next()

    const sessionId = url.searchParams.get('sessionId') || ''
    const user = userFrom(req) || null
    const chunks = []
    let size = 0
    let captured = false

    const origWrite = res.write
    const origEnd = res.end
    const capture = chunk => {
      if (captured || chunk == null) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      if (size + buf.length > MAX_RESPONSE_BYTES) { captured = true; chunks.length = 0; return }
      chunks.push(buf)
      size += buf.length
    }
    res.write = function (chunk, ...rest) {
      capture(chunk)
      return origWrite.call(this, chunk, ...rest)
    }
    res.end = function (chunk, ...rest) {
      capture(chunk)
      const out = origEnd.call(this, chunk, ...rest)
      const payload = Buffer.concat(chunks).toString('utf8')
      chunks.length = 0
      captured = true
      try {
        const result = JSON.parse(payload)
        const att = attachmentOfResult(result)
        if (!att || !user) return out
        const workspace = resolveWorkspacePath({
          sessionId,
          user,
          reg,
          sessionCache: policy && policy.sessionCache,
          ledger: readLedger(ledgerFile),
        })
        if (!workspace) { log(`upload-sync: 未解析到工作区，跳过 session=${sessionId}`); return out }
        const src = att.kind === 'file'
          ? attachments.fileHostPath(att.ref)
          : attachments.imageHostPath(att.ref)
        if (!src || !fs.existsSync(src)) return out
        enqueue(workspace, async () => {
          const dir = path.join(workspace, UPLOADS_DIR)
          fs.mkdirSync(dir, { recursive: true })
          const slot = await nextAvailablePath(dir, att.name, att.sha)
          if (!slot) return
          if (slot.action !== 'dedup') await fs.promises.copyFile(src, slot.path)
          appendSource(dir, {
            sha256: att.sha,
            name: att.name,
            kind: att.kind,
            sessionId,
            username: user.username,
            copy: path.basename(slot.path),
            action: slot.action,
            at: new Date().toISOString(),
          })
          log(`upload-sync: ${slot.action} ${slot.path} ← ${att.kind}:${att.sha.slice(0, 12)}`)
        })
      } catch (e) {
        log(`upload-sync: 同步失败（不影响上传）：${e && e.message || e}`)
      }
      return out
    }
    return next()
  })
}

function appendSource(dir, entry) {
  const file = path.join(dir, SOURCES_FILE)
  let rows = []
  try { rows = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(rows)) rows = [] } catch {}
  rows.push(entry)
  if (rows.length > 500) rows = rows.slice(-500)
  fs.writeFileSync(file, JSON.stringify(rows, null, 2), 'utf8')
}
