import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

// 纯结构冒烟：不 import 服务端 index.js（它依赖宿主提供的
// @deepseek-ai/dsh-api-terminal-controller，npm 装不到），只校验交付文件齐备、
// package.json 契约字段正确、客户端 bundle 可挂载。
test('包元信息正确', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@easy66666666/dsh-easy-account')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.repository.url, 'git+https://github.com/easy66666666/dsh-easy-account.git')
  assert.equal(pkg.scripts.test, 'node --test')
})

test('服务端 8 件齐备', () => {
  const features = [
    'rbac', 'workspace', 'workspace-files', 'admin-lock',
    'always-allow', 'schedule-fenced', 'terminal-fenced', 'remote-machines',
  ]
  for (const f of features) {
    const entry = path.join(root, 'lib', 'features', f, 'index.js')
    assert.ok(fs.existsSync(entry), `缺件: lib/features/${f}/index.js`)
  }
  assert.ok(fs.existsSync(path.join(root, 'index.js')))
  assert.ok(fs.existsSync(path.join(root, 'cordis.patch.yml')))
})

test('客户端源码与合并 bundle 齐备', () => {
  const srcDir = path.join(root, 'lib', 'client-src')
  const names = [
    'settings', 'shell-menu', 'rbac', 'workspace', 'workspace-files',
    'ws-viewer', 'admin-lock', 'always-allow', 'remote-machines',
  ]
  for (const n of names) {
    assert.ok(fs.existsSync(path.join(srcDir, `${n}.js`)), `缺: client-src/${n}.js`)
  }
  const bundle = fs.readFileSync(path.join(root, 'lib', 'client.js'), 'utf8')
  assert.match(bundle, /window\.__ModuleLoader__\.load/)
  assert.match(bundle, /exports\.apply/)
})

test('locale 中英双语齐备', () => {
  for (const l of ['zh', 'en']) {
    const p = path.join(root, 'locale', `${l}.json`)
    assert.ok(fs.existsSync(p))
    const j = JSON.parse(fs.readFileSync(p, 'utf8'))
    assert.ok(j.meta && j.meta.title, `${l}.json 缺 meta.title`)
  }
})

test('cordis 模块名与插件 id 契约', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: dsh-easy-account/)
  assert.ok(patch.includes(`name: '${pkg.name}'`))
  const entry = fs.readFileSync(path.join(root, 'index.js'), 'utf8')
  assert.match(entry, /export const name = 'dsh-easy-account'/)
  const bundle = fs.readFileSync(path.join(root, 'lib', 'client.js'), 'utf8')
  assert.match(bundle, /id: `@easy66666666\/dsh-easy-account`/)
})

test('无老 easy-rbac 命名残留', () => {
  const files = []
  ;(function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(js|cjs|json|md|yml)$/.test(e.name) && e.name !== 'package-lock.json') files.push(p)
    }
  })(path.join(root, 'lib'))
  files.push(path.join(root, 'README.md'), path.join(root, 'cordis.patch.yml'))
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8')
    assert.doesNotMatch(s, /easy-rbac|EASY_RBAC_|easy-session/, `残留老命名: ${path.relative(root, f)}`)
  }
})

test('通过 cordis 总线提供 dsh-easy-account 服务', () => {
  const entry = fs.readFileSync(path.join(root, 'index.js'), 'utf8')
  assert.match(entry, /ctx\.provide\('dsh-easy-account', rbac\)/)
})

