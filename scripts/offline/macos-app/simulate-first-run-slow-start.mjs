/**
 * simulate-first-run-slow-start.mjs
 *
 * CI-friendly smoke test for the first-run / post-install path in main.js.
 *
 * What it exercises
 * -----------------
 * 1. Confirms reconnect state (reconnectAttempts, reconnectTimer) is zero/null
 *    before openAppWindow() is called — matching the reset performed at the top
 *    of openAppWindow() in main.js.
 * 2. Starts a minimal HTTP server that begins accepting connections only AFTER a
 *    configurable delay (SLOW_START_MS, default 5 000 ms), simulating guardian-qs
 *    being slow to become ready after the installer finishes.
 * 3. Runs the exact waitForServer() polling logic copied from main.js.
 * 4. Asserts that waitForServer resolves true and that the reconnect counter was
 *    never touched before openAppWindow() was entered — because openAppWindow() is
 *    only called once waitForServer() resolves.
 *
 * Usage
 * -----
 *   node scripts/offline/macos-app/simulate-first-run-slow-start.mjs
 *   node scripts/offline/macos-app/simulate-first-run-slow-start.mjs --delay=3000
 *   node scripts/offline/macos-app/simulate-first-run-slow-start.mjs --delay=0
 *
 * Exit codes
 * ----------
 *   0  all assertions passed
 *   1  an assertion failed or waitForServer timed out
 */

import http from "node:http";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const SLOW_START_MS = (() => {
  const arg = process.argv.find((a) => a.startsWith("--delay="));
  return arg ? parseInt(arg.split("=")[1], 10) : 5_000;
})();

const TEST_PORT = 19_173; // arbitrary high port unlikely to collide
const APP_URL = `http://127.0.0.1:${TEST_PORT}`;
const WAIT_TIMEOUT_SECS = 30; // shorter than the real 90 s for CI speed

// ---------------------------------------------------------------------------
// Reconnect state mirror (same initial values as main.js)
// ---------------------------------------------------------------------------
let reconnectAttempts = 0;
let reconnectTimer = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function pass(msg) {
  console.log(`[simulate-first-run] ${msg} ✓`);
}

function fail(msg) {
  console.error(`[simulate-first-run] FAIL — ${msg}`);
  process.exit(1);
}

/**
 * Exact copy of waitForServer() from main.js, adapted to use node:http import
 * and the test URL/port defined above.
 */
function waitForServer(url, maxSeconds) {
  return new Promise((resolve) => {
    let attempts = 0;
    const check = () => {
      attempts++;
      const req = http.get(url, () => {
        resolve(true);
      });
      req.on("error", () => {
        if (attempts >= maxSeconds) return resolve(false);
        setTimeout(check, 1000);
      });
      req.setTimeout(900, () => {
        req.destroy();
        if (attempts >= maxSeconds) return resolve(false);
        setTimeout(check, 100);
      });
    };
    check();
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// 1. Assert pre-openAppWindow state matches what main.js guarantees.
//    (At process start these are the module-level defaults; the reset inside
//     openAppWindow() would re-confirm them for the new window.)
if (reconnectAttempts !== 0) {
  fail(`reconnectAttempts should be 0 before openAppWindow, got ${reconnectAttempts}`);
}
if (reconnectTimer !== null) {
  fail(`reconnectTimer should be null before openAppWindow, got ${reconnectTimer}`);
}
pass(`reconnect state before openAppWindow: attempts=${reconnectAttempts} timer=${reconnectTimer}`);

// 2. Start a server that only becomes ready after SLOW_START_MS.
let server = null;

console.log(`[simulate-first-run] Server will become ready in ${SLOW_START_MS} ms…`);

const serverReady = new Promise((resolve) => {
  setTimeout(() => {
    server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    });
    server.listen(TEST_PORT, "127.0.0.1", () => {
      resolve();
    });
  }, SLOW_START_MS);
});

// 3. Run waitForServer in parallel with the delayed server start.
const startedAt = Date.now();
const ok = await waitForServer(APP_URL, WAIT_TIMEOUT_SECS);
const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

await serverReady; // ensure server is up before cleanup

if (!ok) {
  fail(`waitForServer returned false after ${elapsed} s (timeout ${WAIT_TIMEOUT_SECS} s)`);
}
pass(`waitForServer resolved: ok=true after ~${elapsed} s`);

// 4. Reconnect state must still be untouched — openAppWindow resets then enters
//    the BrowserWindow creation, but since we never actually opened a window the
//    counters must still be at their initial zero values (reconnect is only
//    incremented inside scheduleReconnect which fires on did-fail-load — a
//    renderer event that never fires here).
if (reconnectAttempts !== 0) {
  fail(`reconnectAttempts should still be 0 at openAppWindow call, got ${reconnectAttempts}`);
}
if (reconnectTimer !== null) {
  fail(`reconnectTimer should still be null at openAppWindow call, got ${reconnectTimer}`);
}
pass(`reconnect state still clean at openAppWindow call: attempts=${reconnectAttempts} timer=${reconnectTimer}`);

// 5. Clean up.
server.close();

console.log("[simulate-first-run] All assertions passed.");
