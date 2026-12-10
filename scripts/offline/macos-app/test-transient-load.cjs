'use strict';

/**
 * Unit test: did-fail-load -300 (ERR_TOO_MANY_REDIRECTS) handler
 *
 * Verifies that the TRANSIENT_LOAD_CODES path in openAppWindow() behaves
 * correctly without starting a real Electron process or GUI.
 *
 * Run via:  node --test scripts/offline/macos-app/test-transient-load.cjs
 * Or:       pnpm --filter guardian-posse-offline run test
 */

const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');

// ---------------------------------------------------------------------------
// Build a minimal Electron mock that satisfies every require() call main.js
// makes at module-evaluation time.  We do this BEFORE requiring main.js.
// ---------------------------------------------------------------------------

/**
 * Create a fresh mock BrowserWindow + tracked call recorder.
 * Returns { MockBrowserWindow, lastInstance, loadURLCalls, loadFileCalls }.
 */
function makeBrowserWindowMock() {
  let instance = null;
  const loadURLCalls = [];
  const loadFileCalls = [];

  class MockBrowserWindow {
    constructor(_opts) {
      this._ee = new EventEmitter();
      this._ee.setMaxListeners(20);
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler: () => {},
        reload: () => {},
        reloadIgnoringCache: () => {},
      });
      this.webContents.setMaxListeners(20);
      instance = this;
    }

    loadURL(url) {
      loadURLCalls.push(url);
      return Promise.resolve();
    }

    loadFile(filePath, _opts) {
      loadFileCalls.push(filePath);
      return Promise.resolve();
    }

    isDestroyed() { return false; }
    isVisible()   { return true;  }
    isMinimized() { return false; }
    show()   {}
    hide()   {}
    focus()  {}
    restore(){}
    close()  {}

    on(event, fn) { this._ee.on(event, fn); return this; }
    once(event, fn) { this._ee.once(event, fn); return this; }
    emit(event, ...args) { this._ee.emit(event, ...args); }
  }

  return {
    MockBrowserWindow,
    getInstance: () => instance,
    loadURLCalls,
    loadFileCalls,
  };
}

// Build the mock and keep a stable reference so afterEach can reset counters.
const bwMock = makeBrowserWindowMock();

const mockElectron = {
  app: {
    isPackaged: false,
    name: 'guardian-posse-test',
    requestSingleInstanceLock: () => true,
    whenReady: () => ({ then: () => {} }),
    on: () => {},
    exit: () => {},
    quit: () => {},
    isQuitting: false,
  },
  BrowserWindow: bwMock.MockBrowserWindow,
  Tray: class { setToolTip(){} setContextMenu(){} on(){} },
  Menu: { buildFromTemplate: () => ({}), setApplicationMenu: () => {} },
  shell: { openExternal: () => {} },
  ipcMain: { on: () => {}, handle: () => {} },
  dialog: { showErrorBox: () => {}, showMessageBox: () => {} },
  nativeImage: { createFromPath: () => ({ resize: () => ({}) }) },
};

// ---------------------------------------------------------------------------
// Inject mocks before main.js is ever required.
// ---------------------------------------------------------------------------
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron')          return mockElectron;
  return originalLoad.apply(this, arguments);
};

// main.js reads the icon path and ENV_FILE via fs.existsSync at the top level.
// Patch fs.existsSync just for the duration of the require so those checks
// return plausible values without touching the real filesystem.
const origExistsSync = fs.existsSync;
fs.existsSync = (p) => {
  // Treat .env.offline as present (non-first-run path) so startServers is
  // NOT called at load time (app.whenReady is a no-op mock anyway).
  if (typeof p === 'string' && p.endsWith('.env.offline')) return true;
  // Icon file checks — return false (fallback to .png path, no actual file needed).
  if (typeof p === 'string' && p.endsWith('.ico')) return false;
  return origExistsSync(p);
};

process.env.NODE_ENV = 'test';
const mainModule = require('./main.js');

// Restore overrides now that main.js is loaded.
fs.existsSync = origExistsSync;
// Leave Module._load patched so any lazy requires inside main.js still resolve.

const { openAppWindow, APP_URL, isApprovedReleaseUrl, _getState, _resetState } = mainModule;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Open a fresh app window and return the mock BrowserWindow instance along
 * with a convenience function to fire did-fail-load on its webContents.
 *
 * We flush loadURLCalls / loadFileCalls as part of setup so each test
 * starts with a clean slate.
 */
