import test from 'node:test';
import assert from 'node:assert/strict';
import { applyUpdate, loadWorkspace, ownerId } from './workspace-scope.ts';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test('two accounts never see each other\'s config', () => {
  const s = mem(); const a = ownerId('user_a'); const b = ownerId('user_b');
  applyUpdate(s, a, loadWorkspace(s, a), { organizationName: 'Account A Org', enabledModuleIds: ['kojie-tools'] });
  const seenByB = loadWorkspace(s, b);
  assert.notEqual(seenByB.organizationName, 'Account A Org');
  assert.deepEqual(seenByB.enabledModuleIds, ['guardian-crm', 'ai-governance']);
  assert.equal(loadWorkspace(s, a).organizationName, 'Account A Org');
  assert.equal(loadWorkspace(s, ownerId(null)).organizationName, 'Guardian Posse');
});

test('legacy global keys are never imported into any account', () => {
  const s = mem();
  s.setItem('sovereign_wl_workspace_config_v2', JSON.stringify({ organizationName: 'Legacy Leak' }));
  s.setItem('sovereign_wl_workspace_config', JSON.stringify({ organizationName: 'Legacy Leak' }));
  assert.notEqual(loadWorkspace(s, ownerId('user_a')).organizationName, 'Legacy Leak');
  assert.notEqual(loadWorkspace(s, ownerId(null)).organizationName, 'Legacy Leak');
});

test('two preview slugs keep isolated module selections for one owner', () => {
  const s = mem(); const o = ownerId('user_a');
  let c = applyUpdate(s, o, loadWorkspace(s, o), { workspaceSlug: 'alpha-ws' });
  c = applyUpdate(s, o, c, { enabledModuleIds: ['kojie-tools'] });
  c = applyUpdate(s, o, c, { workspaceSlug: 'beta-ws' });
  assert.deepEqual(c.enabledModuleIds, ['guardian-crm', 'ai-governance']);
  c = applyUpdate(s, o, c, { enabledModuleIds: ['forward-plan'] });
  c = applyUpdate(s, o, c, { workspaceSlug: 'alpha-ws' });
  assert.deepEqual(c.enabledModuleIds, ['kojie-tools']);
  assert.equal(loadWorkspace(s, o).workspaceSlug, 'alpha-ws');
});

test('in-progress invalid slug is not persisted', () => {
  const s = mem(); const o = ownerId('user_a');
  const c = applyUpdate(s, o, loadWorkspace(s, o), { workspaceSlug: 'Bad Slug!' });
  assert.equal(c.workspaceSlug, 'Bad Slug!');
  assert.ok(![...s.m.keys()].some(k => k.includes('Bad Slug')));
});
