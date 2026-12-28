// 审批闸 / 总是允许 / 会话归属的安全收口单测（纯逻辑，无宿主依赖）。
import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { WorkspaceRegistry } from '../lib/features/workspace/lib/registry.js'
import { decideAlwaysAllowAdd } from '../lib/features/always-allow/lib/rules.js'
import { createApprovalGate, isSandboxEscalation } from '../lib/features/rbac/lib/approval-gate.js'

test('会话路径归属认出姓名根与姓名下未登记目录，命名空间外不猜', () => {
  const file = path.join(os.tmpdir(), `ws-sec-${process.pid}-${Date.now()}.json`)
  const root = path.join(os.tmpdir(), 'ws-root')
  const reg = new WorkspaceRegistry(file, root)
  reg.rows.push({ id: 1, name: 'zhangjing 的工作区', ownerId: 6, ownerName: 'zhangjing', path: path.join(root, 'zhangjing', 'main'), createdAt: 1 })

  assert.deepEqual(reg.ownerForPath(path.join(root, 'zhangjing', 'main')),
    { ownerName: 'zhangjing', wsPath: path.join(root, 'zhangjing', 'main'), wsName: 'zhangjing 的工作区' })
  // 会话 cwd 停在姓名层（目录选择器缺省层）：仍认成 zhangjing
  assert.deepEqual(reg.ownerForPath(path.join(root, 'zhangjing')),
    { ownerName: 'zhangjing', wsPath: path.join(root, 'zhangjing'), wsName: null })
  // 姓名下的自定义子目录未登记：仍认成 zhangjing
  assert.deepEqual(reg.ownerForPath(path.join(root, 'zhangjing', 'proj-a')),
    { ownerName: 'zhangjing', wsPath: path.join(root, 'zhangjing', 'proj-a'), wsName: null })
  // 命名空间外（额外目录 / 根本身）：不猜
  assert.equal(reg.ownerForPath('/Users/easy/code'), null)
  assert.equal(reg.ownerForPath(root), null)
  assert.equal(reg.ownerForPath('relative/path'), null)
})

test('普通用户禁「到处允许」，工作区内的 edit/bash 仍可设工作区档', () => {
  const ownerOf = sid => sid === 's1'
    ? { ns: 'zhangjing', wsPath: '/root/zhangjing', wsName: null }
    : sid === 'other' ? { ns: 'admin', wsPath: '/root/admin/main' } : null

  // 到处允许（显式 scope=user 或退化账户档）一律 403
  const u1 = decideAlwaysAllowAdd({ ns: 'zhangjing', isAdmin: false, body: { tool: 'edit', scope: 'user' }, ownerOf })
  assert.equal(u1.ok, false); assert.equal(u1.code, 403)
  const u2 = decideAlwaysAllowAdd({ ns: 'zhangjing', isAdmin: false, body: { tool: 'bash' }, ownerOf })
  assert.equal(u2.ok, false); assert.equal(u2.code, 403)

  // 工作区内 edit / bash 正常可用
  for (const tool of ['edit', 'bash']) {
    const d = decideAlwaysAllowAdd({ ns: 'zhangjing', isAdmin: false, body: { tool, sessionId: 's1' }, ownerOf })
    assert.equal(d.ok, true)
    assert.deepEqual(d.scope, { scope: 'workspace', wsPath: '/root/zhangjing', wsName: null })
  }
  // 别人的会话仍拒绝
  assert.equal(decideAlwaysAllowAdd({ ns: 'zhangjing', isAdmin: false, body: { tool: 'edit', sessionId: 'other' }, ownerOf }).error, '这不是你的会话')
  // 认不出工作区时不退化为账户档
  assert.equal(decideAlwaysAllowAdd({ ns: 'zhangjing', isAdmin: false, body: { tool: 'edit', sessionId: 'unknown' }, ownerOf }).ok, false)
  // 管理员保留账户档
  const a = decideAlwaysAllowAdd({ ns: 'admin', isAdmin: true, body: { tool: 'edit', scope: 'user' }, ownerOf })
  assert.equal(a.ok, true); assert.equal(a.scope, null)
})

test('审批闸：非管理员沙箱升级一律 direct reject，管理员不受限，普通沙箱内审批不拦', async () => {
  const audit = []
  const gate = createApprovalGate({
    lookupOwner: id => id === 's-zhang' ? 'zhangjing' : 'admin',
    isAdminOwner: name => name === 'admin',
    audit: r => audit.push(r),
  })
  const next = () => 'next'
  const req = (agentId, reason, toolName = 'edit') => ({ agent: { id: agentId }, reason, toolName })

  assert.equal(isSandboxEscalation('escalate sandbox to danger-full-access: edit ...'), true)
  assert.equal(await gate(req('s-zhang', 'escalate sandbox to danger-full-access: edit ...'), next), 'rejected')
  assert.equal(await gate(req('s-zhang', 'escalate sandbox to custom: bash ...', 'bash'), next), 'rejected')
  assert.equal(await gate(req('s-admin', 'escalate sandbox to danger-full-access: edit ...'), next), 'next')
  assert.equal(await gate(req('s-zhang', '允许本次操作使用 edit'), next), 'next')
  assert.equal(await gate(req('s-zhang', 'escalate sandbox to danger-full-access: plugin_manager {"action":"list_bundles"}', 'plugin_manager'), next), 'next')
  assert.equal(await gate(req('s-zhang', 'escalate sandbox to danger-full-access: plugin_manager {"action":"install_bundle"}', 'plugin_manager'), next), 'rejected')
  assert.equal(audit.length, 3)
})