function setup() {
  _resetState();
  bwMock.loadURLCalls.length = 0;
  bwMock.loadFileCalls.length = 0;

  openAppWindow();

  const win = bwMock.getInstance();
  assert.ok(win, 'BrowserWindow constructor must have been called');

  // The initial mainWindow.loadURL(APP_URL) fires synchronously inside
  // openAppWindow() — clear it so only handler-triggered calls are counted.
  bwMock.loadURLCalls.length = 0;

  /**
   * Emit did-fail-load on the mock webContents for the given error code,
   * as if Chromium fired it for APP_URL on the main frame.
   */
  function emitFailLoad(errorCode) {
    win.webContents.emit(
      'did-fail-load',
      {},                   // event object
      errorCode,
      `net::ERR_${errorCode}`,
      APP_URL,
      true,                 // isMainFrame
    );
  }

  /**
   * Emit did-navigate for APP_URL to simulate a successful reload that
   * resets transientReloadPending.
   */
  function emitNavigate() {
    win.webContents.emit('did-navigate', {}, APP_URL);
  }

  return { win, emitFailLoad, emitNavigate };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('first -300 calls loadURL(APP_URL) exactly once', () => {
  const { emitFailLoad } = setup();

  emitFailLoad(-300);

  assert.equal(
    bwMock.loadURLCalls.length,
    1,
    'loadURL should be called once after the first -300',
  );
  assert.equal(
    bwMock.loadURLCalls[0],
    APP_URL + "/jacob",
    'loadURL must be called with APP_URL',
  );
});

test('first -300 does NOT call scheduleReconnect (reconnectAttempts stays 0)', () => {
  const { emitFailLoad } = setup();

  emitFailLoad(-300);

  const state = _getState();
  assert.equal(
    state.reconnectAttempts,
    0,
    'reconnectAttempts must remain 0 — scheduleReconnect must not be called',
  );
  assert.equal(
    bwMock.loadFileCalls.length,
    0,
    'reconnecting.html must not be loaded — scheduleReconnect must not be called',
  );
});

test('second -300 while reload is in flight does NOT fire a second loadURL', () => {
  const { emitFailLoad } = setup();

  emitFailLoad(-300);
  // transientReloadPending is now true; the loadURL promise has not yet
  // settled (microtasks haven't run), so the guard is still active.
  const callsAfterFirst = bwMock.loadURLCalls.length;

  emitFailLoad(-300);

  assert.equal(
    bwMock.loadURLCalls.length,
    callsAfterFirst,
    'a second -300 while a reload is in flight must not queue another loadURL',
  );
  assert.equal(
    _getState().reconnectAttempts,
    0,
    'reconnectAttempts must still be 0 after the duplicate -300',
  );
});

test('after did-navigate resets the guard, a second -300 calls loadURL again (guard is stateless)', async () => {
  const { emitFailLoad, emitNavigate } = setup();

  // First redirect loop.
  emitFailLoad(-300);
  assert.equal(bwMock.loadURLCalls.length, 1, 'first -300 should call loadURL');
  assert.equal(_getState().transientReloadPending, true, 'pending flag set after first -300');

  // Simulate the successful reload that clears the flag.
  emitNavigate();
  // did-navigate resets synchronously.
  assert.equal(_getState().transientReloadPending, false, 'flag cleared after did-navigate');

  // Second, independent redirect loop.
  emitFailLoad(-300);
  assert.equal(
    bwMock.loadURLCalls.length,
    2,
    'a fresh -300 after a successful reload should call loadURL a second time',
  );
  assert.equal(
    _getState().reconnectAttempts,
    0,
    'reconnectAttempts must still be 0 — guard is stateless wrt connection-error counter',
  );
});

test('manual release source rejects credential-bearing and cross-origin redirect targets', () => {
  assert.equal(
    isApprovedReleaseUrl('https://github.com/kojie-works/guardian-posse/releases'),
    true,
  );
  assert.equal(
    isApprovedReleaseUrl('https://github.com:token@github.com/kojie-works/guardian-posse/releases'),
    false,
  );
  assert.equal(
    isApprovedReleaseUrl('https://github.com.evil.example/kojie-works/guardian-posse/releases'),
    false,
  );
  assert.equal(
    isApprovedReleaseUrl('http://github.com/kojie-works/guardian-posse/releases'),
    false,
  );
});