test('管理员也有默认工作区且执法仍不受限', async () => {
  const { WorkspaceRegistry } = await import('../lib/features/workspace/lib/registry.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-ws-'))
  try {
    const reg = new WorkspaceRegistry(path.join(tmp, 'workspaces.json'), path.join(tmp, 'workspaces'))
    reg.isAdmin = () => true
    const admin = { id: 1, username: 'admin' }
    const row = reg.ensureHome(admin)
    assert.ok(row, '管理员应获得默认工作区行')
    assert.equal(row.path, path.join(tmp, 'workspaces', 'admin', 'main'))
    assert.equal(reg.allowRoot(admin), path.join(tmp, 'workspaces', 'admin'), '权限根是姓名目录')
    assert.equal(row.name, 'admin 的工作区', '默认工作区名应带账号名')
    assert.ok(fs.existsSync(row.path), '默认工作区目录应已创建')
    assert.equal(reg.ensureHome(admin).id, row.id, '重复调用应幂等')
    assert.equal(reg.isDefaultWorkspace(row.path), true)
    assert.equal(reg.isDefaultWorkspace(reg.allowRoot(admin)), false)
    assert.equal(reg.rootsForUser(admin), null, '管理员路径执法仍不受限')
    assert.equal(reg.canAccessCwd(admin, '/any/other/path'), true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('普通用户权限根为姓名目录，默认工作区为 main，姓名下多目录全放行', async () => {
  const { WorkspaceRegistry } = await import('../lib/features/workspace/lib/registry.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-ws-'))
  try {
    const reg = new WorkspaceRegistry(path.join(tmp, 'workspaces.json'), path.join(tmp, 'workspaces'))
    reg.isAdmin = () => false
    const bob = { id: 3, username: 'bob' }
    const row = reg.ensureHome(bob)
    const base = path.join(tmp, 'workspaces', 'bob')
    assert.equal(row.path, path.join(base, 'main'))
    assert.deepEqual(reg.rootsForUser(bob), [base])
    assert.equal(reg.canAccessCwd(bob, path.join(base, 'main')), true)
    assert.equal(reg.canAccessCwd(bob, path.join(base, '项目A')), true)
    assert.equal(reg.canAccessCwd(bob, path.join(tmp, 'workspaces', 'alice', 'main')), false)
    assert.equal(reg.canAccessCwd(bob, '/etc'), false)
    assert.equal(reg.remove(bob, row.id).error, '默认工作区随账户自动配置，不能删除（其下内容可自行清空）')
    assert.equal(reg.mirrorOfficial(bob, path.join(base, '项目A'), '项目 A').path, path.join(base, '项目A'))
    assert.equal(reg.mirrorOfficial(bob, path.join(tmp, 'workspaces', 'alice', 'main'), '越界'), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('存量 home 默认区加载时按账号改名', async () => {
  const { WorkspaceRegistry } = await import('../lib/features/workspace/lib/registry.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-ws-'))
  try {
    const file = path.join(tmp, 'workspaces.json')
    fs.writeFileSync(file, JSON.stringify({ workspaces: [
      { id: 1, name: 'home', ownerId: 1, ownerName: 'admin', path: path.join(tmp, 'workspaces', 'admin'), createdAt: 1 },
      { id: 2, name: 'home', ownerId: 2, ownerName: 'yuhulin', path: path.join(tmp, 'workspaces', 'yuhulin'), createdAt: 2 },
    ] }, null, 2))
    const reg = new WorkspaceRegistry(file, path.join(tmp, 'workspaces'))
    assert.deepEqual(reg.listAll().map(r => r.name), ['admin 的工作区', 'yuhulin 的工作区'])
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).workspaces.map(r => r.name), ['admin 的工作区', 'yuhulin 的工作区'])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('默认工作区自动补登记到 dsh 官方账本', () => {
  const src = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'index.js'), 'utf8')
  assert.match(src, /export const inject = \[[^\]]*'workspaceRegistry'/)
  assert.match(src, /ctx\.workspaceRegistry\.create\(row\.path, row\.name\)/)
  assert.match(src, /entity\.title === 'home'[\s\S]*entity\.setTitle\(row\.name\)/)
  const entry = fs.readFileSync(path.join(root, 'index.js'), 'utf8')
  assert.match(entry, /export const inject = \[[^\]]*'workspaceRegistry'/)
})

test('左侧删除不再被列表兜底复活，且镜像摘账有请求侧兜底', () => {
  const src = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'index.js'), 'utf8')
  assert.match(src, /r\.dshWorkspaceId == null && reg\.isDefaultWorkspace\(r\.path\)/)
  const gate = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'lib', 'gate.js'), 'utf8')
  assert.match(gate, /pendingDeletePaths\.set\(id, p\)/)
  assert.match(gate, /pendingDeletePaths\.get\(id\)/)
  const bundle = fs.readFileSync(path.join(root, 'lib', 'client.js'), 'utf8')
  assert.match(bundle, /仅摘掉工作区登记，磁盘目录与会话记录都会保留/)
  assert.doesNotMatch(bundle, /目录非空也强制删除/)
})

