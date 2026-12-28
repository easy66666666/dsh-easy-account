// easy-workspace 注册表：工作区（目录）↔ 账户归属的唯一真相。
//
// 设计口径（2026-12-28 用户拍板）：
// - 权限根 allowRoot = root/<user>：本人对姓名下所有目录都有权限，不需要管理员逐个授权；
//   用户可把自己姓名下的多个目录加进同一个官方工作空间（0.4 environment.resources）。
// - 默认工作区 homePath = root/<user>/main：建号即自动开通并登记进官方账本，
//   也是新建会话的默认主目录；官方 UI「设为默认目录」改的是 environment.resources[0]，
//   用户一旦自己设置过，以官方账本为准，本插件不再覆盖。
// - 目录选择器缺省停在姓名根 <user>（能直接看见 main 与其他目录）；
//   新建会话缺省落在主目录（默认 main）。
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

  // 权限根 = 姓名目录 root/<user>：该用户姓名下所有目录都有权限（含 main 与自建项目目录）。
  // 用户名不合命名空间规则时返回 null（fail-closed，不给任何越界权限）。
  allowRoot(user) {
    const name = String((user && user.username) || '')
    return USER_NS_RE.test(name) ? path.join(this.root, name) : null
  }

  // 账户自带的默认工作区：有一个账户就有一个 root/<user>/main，不需要任何人创建。
  // 惰性幂等触发：任何一次查询（list/闸的 cwd 判定）都会顺带开通，账户建号后
  // 首次使用即存在；目录创建失败不记错行，下次调用自动重试。
  // 管理员同样开通自己的默认区（界面可见）；其执法仍由 rootsForUser / canAccessCwd
  // 放行全路径，不受此命名空间限制。
  homePath(user) {
    const base = this.allowRoot(user)
    return base ? path.join(base, 'main') : null
  }

  ensureHome(user) {
    if (!user || !this.allowRoot(user)) return null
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

  /** 按 id 取行（跨用户，调用方自己判权）；无则 null。 */
  getById(id) {
    return this.listAll().find((r) => r.id === id) || null
  }

  // 某用户可访问的路径根集合：恒含本人姓名根 allowRoot，外加姓名根之外由管理员代建的额外登记。
  // 管理员返回 null = 不受限。
  rootsForUser(user) {
    if (!user) return []
    if (this._isAdmin(user)) return null
    const own = this.allowRoot(user)
    const roots = own ? [own] : []
    for (const r of this.listForUser(user)) {
      if (!r || typeof r.path !== 'string' || !r.path.startsWith('/')) continue
      const abs = path.normalize(r.path)
      // 落在姓名根内的行已被 allowRoot 覆盖；姓名根之外的额外登记才追加。
      if (!own || !(abs === own || abs.startsWith(own + path.sep))) roots.push(abs)
    }
    return roots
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

  // 会话/路径 → 账户归属（身份判定专用，不改 workspaceForPath 的围栏语义）。
  // ① 命中已登记工作区行 → 取行属主；
  // ② 落在姓名根 <root>/<user> 或其下未登记目录 → 按命名空间直接认属主
  //    （目录选择器停在姓名层、会话 cwd 可能是姓名根而非 main，旧口径在此认不出）。
  // 返回 { ownerName, wsPath, wsName } 或 null（命名空间外一律不猜）。
  ownerForPath(target) {
    if (typeof target !== 'string' || !target.startsWith('/')) return null
    const abs = path.normalize(path.resolve(target))
    const row = this.workspaceForPath(abs)
    if (row && USER_NS_RE.test(String(row.ownerName || ''))) {
      return { ownerName: String(row.ownerName), wsPath: row.path, wsName: row.name || null }
    }
    const rel = path.relative(this.root, abs)
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
      const first = rel.split(path.sep)[0]
      if (first && USER_NS_RE.test(first)) {
        return { ownerName: first, wsPath: abs, wsName: null }
      }
    }
    return null
  }

  // 某用户的会话 cwd 是否允许（= 落在其权限根或额外登记内，含精确相等）。管理员恒真。
  canAccessCwd(user, cwd) {
    if (!user) return false
    if (this._isAdmin(user)) return true
    const roots = this.rootsForUser(user)
    if (typeof cwd !== 'string' || !cwd.startsWith('/')) return false
    const abs = path.normalize(cwd)
    return roots.some(r => abs === r || abs.startsWith(r + '/'))
  }

  // 账户默认工作区（= root/<user>/main）：任何账户都不能从界面删，随账户自动配置。
  // 判定不依赖行存在（官方左侧历史上能把它删掉、行也可能来自镜像登记）。
  isDefaultWorkspace(target) {
    const rel = path.relative(this.root, path.resolve(String(target || '')))
    const parts = rel.split(path.sep)
    return parts.length === 2 && USER_NS_RE.test(parts[0]) && parts[1] === 'main'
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
      const base = this.allowRoot(owner)
      if (!base || !(abs === base || abs.startsWith(base + path.sep))) return null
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
    if (this.isDefaultWorkspace(abs)) return { error: '默认工作区随账户自动配置，不能摘账' }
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

  // 只摘账本登记，绝不触碰磁盘目录与会话日志（与 dsh 官方 workspace/delete 同口径）。
  // 目录可能原有用户文件，清理交由用户自己在终端/访达操作，避免误删资料。
  remove(user, id) {
    const row = this.rows.find(r => r.id === id)
    if (!row) return { error: '工作区不存在' }
    if (!this._isAdmin(user) && row.ownerId !== user.id) return { error: '不是你的工作区' }
    if (this.isDefaultWorkspace(row.path))
      return { error: '默认工作区随账户自动配置，不能删除（其下内容可自行清空）' }
    this.rows = this.rows.filter(r => r.id !== id)
    this._save()
    return { ok: true, path: row.path, directoryPreserved: true }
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
