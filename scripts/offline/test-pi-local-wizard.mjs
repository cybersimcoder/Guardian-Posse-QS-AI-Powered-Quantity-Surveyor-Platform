#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('./pi-local-wizard.html', import.meta.url), 'utf8');
const pi2Installer = await readFile(new URL('../spiderclaw-pi/pi2-field-agent.sh', import.meta.url), 'utf8');

assert.match(html, /id="hub-url-input"/, 'editable Hub URL input remains available');
assert.match(html, /id="node-id-input"/, 'editable operational node ID input remains available');
assert.match(html, /const NODE_ID\s*=\s*'__NODE_ID__'/, 'the local wizard consumes the configured node ID injected by its launcher');
assert.match(html, /let nodeId = NODE_ID/, 'the injected node ID remains the initial wizard identity');
assert.match(html, /document\.getElementById\('node-id-input'\)\.value = nodeId/,
  'the configured node ID is displayed in the editable field rather than replaced with a product default');
for (const route of [
  '/api/pi/network/scan',
  '/api/pi/network/firewall/allow',
  '/api/pi/network/firewall/deny',
  '/api/pi/register',
]) {
  assert.ok(html.includes(route), `wizard route remains unchanged: ${route}`);
}

assert.match(html, /pi1-sovereign/);
assert.match(html, /pi2-pentesting/);
assert.match(html, /not confirmed physical Pi IDs/);
assert.match(html, /An existing Pi may use another ID/);
assert.match(html, /Signed Pi identity requires a separate enrollment process/);
assert.match(html, /no persistent offline queue/);

assert.doesNotMatch(html, /aa:bb:cc:dd:ee:/, 'no fabricated scan MAC addresses remain');
assert.doesNotMatch(html, /showing cached scan|queued offline|Queued \(Hub offline\)|queuedAt/,
  'wizard must not claim cached or queued work without a persistent queue');
assert.match(html, /if \(!data \|\| !Array\.isArray\(data\.devices\) \|\|/,
  'invalid scan responses fail explicitly');
assert.match(html, /status\.textContent = `Network scan failed:/,
  'scan errors are rendered as text');
assert.match(html, /status\.replaceChildren\([\s\S]*?Nothing was registered or queued/,
  'registration failures are rendered safely and clearly');
assert.doesNotMatch(html, /innerHTML\s*=\s*`[^`]*\$\{(?:e|error)\.message/,
  'untrusted error messages are never interpolated into HTML');

const registrationCatch = html.match(/async function registerNode\(\)[\s\S]*?\n  \}\n\n  \/\/ ── Step 4/);
assert.ok(registrationCatch, 'registration handler exists');
const failureBranch = registrationCatch[0].split('} catch (e) {')[1];
assert.ok(failureBranch, 'registration failure branch exists');
assert.doesNotMatch(failureBranch, /setTimeout|goStep\(4\)/,
  'registration failure must not advance to the success screen');
assert.match(registrationCatch[0], /if \(!res\.ok\)/,
  'non-successful registration POST responses are rejected');

assert.match(pi2Installer, /--node-id\) NODE_ID_OVERRIDE=/, 'legacy installer accepts an explicit operator-selected ID');
assert.match(pi2Installer, /EXISTING_NODE_ID="\$\{NODE_ID:-\}"/, 'legacy installer preserves an injected existing ID');
assert.match(pi2Installer, /sed -n 's\/\^NODE_ID=\/\/p' "\$CONFIG_FILE"/,
  'legacy installer reads the previously configured ID without sourcing configuration');
assert.match(pi2Installer, /NODE_ID="\$\{EXISTING_NODE_ID:-\$\{NODE_ID_OVERRIDE:-pi2-pentesting\}\}"/,
  'canonical pi2-pentesting is used only when no explicit or saved ID exists');
assert.match(pi2Installer, /refusing to rename this Pi/,
  'legacy installer rejects an explicit identity change when an ID is already configured');

console.log('pi-local-wizard static smoke tests passed');