test('删除工作区只摘登记，绝不删除磁盘目录与原有文件', async () => {
  const { WorkspaceRegistry } = await import('../lib/features/workspace/lib/registry.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-ws-'))
  try {
    const root = path.join(tmp, 'workspaces')
    const file = path.join(tmp, 'workspaces.json')
    const reg = new WorkspaceRegistry(file, root)
    reg.isAdmin = () => true
    const admin = { id: 1, username: 'admin' }
    reg.ensureHome(admin)
    const row = reg.create(admin, 'existing')
    fs.writeFileSync(path.join(row.path, '用户原有文件.txt'), 'important')
    const out = reg.remove(admin, row.id)
    assert.equal(out.ok, true)
    assert.equal(out.directoryPreserved, true)
    assert.equal(fs.readFileSync(path.join(row.path, '用户原有文件.txt'), 'utf8'), 'important')
    assert.equal(reg.getById(row.id), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('聊天上传成功后自动复制副本到工作区 uploads，且不碰官方对象', async () => {
  const crypto = await import('node:crypto')
  const us = await import('../lib/features/workspace/lib/upload-sync.js')
  const { installUploadSync } = us
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-upload-'))
  try {
    const ws = path.join(tmp, 'ws')
    fs.mkdirSync(ws, { recursive: true })
    const official = path.join(tmp, 'official.bin')
    const bytes = Buffer.from('raw upload bytes')
    fs.writeFileSync(official, bytes)
    const sha = crypto.createHash('sha256').update(bytes).digest('hex')
    const ref = { attachmentId: `sha256:${sha}`, name: '报告.docx', bytes: bytes.length }
    const result = { ok: true, value: { receiptId: 'r1', file: ref } }

    let listener = null
    const attachments = { fileHostPath: () => official, imageHostPath: () => official }
    const ctx = {
      get: name => name === 'attachments' ? attachments : undefined,
      on: (evt, fn) => { if (evt === 'connection/request') listener = fn; return () => { listener = null } },
    }
    const reg = {
      rootsForUser: () => [ws],
      homePath: () => ws,
    }
    const ledger = { tables: { workspaces: { w1: { path: ws, sessionIds: ['session-1'] } } } }
    const ledgerFile = path.join(tmp, 'workspace.json')
    fs.writeFileSync(ledgerFile, JSON.stringify(ledger))
    const detach = installUploadSync(ctx, {
      reg,
      policy: { sessionCache: new Map() },
      ledgerFile,
      userFrom: () => ({ id: 1, username: 'admin' }),
      log: () => {},
    })

    const makeRes = () => ({
      chunks: [],
      write() { return true },
      end() { return this }, // capture 已记录响应体，真实 ServerResponse 也不会回写 chunks
    })
    const req = { method: 'POST', url: '/api/session/uploadFileBinary?sessionId=session-1' }
    assert.equal(typeof listener, 'function')
    const res1 = makeRes()
    await listener(req, res1, () => Promise.resolve())
    res1.end(JSON.stringify(result))
    // 等串行队列落盘
    await new Promise(r => setTimeout(r, 60))
    const copy = path.join(ws, 'uploads', '报告.docx')
    assert.equal(fs.readFileSync(copy, 'utf8'), 'raw upload bytes')
    assert.equal(fs.readFileSync(official, 'utf8'), 'raw upload bytes') // 官方对象原样保留
    const sources = JSON.parse(fs.readFileSync(path.join(ws, 'uploads', '.upload-sources.json'), 'utf8'))
    assert.equal(sources.length, 1)
    assert.equal(sources[0].sha256, sha)
    assert.equal(sources[0].sessionId, 'session-1')

    // 同名副本已被用户改过 → 再次上传不覆盖，自动加序号
    fs.writeFileSync(copy, 'user edited')
    const res2 = makeRes()
    await listener(req, res2, () => Promise.resolve())
    res2.end(JSON.stringify(result))
    await new Promise(r => setTimeout(r, 60))
    assert.equal(fs.readFileSync(copy, 'utf8'), 'user edited')
    assert.equal(fs.readFileSync(path.join(ws, 'uploads', '报告-2.docx'), 'utf8'), 'raw upload bytes')

    // 失败响应不产生副本
    const res3 = makeRes()
    await listener(req, res3, () => Promise.resolve())
    res3.end(JSON.stringify({ ok: false, error: { code: 'x', message: 'fail' } }))
    await new Promise(r => setTimeout(r, 60))
    assert.equal(JSON.parse(fs.readFileSync(path.join(ws, 'uploads', '.upload-sources.json'), 'utf8')).length, 2)
    detach()
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('attachments 是上传同步的可选软依赖，不进 inject', () => {
  const entry = fs.readFileSync(path.join(root, 'index.js'), 'utf8')
  const ws = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'index.js'), 'utf8')
  const src = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'lib', 'upload-sync.js'), 'utf8')
  assert.doesNotMatch(entry, /export const inject = \[[^\]]*'attachments'/)
  assert.doesNotMatch(ws, /export const inject = \[[^\]]*'attachments'/)
  assert.match(src, /ctx\.get\('attachments', false\)/)
  assert.doesNotMatch(src, /=\s*ctx\.attachments\b/)
})

test('宿主未提供 attachments 时上传同步跳过，不影响上传链路', async () => {
  const { installUploadSync } = await import('../lib/features/workspace/lib/upload-sync.js')
  let listener = null
  const ctx = {
    get: () => undefined,
    on: (evt, fn) => { if (evt === 'connection/request') listener = fn; return () => { listener = null } },
  }
  const detach = installUploadSync(ctx, {
    reg: { rootsForUser: () => [], homePath: () => null },
    policy: { sessionCache: new Map() },
    ledgerFile: '/nonexistent/workspace.json',
    userFrom: () => ({ id: 1, username: 'admin' }),
    log: () => {},
  })
  let nextCalled = false
  const res = { write() { return true }, end() { return this } }
  const origWrite = res.write
  const origEnd = res.end
  await listener({ method: 'POST', url: '/api/session/uploadFileBinary?sessionId=s1' }, res, () => { nextCalled = true })
  assert.equal(nextCalled, true)
  assert.equal(res.write, origWrite) // 响应对象未被包装
  assert.equal(res.end, origEnd)
  detach()
})

test('account 自带全站登录门禁：匿名白名单、页面 302、API 401、WS 升级拦截', async () => {
  const { loginGateDecision, isAnonymousRequest } = await import('../lib/features/rbac/lib/login-gate.js')
  const html = { headers: { accept: 'text/html,application/xhtml+xml' } }
  const api = { headers: { accept: 'application/json' } }
  const user = { id: 1, username: 'admin' }

  // 已登录一律放行
  assert.equal(loginGateDecision({ url: '/api/session/list', ...api }, user), null)
  // 匿名白名单
  for (const p of ['/dsh-easy-account/check', '/dsh-easy-account/login', '/dsh-easy-account/api/login', '/dsh-easy-account/api/logout', '/?token=abc']) {
    assert.equal(isAnonymousRequest(new URL(p, 'http://x')), true, p)
    assert.equal(loginGateDecision({ url: p, ...html }, null), null, p)
  }
  // 未登录页面跳登录页并带 next
  assert.deepEqual(loginGateDecision({ url: '/?a=1', ...html }, null), {
    status: 302, location: '/dsh-easy-account/login?next=%2F%3Fa%3D1',
  })
  // 未登录 API / 静态资源 401，不做 302
  assert.deepEqual(loginGateDecision({ url: '/api/session/list', ...api }, null), { status: 401, body: { error: '未登录' } })
  assert.deepEqual(loginGateDecision({ url: '/assets/app.js', ...html }, null), { status: 401, body: { error: '未登录' } })

  const src = fs.readFileSync(path.join(root, 'lib', 'features', 'rbac', 'index.js'), 'utf8')
  assert.match(src, /ctx\.on\('webserver\/request'/)
  assert.match(src, /ctx\.on\('webserver\/upgrade'/)
  assert.match(src, /loginGateDecision\(req, resolveUser\(req\)\)/)
})

test('工作区路径解析与附件引用提取', async () => {
  const us = await import('../lib/features/workspace/lib/upload-sync.js')
  assert.equal(us.sessionPathFromLedger({ tables: { workspaces: { a: { path: '/ws/a', sessionIds: ['s1'] } } } }, 's1'), '/ws/a')
  assert.equal(us.sessionPathFromLedger({}, 's1'), null)
  assert.equal(us.attachmentOfResult({ ok: false }), null)
  assert.match(us.attachmentOfResult({ ok: true, value: { image: { attachmentId: 'sha256:' + 'a'.repeat(64), mediaType: 'image/png' } } }).name, /^image-\d+\.png$/)
  const reg = { rootsForUser: () => ['/ws/a'], homePath: () => '/ws/a' }
  assert.equal(us.resolveWorkspacePath({ sessionId: 's1', user: { username: 'a' }, reg, sessionCache: new Map([['s1', { cwd: '/ws/a/sub' }]]), ledger: {} }), '/ws/a/sub')
  assert.equal(us.resolveWorkspacePath({ sessionId: 'sX', user: { username: 'a' }, reg, sessionCache: new Map([['sX', { cwd: '/ws/b' }]]), ledger: {} }), '/ws/a')
})

test('登录设备采集与 dsh 浏览器指纹关联', async () => {
  const dm = await import('../lib/features/rbac/lib/device-meta.js')
  const payload = Buffer.from(JSON.stringify({
    version: 1, deviceKind: 'browser', nonce: 'NONCE123', authority: 'localhost:9998', loginAt: 1,
  })).toString('base64url')
  const req = {
    headers: {
      cookie: `dsh-auth-abc=v1.${payload}.sig; other=1`,
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
      'sec-ch-ua-platform': '"macOS"',
      'x-real-ip': '192.168.1.7',
    },
    socket: { remoteAddress: '127.0.0.1' },
  }
  const meta = dm.collectDeviceMeta(req)
  assert.equal(meta.dshNonce, 'NONCE123')
  assert.equal(meta.authority, 'localhost:9998')
  assert.equal(meta.deviceKind, 'browser')
  assert.equal(meta.deviceLabel, 'macOS · Google Chrome 131')
  assert.equal(meta.clientIp, '192.168.1.7')

  const plain = dm.collectDeviceMeta({
    headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1' },
    socket: { remoteAddress: '::ffff:10.0.0.2' },
  })
  assert.equal(plain.dshNonce, '')
  assert.equal(plain.deviceLabel, 'iOS · Safari 17')
  assert.equal(plain.deviceKind, 'phone')
  assert.equal(plain.clientIp, '10.0.0.2')
})

test('会话设备信息落库与存量库补列', async () => {
  const { Db } = await import('../lib/features/rbac/lib/db.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-easy-account-sess-'))
  try {
    const file = path.join(tmp, 'a.db')
    const legacy = new DatabaseSync(file)
    legacy.exec('CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)')
    legacy.close()
    const db = new Db(file)
    db.ensure({ username: 'admin', password: 'pw123456', warn: null })
    const uid = db.findUser('admin').id
    const t1 = db.createSession(uid, 60000, {
      deviceLabel: 'macOS · Chrome 131', deviceKind: 'browser', clientIp: '192.168.1.7',
      dshNonce: 'NONCE1', authority: 'localhost:9998',
    })
    const t2 = db.createSession(uid, 60000, { deviceLabel: 'iOS · Safari 17', deviceKind: 'phone', clientIp: '10.0.0.2' })
    const rows = db.listSessions(uid)
    assert.equal(rows.length, 2)
    const s1 = rows.find(r => r.dshNonce === 'NONCE1')
    assert.equal(s1.deviceLabel, 'macOS · Chrome 131')
    assert.equal(s1.clientIp, '192.168.1.7')
    assert.equal(s1.authority, 'localhost:9998')
    assert.equal(db.userByToken(t1).username, 'admin')
    db.dropSessionByHash(s1.id)
    assert.equal(db.userByToken(t1), null)
    assert.equal(db.userByToken(t2).username, 'admin')
    assert.equal(db.listSessions(uid)[0].deviceLabel, 'iOS · Safari 17')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('新建用户实时触发默认工作区开通（创建事件钩子）', async () => {
  const { rbac } = await import('../lib/features/rbac/lib/service.js')
  const created = []
  const detach = rbac.onUserCreated(u => created.push(u))
  // 不落真实库：验证 service.createUser 成功后按 {id, username, roleId} 广播
  rbac.db = { createUser: () => ({ id: 99 }) }
  try {
    assert.deepEqual(rbac.createUser('zhouziheng', 'pw123456', 2), { id: 99 })
    assert.deepEqual(created, [{ id: 99, username: 'zhouziheng', roleId: 2 }])
  } finally {
    rbac.db = null
    detach()
  }
  const ws = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'index.js'), 'utf8')
  assert.match(ws, /rbac\.onUserCreated\(/)
  assert.match(ws, /reg\.ensureHome\(user\)/)
})

test('兼容 dsh 0.4 工作区 v3 账本（environments 多目录，主目录取首项）', async () => {
  const { workspaceRowsFromLedger, idToPathMap, pathToIdMap } = await import('../lib/features/workspace/lib/ledger.js')
  const { sessionPathFromLedger } = await import('../lib/features/workspace/lib/upload-sync.js')
  const v3 = {
    unit: { name: 'workspace', version: 3 },
    tables: {
      environments: {
        env1: { resources: [{ kind: 'dir', path: '/Users/easy/.dsh/workspaces/admin' }, { kind: 'dir', path: '/extra/project' }], createdAt: 'x', updatedAt: 'x' },
        env2: { resources: [{ kind: 'dir', path: '/Users/easy/.dsh/workspaces/zhouziheng' }], createdAt: 'x', updatedAt: 'x' },
      },
      workspaces: {
        w1: { title: 'admin 的工作区', defaultEnvironmentId: 'env1', sessionIds: ['s1'], createdAt: 'x', updatedAt: 'x' },
        w2: { title: 'zhouziheng 的工作区', defaultEnvironmentId: 'env2', sessionIds: ['s2'], createdAt: 'x', updatedAt: 'x' },
      },
    },
  }
  const rows = workspaceRowsFromLedger(v3)
  assert.equal(rows.length, 2)
  assert.equal(rows.find(r => r.id === 'w1').path, '/Users/easy/.dsh/workspaces/admin')
  assert.equal(idToPathMap(v3).get('w2'), '/Users/easy/.dsh/workspaces/zhouziheng')
  assert.equal(pathToIdMap(v3).get('/Users/easy/.dsh/workspaces/admin'), 'w1')
  assert.equal(sessionPathFromLedger(v3, 's2'), '/Users/easy/.dsh/workspaces/zhouziheng')
  assert.equal(sessionPathFromLedger(v3, 'unknown'), null)
  // v2 旧格式仍可读
  const v2 = { tables: { workspaces: { w1: { path: '/old/admin', sessionIds: ['s1'] } } } }
  assert.equal(workspaceRowsFromLedger(v2)[0].path, '/old/admin')
})

test('dsh 0.4 workspaceFiles location.path 纳入工作区路径围栏', async () => {
  const src = fs.readFileSync(path.join(root, 'lib', 'features', 'workspace', 'lib', 'gate.js'), 'utf8')
  assert.match(src, /startsWith\('workspaceFiles\/'\)/)
  const { createPolicy } = await import('../lib/features/workspace/lib/gate.js')
  const ws = '/Users/easy/.dsh/workspaces/bob'
  const reg = { rootsForUser: () => [ws] }
  const policy = createPolicy({ registry: reg, mode: 'enforce' })
  const caller = { user: { id: 2, username: 'bob' } }
  const outside = policy._debug.targetsOf('workspaceFiles/read', { sessionId: 's1', location: { path: '/Users/easy/.ssh/id_rsa' } })
  assert.deepEqual(outside.paths, ['/Users/easy/.ssh/id_rsa'])
  const inside = policy._debug.targetsOf('workspaceFiles/read', { sessionId: 's1', location: { path: ws + '/note.md' } })
  assert.deepEqual(inside.paths, [ws + '/note.md'])
})

test('0.4 多目录写面按本人姓名根裁决，目录选择器缺省停在姓名层', async () => {
  const { createPolicy } = await import('../lib/features/workspace/lib/gate.js')
  const base = '/ws/bob', main = base + '/main', other = '/ws/alice/main'
  const reg = { rootsForUser: () => [base], allowRoot: () => base, homePath: () => main }
  const policy = createPolicy({
    registry: reg,
    mode: 'enforce',
    hooks: { environmentAllowed: (caller, envId) => envId === 'envBob' },
  })
  const caller = { user: { id: 2, username: 'bob' } }
  assert.equal(await policy._debug.decide('workspace/updateEnvironment', { args: {
    environmentId: 'envBob', resources: [{ kind: 'dir', path: main }, { kind: 'dir', path: base + '/项目A' }],
  } }, caller), null)
  const badPath = await policy._debug.decide('workspace/updateEnvironment', { args: {
    environmentId: 'envBob', resources: [{ kind: 'dir', path: other }],
  } }, caller)
  assert.equal(badPath.deny.code, 'easy-workspace/forbidden-path')
  const badEnv = await policy._debug.decide('workspace/updateEnvironment', { args: {
    environmentId: 'envAlice', resources: [{ kind: 'dir', path: main }],
  } }, caller)
  assert.equal(badEnv.deny.code, 'easy-workspace/forbidden-environment')
  const badCheck = await policy._debug.decide('workspace/checkResources', { args: {
    resources: [{ kind: 'dir', path: '/etc' }],
  } }, caller)
  assert.equal(badCheck.deny.code, 'easy-workspace/forbidden-path')
  const pick = await policy._debug.decide('directoryPicker/list', { args: {} }, caller)
  assert.equal(pick.rewrite.args.path, base, '目录选择器开门到姓名层，不是 main')
})

test('0.4 workspace/follow v3 全帧整形：工作区、环境与增量帧均不漏越界项', async () => {
  const { createPolicy } = await import('../lib/features/workspace/lib/gate.js')
  const base = '/ws/bob', main = base + '/main', other = '/ws/alice/main'
  const policy = createPolicy({ registry: { rootsForUser: () => [base] }, mode: 'enforce' })
  const caller = { user: { id: 2, username: 'bob' } }
  const wBob = { workspaceId: 'wBob', defaultEnvironmentId: 'eBob', path: main, title: 'bob 的工作区', sessionIds: [] }
  const wAlice = { workspaceId: 'wAlice', defaultEnvironmentId: 'eAlice', path: other, title: 'alice 的工作区', sessionIds: [] }
  const eBob = { environmentId: 'eBob', resources: [{ kind: 'dir', path: main }] }
  const eAlice = { environmentId: 'eAlice', resources: [{ kind: 'dir', path: other }] }
  const frames = [
    { type: 'baseline', value: { items: [wBob, wAlice], environments: [eBob, eAlice], archivedSessionIds: [], pinnedSessionIds: [] } },
    { type: 'environment', environment: eAlice },
    { type: 'environment', environment: eBob },
    { type: 'order', workspaceIds: ['wBob', 'wAlice'] },
    { type: 'remove', workspaceId: 'wAlice' },
    { type: 'remove', workspaceId: 'wBob' },
  ]
  const out = []
  for await (const f of policy.wrapDownlink('workspace/follow', {}, (async function* () {
    for (const f of frames) yield f
  })(), caller)) out.push(f)
  assert.equal(out.length, 4)
  assert.deepEqual(out[0].value.items.map(w => w.workspaceId), ['wBob'])
  assert.deepEqual(out[0].value.environments.map(e => e.environmentId), ['eBob'])
  assert.equal(out[1].environment.environmentId, 'eBob')
  assert.deepEqual(out[2].workspaceIds, ['wBob'])
  assert.equal(out[3].workspaceId, 'wBob')
})

test('设置中心管理员页签名单覆盖所有非公开 tab', async () => {
  const src = fs.readFileSync(path.join(root, 'lib/client-src/settings.js'), 'utf8')
  const m = src.match(/var ADMIN_ONLY_TABS = \{([\s\S]*?)\}/)
  assert.ok(m, '应存在 ADMIN_ONLY_TABS')
  const adminIds = new Set([...m[1].matchAll(/'([^']+)': true/g)].map(x => x[1]))
  const pluginsDir = path.dirname(root)
  const PUBLIC_TABS = new Set(['dsh-easy-account', 'easy-workspace', 'easy-official-settings'])
  const found = new Set()
  
  // 扫描同级插件目录（本地开发环境）
  const siblings = fs.readdirSync(pluginsDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
  
  // CI 环境只有一个仓库，跳过同级扫描；本地开发环境有完整插件集合
  const isCI = siblings.length <= 1
  if (!isCI) {
    for (const entry of siblings) {
      const f = path.join(pluginsDir, entry.name, 'lib', 'client.js')
      if (!fs.existsSync(f)) continue
      const code = fs.readFileSync(f, 'utf8')
      for (const r of code.matchAll(/name:\s*[`']easy-settings\.tab[`'],\s*id:\s*[`']([^`']+)[`']/g)) found.add(r[1])
    }
  }
  
  // 至少扫描到本仓库的页签
  const ownClient = path.join(root, 'lib/client.js')
  if (fs.existsSync(ownClient)) {
    const code = fs.readFileSync(ownClient, 'utf8')
    for (const r of code.matchAll(/name:\s*[`']easy-settings\.tab[`'],\s*id:\s*[`']([^`']+)[`']/g)) found.add(r[1])
  }
  
  // 本地开发环境要求至少 7 个页签；CI 环境只检查本仓库的页签
  if (!isCI) {
    assert.ok(found.size >= 7, '应扫描到已注册的设置页签')
  }
  assert.ok(found.size >= 1, '至少应扫描到本仓库的设置页签')
  
  for (const id of found) {
    if (!PUBLIC_TABS.has(id)) assert.ok(adminIds.has(id), `管理员 tab ${id} 未列入 ADMIN_ONLY_TABS`)
  }
  // 外部安装、不在本仓的插件页签也须显式列出
  for (const id of ['easy-fw-tools']) assert.ok(adminIds.has(id), `管理员 tab ${id} 未列入 ADMIN_ONLY_TABS`)
})

test('图片/视频生成的管理员门禁覆盖远程方法与 host 工具两面', async () => {
  const { configFromEnv, decide, decideTool } = await import('../lib/features/admin-lock/lib/policy.js')
  const cfg = configFromEnv({})
  for (const ns of ['dsh-easy-genimage/', 'dsh-easy-genvideo/']) {
    assert.ok(cfg.adminOnly.includes(ns), `远程方法前缀 ${ns} 应仅管理员`)
    const hit = decide(ns + 'saveConfig', {}, { admin: false }, cfg)
    assert.equal(hit.code, 'easy-admin-lock/admin-only')
    assert.equal(decide(ns + 'snapshot', {}, { admin: true }, cfg), null)
  }
  for (const tool of ['easy_image_generate', 'easy_video_generate', 'easy_video_status', 'easy_video_cancel', 'easy_video_extract_frame']) {
    assert.ok(cfg.adminTools.includes(tool), `工具 ${tool} 应仅管理员`)
    const hit = decideTool(tool, { admin: false }, cfg)
    assert.equal(hit.code, 'easy-admin-lock/admin-only-tool')
    assert.equal(decideTool(tool, { admin: true }, cfg), null)
  }
  assert.equal(decideTool('bash', { admin: false }, cfg), null)
  const src = fs.readFileSync(path.join(root, 'lib/features/admin-lock/index.js'), 'utf8')
  assert.match(src, /ctx\.on\('tools\/execute'/)
  assert.match(src, /rbacMod\.ownerOfSession/)
})

test('工具前置闸按实时角色回收老会话完全权限与插件写动作，保留普通工具自审', async () => {
  const { configFromEnv, decidePreExec } = await import('../lib/features/admin-lock/lib/policy.js')
  const cfg = configFromEnv({})
  assert.ok(cfg.adminEndpoints.includes('permissionPresets/set'), '堵住 RPC 自行切权限档的后门')
  // 存量 danger-full-access 老会话：任何工具都不放行，直到用户切回可用档
  for (const name of ['bash', 'edit', 'plugin_manager']) {
    const hit = decidePreExec({ name, args: { action: 'list_bundles' }, preset: 'danger-full-access' }, { admin: false }, cfg)
    assert.equal(hit.code, 'easy-admin-lock/preset-locked', `${name} 应被完全权限档拦下`)
    assert.equal(decidePreExec({ name, args: {}, preset: 'danger-full-access' }, { admin: true }, cfg), null)
  }
  assert.equal(decidePreExec({ name: 'bash', args: {}, preset: 'custom' }, { admin: false }, cfg).code, 'easy-admin-lock/preset-locked')
  // 合规档内普通工具照常放行（审批弹窗由官方链处理，用户可自己批）
  for (const preset of ['workspace-write', 'read-only', null]) {
    assert.equal(decidePreExec({ name: 'bash', args: {}, preset }, { admin: false }, cfg), null)
    assert.equal(decidePreExec({ name: 'plugin_manager', args: { action: 'list_bundles' }, preset }, { admin: false }, cfg), null)
  }
  // 即使权限档合规，非管理员也不能用 plugin_manager 装卸插件
  for (const action of ['install_bundle', 'remove_bundle', 'set_bundle', 'set_plugin', 'set_version_exemption']) {
    const hit = decidePreExec({ name: 'plugin_manager', args: { action }, preset: 'workspace-write' }, { admin: false }, cfg)
    assert.equal(hit.code, 'easy-admin-lock/admin-only-tool', `${action} 应仅管理员`)
    assert.equal(decidePreExec({ name: 'plugin_manager', args: { action }, preset: 'workspace-write' }, { admin: true }, cfg), null)
  }
  const src = fs.readFileSync(path.join(root, 'lib/features/admin-lock/index.js'), 'utf8')
  assert.match(src, /ctx\.on\('tools\/pre-execute'/)
  assert.match(src, /presets\.current\(session\)/)
  assert.match(src, /kind: 'deny'/)
})

test('registry 代理单例转发 ownerForPath（运行时归属反查依赖）', async () => {
  // 2026-12-29 回归：代理白名单漏转发 ownerForPath，运行时 typeof undefined，
  // easy-always-allow 的喂养反查静默走兜底（真类单测全绿也抓不到）。
  const mod = await import('../lib/features/workspace/index.js')
  assert.equal(typeof mod.registry.ownerForPath, 'function', '代理必须转发 ownerForPath')
  assert.equal(typeof mod.registry.canAccessCwd, 'function')
  assert.equal(typeof mod.registry.workspaceForPath, 'function')
})
