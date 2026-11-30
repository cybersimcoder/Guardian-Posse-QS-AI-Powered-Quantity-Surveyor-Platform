import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { CUSTOMER_WORKSPACE_NAV, RETIRED_COMPOSER_ROUTES } from './production-navigation';

test('production navigation exposes governance alongside operational customer paths', () => {
  assert.deepEqual(CUSTOMER_WORKSPACE_NAV.map(item => item.href), ['/launch', '/customer-access', '/brand', '/communications', '/nucleus-verigate', '/pi-fleet', '/governance', '/setup']);
  assert.equal(CUSTOMER_WORKSPACE_NAV.some(item => /customer|preview|automations|SOC 2/i.test(item.label)), false);
  const sidebar = readFileSync(new URL('../components/layout/sidebar.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(sidebar, /href="\/products"/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /path="\/nucleus-verigate" component=\{NucleusVeriGatePage\}/);
});
test('retired pages redirect to working customer paths, rather than losing bookmarks', () => {
  const paths = new Set<string>(CUSTOMER_WORKSPACE_NAV.map(item => item.href));
  for (const route of RETIRED_COMPOSER_ROUTES) assert.ok(paths.has(route.destination));
  assert.deepEqual(RETIRED_COMPOSER_ROUTES.map(route => route.path), ['/modules', '/automations', '/security', '/compliance']);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /<Route path="\/"><Redirect to="\/launch" replace/);
  assert.match(app, /RETIRED_COMPOSER_ROUTES\.map/);
});
test('removed pages are not bundled and real branding does not depend on local preview state', () => {
  for (const page of ['overview', 'modules', 'automations', 'security', 'compliance', 'brand'])
    assert.equal(existsSync(new URL(`../pages/${page}.tsx`, import.meta.url)), false, page);
  const branding = readFileSync(new URL('../pages/customer-branding.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(branding, /useWorkspaceStore|INITIAL_MODULES|updateConfig/);
  for (const operation of ['api.me()', 'api.logo(slug)', 'api.uploadLogo(target', 'validateLogo(file)', "role !== 'superuser'", 'applyBfsLogo'])
    assert.ok(branding.includes(operation), operation);
});
