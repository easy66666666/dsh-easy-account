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
    assert.equal(row.path, path.join(tmp, 'workspaces', 'admin'))
    assert.equal(row.name, 'admin 的工作区', '默认工作区名应带账号名')
    assert.ok(fs.existsSync(row.path), '默认工作区目录应已创建')
    assert.equal(reg.ensureHome(admin).id, row.id, '重复调用应幂等')
    assert.equal(reg.rootsForUser(admin), null, '管理员路径执法仍不受限')
    assert.equal(reg.canAccessCwd(admin, '/any/other/path'), true)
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
  assert.match(src, /r\.dshWorkspaceId == null && reg\.isNamespaceRoot\(r\.path\)/)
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
