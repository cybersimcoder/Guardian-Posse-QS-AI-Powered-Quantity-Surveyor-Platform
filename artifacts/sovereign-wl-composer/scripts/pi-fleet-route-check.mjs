import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fleetScopeKey } from '../src/lib/pi-fleet-identity.mjs';
import { signedFleetSummary, signedReceiptStatusLabel } from '../src/lib/signed-fleet-presentation.mjs';

const artifactRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const appPath = join(artifactRoot, 'src', 'App.tsx');
const pagePath = join(artifactRoot, 'src', 'pages', 'pi-fleet.tsx');

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Pi Fleet route check failed: ${message}`);
  }
}

assert(existsSync(appPath), 'the application router is missing');
assert(existsSync(pagePath), 'the routed Pi Fleet page is missing');

const appSource = readFileSync(appPath, 'utf8');
const pageSource = readFileSync(pagePath, 'utf8');
const requestSource = readFileSync(join(artifactRoot, 'src', 'lib', 'fleet-request.ts'), 'utf8');
const hccPollSource = readFileSync(join(artifactRoot, '..', '..', 'scripts', 'offline', 'hcc-poll.sh'), 'utf8');

assert(
  appSource.includes('import PiFleetPage from \'@/pages/pi-fleet\';'),
  'App.tsx no longer imports the Pi Fleet page',
);
assert(
  appSource.includes('<Route path="/pi-fleet" component={PiFleetPage} />'),
  'the /pi-fleet route is missing from the application router',
);
assert(
  pageSource.includes("apiJson<FleetSnapshot>(`/hcc/fleet?wlId=${query}`)"),
  'the page no longer loads the protected workspace fleet snapshot',
);
assert(
  pageSource.includes("apiJson<{ commandId: string; crtaCr: string }>('/hcc/command'"),
  'the page no longer dispatches governed fleet commands',
);
assert(
  pageSource.includes("apiJson<{ nodeId: string; nodeArcSecret: string }>('/arc/enroll'"),
  'the page no longer exposes governed ARC enrollment',
);
assert(
  pageSource.includes("'/telemetry/signed-fleet/mine'") && pageSource.includes("'/telemetry/hub-local/signed-fleet/mine'"),
  'signed visibility must use the owner-scoped endpoint through authenticated apiJson',
);
assert(
  pageSource.includes('current.current === scope') &&
  pageSource.includes('setSignedResult(null)') &&
  pageSource.includes('useSyncExternalStore(subscribeAuth') &&
  pageSource.includes('<PiFleetContent key={scope}') &&
  requestSource.includes("credentials: options.local ? 'omit' : 'include'") &&
  !pageSource.includes('session.getToken') && !pageSource.includes('fleetIdentitySubject'),
  'account changes must clear and gate old in-flight signed results',
);
assert(
  !pageSource.includes("'/pi-telemetry/sovereignpi-fleet'") &&
  !pageSource.includes("'/telemetry/signed-fleet/global'"),
  'the workspace page must not use a global fleet endpoint',
);
assert(
  pageSource.includes("role === 'host'") && pageSource.includes("role === 'client'") &&
  pageSource.includes("Cloud receipts are not LAN discovery") &&
  pageSource.includes('/guardianposse-grid/pi-fleet'),
  'role and local discovery limits must be visible',
);
assert(
  pageSource.includes('freshnessSeconds') &&
  pageSource.includes('lastReceivedAt') &&
  pageSource.includes('lastIssuedAt') &&
  pageSource.includes('Retry owner-scoped receipts') &&
  pageSource.includes('Dedicated Pi 3 SpiderClaw enrollment is unsupported'),
  'signed receipt freshness, retry, and unsupported Pi 3 enrollment limits must be visible',
);
assert(
  pageSource.includes('legacy shared-bearer operational telemetry') &&
  pageSource.includes('not a node-signed receipt') &&
  pageSource.includes('authorized installation receipt feed') &&
  pageSource.includes('unsupported here'),
  'workspace presence, signed telemetry, installation receipts, and Pi 3 readiness must remain distinct',
);
assert(
  hccPollSource.includes('ACK_SEQUENCE_FILE') &&
  hccPollSource.includes('hcc:ack:v1:${ack}') &&
  hccPollSource.includes('ack_challenge') &&
  hccPollSource.includes('sequence') &&
  hccPollSource.includes('Signed ACK failed'),
  'the Pi poller must persist monotonic sequence numbers and sign challenge-bound acknowledgements',
);
const freshSummary = signedFleetSummary([
  { status: 'online' }, { status: 'stale' }, { status: 'enrolled' },
]);
assert(
  JSON.stringify(freshSummary) === JSON.stringify({ total: 3, recent: 1, stale: 1, enrolled: 1 }),
  'signed-fleet counts must reflect server-provided freshness statuses',
);
assert(signedReceiptStatusLabel('online') === 'Fresh signed receipt', 'fresh UI label is incorrect');
assert(signedReceiptStatusLabel('stale') === 'Stale receipt / freshness gap', 'stale UI label is incorrect');
assert(signedReceiptStatusLabel('enrolled') === 'Enrolled; offline / no verified receipt', 'enrollment UI label is incorrect');
assert(signedReceiptStatusLabel('revoked').includes('revoked'), 'revocations must be explicit');
assert(
  fleetScopeKey('clerk', 'user_a', 'workspace', 'cloud', true) !== fleetScopeKey('platform', 'user_a', 'workspace', 'cloud', true),
  'local and Clerk identities must remain separate',
);
const navigationSource = readFileSync(join(artifactRoot, 'src', 'lib', 'production-navigation.ts'), 'utf8');
assert(
  !existsSync(join(artifactRoot, 'src', 'pages', 'security.tsx')) &&
  navigationSource.includes("{ path: '/security', destination: '/pi-fleet' }") &&
  appSource.includes('RETIRED_COMPOSER_ROUTES.map'),
  'the static security page must stay retired while its bookmark opens governed operations',
);

console.log('Pi Fleet route check passed.');