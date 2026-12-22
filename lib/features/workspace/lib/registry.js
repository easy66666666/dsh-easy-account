// easy-workspace 注册表：工作区（目录）↔ 账户归属的唯一真相。
//
// 设计口径：
// - 工作区物理上必须落在 root（默认 /home/work/workspaces，env EASY_WS_ROOT 覆盖）
//   下的 `<user>/` 命名空间里；路径由注册表生成，调用方不能指定任意路径。
// - 存储是插件自己的 JSON（~/.dsh/easy-workspace/workspaces.json）——资源域数据，
//   不进 dsh-easy-account 的账号库。用户生命周期经 rbac.onUserDeleted 挂钩。
// - 本模块只认「用户对象 = dsh-easy-account 契约的 {id, username, ...}」，不碰认证。
import fs from 'node:fs'
import path from 'node:path'

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const USER_NS_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const defaultHomeName = username => `${username} 的工作区`

export class WorkspaceRegistry {
  constructor(file, root) {
    this.file = file
    this.root = root
    this.rows = []
    this._seq = 0
    this._load()
  }

  static defaults() {
    const home = process.env.HOME || process.env.USERPROFILE || '.'
    const file = process.env.EASY_WS_DB || path.join(home, '.dsh', 'easy-workspace', 'workspaces.json')
    const root = process.env.EASY_WS_ROOT || '/home/work/workspaces'
    return [file, root]
  }

