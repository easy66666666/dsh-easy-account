// 归属账本：scheduleId → { creatorId, creator, title, at, adopted? }。
//
// 为什么需要我们自己记（2026-12-03 源码+现网双实锤）：官方 dsh-schedule 是
// 「Host-wide durable reminders with shared management」——任务记录没有 creator/owner
// 字段，schedule/list 也没有任何归属过滤；实测 bob 能看到 admin 任务的提示词全文，
// 还能一条 edit 直接删掉它。归属这一账官方不记，围栏只能自己记。
//
// 记账时机（同 easy-workspace「两本账合一」铁律）：只在官方响应 ok=true 之后落账，
// 失败不留幽灵行。账本里没有的任务 = 归属未知 → 非管理员一律不可见不可动
// （fail-closed；典型来源是 agent 工具在进程内建的任务，那条链上没有浏览器身份）。
//
// 存储：单 JSON 文件（~/.dsh/easy-schedule-fenced/owners.json，EASY_SF_DB 覆盖），
// 写临时文件再 rename（原子换页，dsh 崩溃也不会留半截 JSON）。
import fs from 'node:fs'
import path from 'node:path'

const MAX_ENTRIES = 10000 // 软上限：任务是小数据，触顶说明异常，丢最旧保最新

export class OwnerLedger {
  constructor(file) {
    this.file = file
    this.rows = new Map()
    this.loaded = false
  }

  load() {
    if (this.loaded) return this
    this.loaded = true
    try {
      const doc = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      const tasks = (doc && doc.tasks) || {}
      for (const [id, row] of Object.entries(tasks)) {
        if (row && typeof row === 'object') this.rows.set(String(id), row)
      }
    } catch { /* 没有/坏文件都当空账起步 */ }
    return this
  }

  get(id) {
    this.load()
    return this.rows.get(String(id)) || null
  }

  has(id) {
    this.load()
    return this.rows.has(String(id))
  }

  // row: { creatorId, creator, title?, adopted? }；at 自动盖。
  set(id, row) {
    this.load()
    const key = String(id)
    this.rows.set(key, { ...row, at: Date.now() })
    while (this.rows.size > MAX_ENTRIES) {
      this.rows.delete(this.rows.keys().next().value)
    }
    this.persist()
  }

  remove(id) {
    this.load()
    if (!this.rows.delete(String(id))) return false
    this.persist()
    return true
  }

  size() {
    this.load()
    return this.rows.size
  }

  // 原子写：tmp + rename。失败只记日志不抛——账本落后一次可接受，执法链不能断。
  persist() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      const tmp = this.file + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, tasks: Object.fromEntries(this.rows) }))
      fs.renameSync(tmp, this.file)
    } catch (e) {
      this.lastError = e && e.message || String(e)
    }
  }
}
