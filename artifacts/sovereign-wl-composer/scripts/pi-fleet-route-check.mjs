import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

assert(
  appSource.includes('import PiFleetPage from \'@/pages/pi-fleet\';'),
  'App.tsx no longer imports the Pi Fleet page',
);
assert(
  appSource.includes('<Route path="/pi-fleet" component={PiFleetPage} />'),
  'the /pi-fleet route is missing from the application router',
);
assert(
  pageSource.includes('data-testid="pi-fleet-preparation-notice"'),
  'the page does not expose its preparation-mode notice',
);
assert(
  pageSource.includes('Live fleet evidence is not connected to this workspace'),
  'the page is missing its live-evidence boundary warning',
);

console.log('Pi Fleet route check passed.');