  _load() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this.rows = Array.isArray(data.workspaces) ? data.workspaces : []
      this._seq = this.rows.reduce((m, r) => Math.max(m, r.id), 0)
      // 存量默认区曾统一叫 home，多个账号同名无法区分；加载时按归属账号回填。
      let renamed = false
      for (const r of this.rows) {
        if (r.name === 'home') {
          r.name = defaultHomeName(r.ownerName || path.basename(String(r.path || '')))
          renamed = true
        }
      }
      if (renamed) this._save()
    } catch {
      this.rows = []
    }
  }

  _save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify({ workspaces: this.rows }, null, 2))
    fs.renameSync(tmp, this.file)
  }

  // ---- 查询（enforcement 用的稳定接口）----

  listAll() { return this.rows.slice() }

  // 账户自带的默认工作区：有一个账户就有一个工作区，不需要任何人创建。
  // 目录 = root 下整个 `<user>/` 命名空间，其下由账户自己管理（终端/文件随意）。
  // 惰性幂等触发：任何一次查询（list/闸的 cwd 判定）都会顺带开通，账户建号后
  // 首次使用即存在；目录创建失败不记错行，下次调用自动重试。
  // 管理员同样开通自己的默认区（界面可见）；其执法仍由 rootsForUser / canAccessCwd
  // 放行全路径，不受此命名空间限制。
  homePath(user) { return path.join(this.root, String(user.username)) }

  ensureHome(user) {
    if (!user || !USER_NS_RE.test(String(user.username || ''))) return null
    const dir = this.homePath(user)
    const existing = this.rows.find(r => r.ownerId === user.id && r.path === dir)
    if (existing) return existing
    try { fs.mkdirSync(dir, { recursive: true }) } catch { return null }
    const row = { id: ++this._seq, name: defaultHomeName(user.username), ownerId: user.id, ownerName: user.username, path: dir, createdAt: Date.now() }
    this.rows.push(row)
    this._save()
    return row
  }

  listForUser(user) {
    if (user) this.ensureHome(user)
    return this.rows.filter(r => r.ownerId === user.id)
  }

  // 某用户可访问的工作区根集合；管理员返回 null = 不受限。
  /** 按 id 取行（跨用户，调用方自己判权）；无则 null。 */
  getById(id) {
    return this.listAll().find((r) => r.id === id) || null
  }

  rootsForUser(user) {
    if (!user) return []
    if (this._isAdmin(user)) return null
    return this.listForUser(user).map(r => r.path)
  }

  // 路径归属：返回持有该路径（或其祖先目录）的工作区行，找不到为 null。
  workspaceForPath(target) {
    const abs = path.resolve(target)
    let best = null
    for (const r of this.rows) {
      if (abs === r.path || abs.startsWith(r.path + path.sep)) {
        if (!best || r.path.length > best.path.length) best = r
      }
    }
    return best
  }

  // 某用户的会话 cwd 是否允许（= 落在其某工作区内，含精确相等）。管理员恒真。
  canAccessCwd(user, cwd) {
    if (!user) return false
    if (this._isAdmin(user)) return true
    const abs = path.resolve(cwd)
    return this.listForUser(user).some(r => abs === r.path || abs.startsWith(r.path + path.sep))
  }

  // 账户命名空间根（= root/<user>）：官方界面里的「默认工作区」就是这个目录。
  // 判定不依赖行存在（官方左侧历史上能把它删掉、行也可能来自镜像登记）。
  isNamespaceRoot(target) {
    const abs = path.resolve(String(target || ''))
    return abs !== this.root && path.dirname(abs) === this.root && USER_NS_RE.test(path.basename(abs))
  }

  // 镜像登记官方 UI（workspace/create 等）新建的工作区——「两本账合一」：
  // 官方那本（~/.dsh/storages/workspace.json）驱动界面，这本驱动围栏与设置页展示。
  // 目录由官方建好，这里不再 mkdir；name 用官方 title（镜像行不靠 name 拼路径，
  // 允许中文等任意字符）。越界（非本人命名空间）不登记——请求闸本应拦下，防御性兜底。
  mirrorOfficial(owner, dir, title) {
    if (!owner) return null
    const abs = path.resolve(String(dir || ''))
    if (!abs.startsWith(this.root + path.sep)) return null
    if (!this._isAdmin(owner)) {
      const home = path.join(this.root, String(owner.username))
      if (!(abs === home || abs.startsWith(home + path.sep))) return null
    }
    const exist = this.rows.find(r => r.path === abs)
    if (exist) return exist
    const clean = String(title == null ? '' : title).trim() || path.basename(abs)
    const row = { id: ++this._seq, name: clean, ownerId: owner.id, ownerName: owner.username, path: abs, createdAt: Date.now(), official: true }
    this.rows.push(row)
    this._save()
    return row
  }

  // 官方 UI 删除工作区后同步摘账。默认工作区（命名空间根）永不摘——请求闸已拦一道，
  // 这里双保险（缓存冷时闸可能漏判，账不能跟着丢）。
  dropByPath(user, target) {
    const abs = path.resolve(String(target || ''))
    const row = this.rows.find(r => r.path === abs)
    if (!row) return null
    if (this.isNamespaceRoot(abs)) return { error: '默认工作区随账户自动配置，不能摘账' }
    if (!this._isAdmin(user) && row.ownerId !== user.id) return { error: '不是你的工作区' }
    this.rows = this.rows.filter(r => r.id !== row.id)
    this._save()
    return { ok: true, path: row.path }
  }

  // 官方改名同步（镜像行的 name 只是展示，允许任意字符）。
  renameByPath(target, title) {
    const abs = path.resolve(String(target || ''))
    const row = this.rows.find(r => r.path === abs)
    if (!row) return null
    const clean = String(title == null ? '' : title).trim()
    if (clean && clean !== row.name) { row.name = clean; this._save() }
    return row
  }

  // ---- 管理（HTTP 层已做完身份/角色闸，这里只做业务校验）----

  create(owner, name) {
    if (!USER_NS_RE.test(String(owner.username || ''))) return { error: '用户名含非法字符，无法建工作区命名空间' }
    const clean = String(name || '').trim()
    if (!NAME_RE.test(clean)) return { error: '工作区名只允许字母/数字/._-，1-64 位，以字母数字开头' }
    if (clean === 'home') return { error: 'home 是默认工作区的保留名' }
    if (this.rows.some(r => r.ownerId === owner.id && r.name === clean)) return { error: '同名工作区已存在' }
    const dir = path.join(this.root, owner.username, clean)
    try {
      fs.mkdirSync(dir, { recursive: true })
      if (!fs.statSync(dir).isDirectory()) return { error: '目标路径已存在但不是目录' }
    } catch (e) {
      return { error: `创建工作区目录失败：${e && e.message || e}` }
    }
    const row = {
      id: ++this._seq,
      name: clean,
      ownerId: owner.id,
      ownerName: owner.username,
      path: dir,
      createdAt: Date.now(),
    }
    this.rows.push(row)
    this._save()
    return row
  }

  // 删除登记；目录默认只在为空时移除，非空需 prune=true（递归删）。
  remove(user, id, { prune = false } = {}) {
    const row = this.rows.find(r => r.id === id)
    if (!row) return { error: '工作区不存在' }
    if (!this._isAdmin(user) && row.ownerId !== user.id) return { error: '不是你的工作区' }
    if (row.path === path.join(this.root, String(row.ownerName)))
      return { error: '默认工作区随账户自动配置，不能删除（其下内容可自行清空）' }
    let exists = true
    try { fs.statSync(row.path) } catch { exists = false }
    if (exists) {
      let entries = []
      try { entries = fs.readdirSync(row.path) } catch (e) { return { error: `无法读取目录：${e && e.message || e}` } }
      if (entries.length > 0 && !prune) return { error: '目录非空：先在终端里清空，或带 prune=true 强制删除全部内容' }
      try {
        if (entries.length > 0) fs.rmSync(row.path, { recursive: true, force: true })
        else fs.rmdirSync(row.path)
      } catch (e) { return { error: `删除目录失败：${e && e.message || e}` } }
    }
    this.rows = this.rows.filter(r => r.id !== id)
    this._save()
    return { ok: true, removedPath: exists ? row.path : null }
  }

  // 用户被删：清掉其工作区登记（目录保留，人工处置）。
  dropUser(ownerId) {
    const before = this.rows.length
    this.rows = this.rows.filter(r => r.ownerId !== ownerId)
    if (this.rows.length !== before) this._save()
  }

  _isAdmin(user) {
    return this.isAdmin ? this.isAdmin(user) : false
  }
}
