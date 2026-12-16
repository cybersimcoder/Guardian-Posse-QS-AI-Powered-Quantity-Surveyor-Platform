/**
 * Guardian Posse — Offline Edition
 * Electron main process  (macOS + Windows)
 *
 * Responsibilities:
 *   1. On first launch, run the platform installer and show a native
 *      setup-progress window.
 *   2. Attach to an installed Mac Hub supervisor; start servers only for the
 *      standalone desktop profile.
 *   3. Open the app in an embedded BrowserWindow once the server is ready.
 *   4. Put a system-tray icon in the menu bar with Open / Quit options.
 *   5. On quit, cleanly stop all child processes.
 *
 * Build environment requirements (not enforced here):
 *   macOS  — see docs/offline-edition/MACOS_APP.md
 *   Windows — see docs/offline-edition/WINDOWS_APP.md
 */

const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  shell,
  ipcMain,
  dialog,
  nativeImage,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn, execFile } = require("child_process");
const { createOwnerWindowLoader } = require("./owner-window.cjs");
const { sameOrigin, trustedFileEvent } = require("./desktop-origin.cjs");
const { openNativeAgent } = require("./native-agent.cjs");
const { prepareRuntimeHome } = require("./runtime-home.cjs");

// ---------------------------------------------------------------------------
// Platform helpers
// ---------------------------------------------------------------------------
const IS_WIN = process.platform === "win32";
const IS_MAC = process.platform === "darwin";
const { inspectManagedHub } = require("./managed-hub.cjs");
const APPROVED_RELEASE_OWNER = "kojie-works";
const APPROVED_RELEASE_REPOSITORY = "guardian-posse";
const APPROVED_RELEASE_PAGE =
  `https://github.com/${APPROVED_RELEASE_OWNER}/${APPROVED_RELEASE_REPOSITORY}/releases`;

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
const IS_PACKAGED = app.isPackaged;

/**
 * When packaged, the repo is extracted into the app bundle's
 * extraResources/app directory.  In development (electron . from this dir)
 * the repo root is three directories up.
 */
const BUNDLED_ROOT = IS_PACKAGED
  ? path.join(process.resourcesPath, "app")
  : path.resolve(__dirname, "../../..");
let REPO_ROOT = BUNDLED_ROOT;

let ENV_FILE = path.join(REPO_ROOT, ".env.offline");

// Platform-specific installer and start scripts
let INSTALL_SCRIPT = IS_WIN
  ? path.join(REPO_ROOT, "scripts", "offline", "install-windows.ps1")
  : path.join(REPO_ROOT, "scripts", "offline", "install.sh");

let START_SCRIPT = IS_WIN
  ? path.join(REPO_ROOT, "scripts", "offline", "start-windows.ps1")
  : path.join(REPO_ROOT, "scripts", "offline", "start.sh");

const ASSETS_DIR = path.join(__dirname, "assets");

// On Windows prefer the .ico for the tray; fall back to .png.
const ICON_PATH = IS_WIN
  ? path.join(ASSETS_DIR, "jacob.ico")
  : path.join(ASSETS_DIR, "jacob-1024.png");

// Ports used by the two services (must match .env.offline / start scripts)
const API_PORT = 8080;
const GQS_PORT = 5173;
let APP_URL = `http://localhost:${GQS_PORT}`;
let managedExternally = false;

// ---------------------------------------------------------------------------
// Single-instance lock — must be acquired BEFORE app.whenReady().
// ---------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  // Show a brief native error then exit immediately (no window yet).
  // Use Electron's dialog rather than osascript so this works on all platforms.
  app.whenReady().then(() => {
    dialog.showErrorBox(
      "Already Running",
      "Jacob is already running. Check the system-tray icon."
    );
    app.exit(0);
  });
  // On Windows app.whenReady may not fire before the lock check resolves;
  // exit unconditionally after a short delay as a safety net.
  setTimeout(() => app.exit(0), 2000);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let tray = null;
let setupWindow = null;
let mainWindow = null;          // the embedded app window (replaces shell.openExternal)
let modelSwitcherWindow = null; // the "Change Local Model" settings window
let installerProc = null;       // the installer child (non-null during first-run)
let pullProc = null;            // running `ollama pull` child process (non-null during pull)
let pullCancelled = false;      // true when the user requested a cancel on pullProc
let serverProc = null;          // the start script child process
let appReady = false;
let nativeAgentOpening = false;

async function openBundledSkills() {
  if (nativeAgentOpening) return;
  nativeAgentOpening = true;
  updateTray();
  try { await openNativeAgent({ root: BUNDLED_ROOT, packaged: IS_PACKAGED, resourcesPath: process.resourcesPath }); }
  catch {
    dialog.showErrorBox("Native skills unavailable",
      "The bundled native agent could not be verified or opened. Keep your Hub configuration, keys and evidence. Use the Jacob v1.1 checks in the operator manual; do not reset or adopt another installation.");
  } finally { nativeAgentOpening = false; updateTray(); }
}

// Reconnect state — reset each time a new mainWindow is created.
const RECONNECT_DELAY_MS = 2000;
const RECONNECT_MAX_ATTEMPTS = 30;
let reconnectAttempts = 0;
let reconnectTimer = null;
// One-shot guard for transient-reload recovery (TRANSIENT_LOAD_CODES).
// Set to true while a root-URL reload is in flight so a second -300 before
// the reload completes does not spawn a second loadURL call.  Cleared on
// did-navigate (successful load) or on the next mainWindow creation.
let transientReloadPending = false;

// ---------------------------------------------------------------------------
// Chromium net error-code sets used by the did-fail-load handler.
//
// Only codes in CONNECTION_ERROR_CODES trigger the full reconnect overlay
// loop (scheduleReconnect).  The other two sets are explicitly named so that
// future readers know each code is a deliberate no-op, not an oversight.
// ---------------------------------------------------------------------------

// Codes that mean the local server is genuinely unreachable.
// These warrant repeatedly retrying with the reconnecting.html overlay.
const CONNECTION_ERROR_CODES = new Set([
  -7,   // ERR_TIMED_OUT          — server is alive but not responding (e.g.
        //                          Node.js startup hung before it bound the port)
  -21,  // ERR_NETWORK_CHANGED    — loopback interface was briefly reconfigured
        //                          (rare, but possible on macOS network switches)
  -100, // ERR_CONNECTION_CLOSED  — server closed the connection mid-response
        //                          (common during a graceful restart)
  -101, // ERR_CONNECTION_RESET   — server reset the TCP connection (crash/SIGKILL)
  -102, // ERR_CONNECTION_REFUSED — server not yet listening on the port; most
        //                          common on first launch while Node.js starts up
  -104, // ERR_CONNECTION_FAILED  — generic connect failure (covers OS-level
        //                          socket errors not mapped to a specific code)
  -106, // ERR_INTERNET_DISCONNECTED — loopback adapter went away entirely
        //                          (unusual but seen after some VPN transitions)
]);

// Codes that signal a transient server-side glitch that leaves a blank window
// but does NOT mean the server is down.  We navigate back to APP_URL exactly
// once without incrementing the reconnect counter so the window recovers
// without showing the overlay.
const TRANSIENT_LOAD_CODES = new Set([
  -300, // ERR_TOO_MANY_REDIRECTS — Vite dev-server or Express auth middleware
        //                          entered a redirect loop during hot-reload;
        //                          reloading the root URL clears the loop state
]);

// Codes that are expected side-effects of intentional in-app navigation and
// carry no information about server health.  Log them and do nothing else.
const INTENTIONAL_IGNORE_CODES = new Set([
  -3,   // ERR_ABORTED            — a navigation was cancelled mid-flight by a
        //                          newer navigation (SPA route change, Clerk
        //                          auth redirect, or user clicking a link while
        //                          the previous load was still in progress)
  -6,   // ERR_FILE_NOT_FOUND     — file:// 404; guarded here for completeness
        //                          even though APP_URL is always http://localhost
  -10,  // ERR_ACCESS_DENIED      — OS-level permission denial (e.g. sandbox
        //                          blocks a resource the app referenced); the
        //                          app remains usable on its other routes
]);

const RECONNECTING_PAGE = path.join(__dirname, "reconnecting.html");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function firstRunNeeded() {
  return !fs.existsSync(ENV_FILE);
}

function buildTrayMenu() {
  const windowVisible =
    mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible();

  const items = [
    {
      label: "Open Jacob",
      click: () => focusOrOpenAppWindow(),
      enabled: appReady,
    },
    {
      label: "Hide",
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.hide();
          updateTray();
        }
      },
      enabled: !!windowVisible,
    },
    { type: "separator" },
  ];

  items.push({
    label: "Open native agent skills…",
    enabled: !nativeAgentOpening,
    click: () => { void openBundledSkills(); },
  });
  items.push({
    label: "Check for signed update…",
    click: () => openApprovedReleasePage(),
  });
  items.push({ type: "separator" });

  items.push({
    label: "Change Local Model…",
    enabled: !managedExternally,
    click: () => openModelSwitcherWindow(),
  });

  items.push({ type: "separator" });

  items.push({
    label: "Quit",
    click: () => {
      stopServers();
      app.quit();
    },
  });

  return Menu.buildFromTemplate(items);
}

function updateTray() {
  if (tray) tray.setContextMenu(buildTrayMenu());
}

// ---------------------------------------------------------------------------
// Main app window
// ---------------------------------------------------------------------------

/**
 * Create (or recreate) the embedded BrowserWindow that hosts the local app.
 * External links triggered inside the page are intercepted and sent to the
 * system browser instead of opening a second Electron window.
 *
 * Reconnect behaviour: if the page fails to load because the local server is
 * not yet reachable (e.g. after a crash or restart), a friendly
 * reconnecting.html overlay is shown and loadURL is retried every
 * RECONNECT_DELAY_MS ms for up to RECONNECT_MAX_ATTEMPTS attempts.
 */
function openAppWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.focus();
    return;
  }

  // Reset reconnect counters for the new window instance.
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectAttempts = 0;
  transientReloadPending = false;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: "Jacob · Guardian Posse",
    icon: ICON_PATH,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // The app is a trusted local server — allow mixed content from localhost.
      webSecurity: true,
    },
  });

  const loadOwnerWindow = createOwnerWindowLoader({ repoRoot: REPO_ROOT, appURL: APP_URL, entryPath: "jacob" });
  loadOwnerWindow(mainWindow);

  // ------------------------------------------------------------------
  // Reconnect on server unavailability
  // ------------------------------------------------------------------

  /**
   * Schedule a retry of APP_URL after RECONNECT_DELAY_MS.
   * Loads the reconnecting.html overlay immediately so the window never
   * shows a blank Chromium error page.
   */
  function scheduleReconnect(win) {
    if (reconnectTimer) return; // already pending

    reconnectAttempts += 1;

    // Show the reconnecting overlay straight away (file: URL — no server needed).
    if (!win.isDestroyed()) {
      const params = new URLSearchParams({
        attempt: String(reconnectAttempts),
        max: String(RECONNECT_MAX_ATTEMPTS),
        appUrl: APP_URL,
      });
      win.loadFile(RECONNECTING_PAGE, { search: params.toString() }).catch(() => {});
    }

    if (reconnectAttempts >= RECONNECT_MAX_ATTEMPTS) {
      // Overlay already shows the "failed" state via the `attempt >= max` branch.
      console.warn("[reconnect] giving up after", reconnectAttempts, "attempts");
      return;
    }

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (win && !win.isDestroyed()) {
        loadOwnerWindow(win).catch(() => {
          // did-fail-load will fire and call scheduleReconnect again.
        });
      }
    }, RECONNECT_DELAY_MS);
  }

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      // Only act on main-frame failures for the local APP_URL.
      if (!isMainFrame) return;
      if (!sameOrigin(validatedURL, APP_URL)) return;

      if (INTENTIONAL_IGNORE_CODES.has(errorCode)) {
        // Expected in-app navigation event — no server health implication.
        console.debug(
          `[nav] did-fail-load ignored (intentional) — code ${errorCode} (${errorDescription})`
        );
        return;
      }

      if (TRANSIENT_LOAD_CODES.has(errorCode)) {
        // Transient server glitch (e.g. redirect loop during hot-reload).
        // Navigate back to the app root once without triggering the reconnect
        // overlay or incrementing the reconnect counter.
        // transientReloadPending ensures only one loadURL is in flight at a
        // time — a second -300 before the reload settles is a no-op.
        if (transientReloadPending) {
          console.debug(
            `[nav] did-fail-load transient — code ${errorCode} (${errorDescription}), reload already in flight, skipping`
          );
          return;
        }
        console.warn(
          `[nav] did-fail-load transient — code ${errorCode} (${errorDescription}), reloading root`
        );
        if (mainWindow && !mainWindow.isDestroyed()) {
          transientReloadPending = true;
          loadOwnerWindow(mainWindow).catch(() => {
            // If this also fails, the next did-fail-load will classify it.
            transientReloadPending = false;
          });
        }
        return;
      }

      if (!CONNECTION_ERROR_CODES.has(errorCode)) {
        // Unknown code — not in CONNECTION_ERROR_CODES, TRANSIENT_LOAD_CODES,
        // or INTENTIONAL_IGNORE_CODES.  Log it so it can be triaged and moved
        // into the right set.
        //
        // To look up the code, see:
        //   https://source.chromium.org/chromium/chromium/src/+/main:net/base/net_error_list.h
        //
        // To classify it, compare against the three constant sets defined in
        // this file (~line 128):
        //   • CONNECTION_ERROR_CODES  — server unreachable; triggers reconnect overlay
        //   • TRANSIENT_LOAD_CODES    — transient glitch; triggers a single silent reload
        //   • INTENTIONAL_IGNORE_CODES — expected navigation side-effect; no action needed
        console.warn(
          `[reconnect] did-fail-load unrecognised — code ${errorCode} (${errorDescription}), ignoring. ` +
          `Look up the code at https://source.chromium.org/chromium/chromium/src/+/main:net/base/net_error_list.h ` +
          `then add it to CONNECTION_ERROR_CODES, TRANSIENT_LOAD_CODES, or INTENTIONAL_IGNORE_CODES in main.js (~line 128).`
        );
        if (process.env.ELECTRON_DEV === "1" && mainWindow && !mainWindow.isDestroyed()) {
          dialog.showMessageBox(mainWindow, {
            type: "warning",
            title: "Unrecognised Chromium error code",
            message: `did-fail-load: code ${errorCode}`,
            detail:
              `Description: ${errorDescription}\n\n` +
              `This code is not in any of the three classification sets in main.js (~line 128).\n\n` +
              `Look it up at:\nhttps://source.chromium.org/chromium/chromium/src/+/main:net/base/net_error_list.h\n\n` +
              `Then add it to CONNECTION_ERROR_CODES, TRANSIENT_LOAD_CODES, or INTENTIONAL_IGNORE_CODES.`,
            buttons: ["OK"],
          }).catch(() => {});
        }
        return;
      }

      console.warn(
        `[reconnect] did-fail-load — code ${errorCode} (${errorDescription}), attempt ${reconnectAttempts + 1}`
      );

      if (mainWindow && !mainWindow.isDestroyed()) {
        scheduleReconnect(mainWindow);
      }
    }
  );

  // Reset the counter when the app loads successfully.
  mainWindow.webContents.on("did-navigate", (_event, url) => {
    if (sameOrigin(url, APP_URL)) {
      reconnectAttempts = 0;
      transientReloadPending = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }
  });

  // ------------------------------------------------------------------
  // Navigation guards
  // ------------------------------------------------------------------

  // Intercept any navigation away from the local origin and open it in the
  // system browser instead of navigating the embedded window.
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!sameOrigin(url, APP_URL)) {
      event.preventDefault();
      if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    }
  });

  // Intercept target="_blank" links (new-window requests) and open them in
  // the system browser rather than spawning a second Electron window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (sameOrigin(url, APP_URL)) {
      // Internal link that wants a new tab — load it in the same window.
      mainWindow.loadURL(url);
    } else {
      if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    }
    return { action: "deny" };
  });

  // Intercept the close button — hide to tray instead of destroying.
  // The window is only truly destroyed when the app quits (before-quit).
  mainWindow.on("close", (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      mainWindow.hide();
      updateTray();
    }
  });

  // When the window is truly destroyed (on quit), clean up any pending
  // reconnect timer so it doesn't fire against a gone window.
  mainWindow.on("closed", () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    mainWindow = null;
  });
}

/**
 * Show and focus the existing app window, or open it fresh if it doesn't exist.
 *
 * Single-window guarantee — covers the reconnecting state:
 * When the local server is unreachable, mainWindow loads the local
 * reconnecting.html file (a file: URL) rather than APP_URL.  The window
 * reference (mainWindow) is still live and non-destroyed in that state, so
 * the `mainWindow && !mainWindow.isDestroyed()` guard below is sufficient —
 * it focuses the existing reconnecting window instead of opening a second one.
 * No additional URL-check is needed here; the reconnect loop in openAppWindow()
 * owns the retry lifecycle and will resume APP_URL loading on its own schedule.
 */
function focusOrOpenAppWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    // NOTE: mainWindow may currently be showing reconnecting.html (file: URL)
    // while the reconnect loop retries APP_URL in the background.  Focusing the
    // existing window here is intentional — we must NOT open a second window.
    if (!mainWindow.isVisible()) mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    updateTray();
  } else {
    openAppWindow();
  }
}

// ---------------------------------------------------------------------------
// Setup window (first-run progress)
// ---------------------------------------------------------------------------
function openSetupWindow() {
  setupWindow = new BrowserWindow({
    width: 620,
    height: 460,
    resizable: false,
    title: "Jacob — First-Run Setup",
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  setupWindow.loadFile(path.join(__dirname, "setup.html"));
  setupWindow.once("ready-to-show", () => setupWindow.show());
  setupWindow.on("closed", () => { setupWindow = null; });
}

// ---------------------------------------------------------------------------
// Model-switcher window — "Change Local Model"
// ---------------------------------------------------------------------------

/**
 * Read the current AI_LOCAL_MODEL value from .env.offline.
 * Returns an empty string if the file or key is absent.
 */
function getCurrentModelFromEnv() {
  try {
    const content = fs.readFileSync(ENV_FILE, "utf8");
    const match = content.match(/^AI_LOCAL_MODEL=(.*)$/m);
    return match ? match[1].trim().replace(/^"|"$/g, "") : "";
  } catch (_) {
    return "";
  }
}

/**
 * Update (or append) AI_LOCAL_MODEL in .env.offline without touching any
 * other key the user may have customised.
 */
function writeModelToEnv(model) {
  try {
    let content = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
    if (/^AI_LOCAL_MODEL=/m.test(content)) {
      content = content.replace(/^AI_LOCAL_MODEL=.*$/m, `AI_LOCAL_MODEL=${model}`);
    } else {
      content += (content.endsWith("\n") ? "" : "\n") + `AI_LOCAL_MODEL=${model}\n`;
    }
    fs.writeFileSync(ENV_FILE, content, "utf8");
    return true;
  } catch (err) {
    console.error("[model-switcher] failed to write .env.offline:", err.message);
    return false;
  }
}

/**
 * Open (or focus) the model-switcher settings window.
 */
function openModelSwitcherWindow() {
  if (modelSwitcherWindow && !modelSwitcherWindow.isDestroyed()) {
    if (!modelSwitcherWindow.isVisible()) modelSwitcherWindow.show();
    modelSwitcherWindow.focus();
    return;
  }

  modelSwitcherWindow = new BrowserWindow({
    width: 560,
    height: 580,
    minWidth: 480,
    minHeight: 480,
    resizable: true,
    title: "Jacob — Change Local Model",
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  modelSwitcherWindow.loadFile(path.join(__dirname, "model-switcher.html"));
  modelSwitcherWindow.once("ready-to-show", () => modelSwitcherWindow.show());

  modelSwitcherWindow.on("closed", () => {
    modelSwitcherWindow = null;
    if (pullProc) {
      killProc(pullProc, "SIGTERM");
      pullProc = null;
    }
  });
}

// ---------------------------------------------------------------------------
// Spawn the platform installer with streaming output → setup window
// ---------------------------------------------------------------------------
function spawnInstaller() {
  if (IS_WIN) {
    // PowerShell: bypass execution policy for this invocation.
    return spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy", "Bypass",
        "-File", INSTALL_SCRIPT,
      ],
      {
        cwd: REPO_ROOT,
        // GP_PARENT_PID is read by the PowerShell orphan-watchdog so child
        // processes are cleaned up even if Electron crashes without warning.
        env: { ...process.env, GP_PARENT_PID: String(process.pid) },
        // On Windows we must NOT use detached + process group killing,
        // so leave detached unset (default false).
      }
    );
  } else {
    return spawn("bash", [INSTALL_SCRIPT], {
      cwd: REPO_ROOT,
      env: { ...process.env, TERM: "dumb" },
    });
  }
}

// ---------------------------------------------------------------------------
// Spawn the platform start script
// ---------------------------------------------------------------------------
function spawnServers() {
  if (IS_WIN) {
    return spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy", "Bypass",
        "-File", START_SCRIPT,
        "-NoOpen",
      ],
      {
        cwd: REPO_ROOT,
        // GP_PARENT_PID lets the PowerShell watchdog detect when Electron
        // crashes (before-quit never fires on a hard kill) and self-terminate.
        env: { ...process.env, OFFLINE_NO_BROWSER: "1", GP_PARENT_PID: String(process.pid) },
        detached: false,
      }
    );
  } else {
    return spawn("bash", [START_SCRIPT, "--no-open"], {
      cwd: REPO_ROOT,
      env: { ...process.env, TERM: "dumb", OFFLINE_NO_BROWSER: "1" },
      detached: false,
    });
  }
}

// ---------------------------------------------------------------------------
// Kill a child process (and its children) cross-platform.
// ---------------------------------------------------------------------------
function killProc(proc, signal) {
  if (!proc || proc.killed) return;
  if (IS_WIN) {
    // On Windows, spawn() does not support process groups the Unix way.
    // Use taskkill /T to kill the process tree.
    try {
      const { execFileSync } = require("child_process");
      execFileSync("taskkill", ["/F", "/T", "/PID", String(proc.pid)], {
        stdio: "ignore",
      });
    } catch (_) {
      try { proc.kill(); } catch (__) {}
    }
  } else {
    // Kill the entire Unix process group so any brew/psql/ollama children die.
    try {
      process.kill(-proc.pid, signal || "SIGTERM");
    } catch (_) {
      try { proc.kill(signal || "SIGTERM"); } catch (__) {}
    }
  }
}

// ---------------------------------------------------------------------------
// Run installer
// ---------------------------------------------------------------------------
function runInstaller() {
  openSetupWindow();

  installerProc = spawnInstaller();

  const send = (type, text) => {
    if (setupWindow && !setupWindow.isDestroyed()) {
      setupWindow.webContents.send("installer", { type, text });
    }
  };

  installerProc.stdout.on("data", (d) => {
    process.stdout.write(d);
    send("stdout", d.toString());
  });
  installerProc.stderr.on("data", (d) => {
    process.stderr.write(d);
    send("stderr", d.toString());
  });

  installerProc.on("close", (code) => {
    installerProc = null;
    if (code === 0) {
      send("done", "Setup complete.");
      startServers();
    } else if (code !== null) {
      // null = killed intentionally (Cancel button) — no dialog needed
      send("error", `Installer exited with code ${code}.`);
      dialog.showErrorBox(
        "Setup failed",
        `The installer exited with code ${code}.\n\nCheck the output above for details.`
      );
    }
  });

  installerProc.on("error", (err) => {
    installerProc = null;
    send("error", `Failed to run installer: ${err.message}`);
    dialog.showErrorBox(
      "Setup failed",
      `Could not run the installer:\n${err.message}`
    );
  });
}

// ---------------------------------------------------------------------------
// Start servers
// ---------------------------------------------------------------------------
function startServers() {
  if (managedExternally) {
    // launchd owns this Hub. Opening or quitting Electron must not create or
    // terminate a competing supervisor, even while the Hub is NOT_READY.
    waitForServer(APP_URL, 90).then((ok) => {
      if (app.isQuitting) return;
      if (ok) { appReady = true; updateTray(); openAppWindow(); }
      else dialog.showErrorBox("Supervised Hub unavailable",
        "Electron did not start a second server. Check the existing com.guardianposse.hub service and its local logs.");
    });
    return;
  }
  serverProc = spawnServers();

  // Collect stderr output so actionable messages from the start script (e.g.
  // "ollama not found", "database unreachable") can be surfaced in the dialog
  // instead of showing only a generic exit-code number.
  const stderrChunks = [];
  let stderrBytes = 0;
  if (serverProc.stdout) {
    serverProc.stdout.on("data", (d) => process.stdout.write(d));
  }
  if (serverProc.stderr) {
    serverProc.stderr.on("data", (d) => {
      let text = d.toString();
      if (Buffer.byteLength(text) > 65536) {
        text = Buffer.from(text).subarray(-65536).toString();
      }
      stderrChunks.push(text);
      stderrBytes += Buffer.byteLength(text);
      while (stderrBytes > 65536 && stderrChunks.length > 1) {
        stderrBytes -= Buffer.byteLength(stderrChunks.shift());
      }
      process.stderr.write(d);
    });
  }

  serverProc.on("error", (err) => {
    dialog.showErrorBox(
      "Failed to start servers",
      `The start script could not be launched:\n${err.message}`
    );
  });

  serverProc.on("close", (code) => {
    if (code !== 0 && code !== null) {
      const captured = stderrChunks.join("").trim();
      const detail = captured
        ? captured + `\n\n(Exit code: ${code})`
        : `The start script exited with code ${code}.`;
      dialog.showErrorBox("Servers stopped unexpectedly", detail);
    }
    appReady = false;
    updateTray();
  });

  // Poll until the Guardian QS port responds, then open the embedded window.
  waitForServer(APP_URL, 90).then((ok) => {
    if (ok) {
      appReady = true;
      updateTray();
      openAppWindow();
      // Close the setup window if it's still open (first-run case)
      if (setupWindow && !setupWindow.isDestroyed()) {
        setTimeout(() => {
          if (setupWindow && !setupWindow.isDestroyed()) setupWindow.close();
        }, 1500);
      }
    } else {
      // Build a detail message: prefer any captured stderr over the generic hint.
      const captured = stderrChunks.join("").trim();
      const detail = captured
        ? captured
        : `Jacob did not respond on ${APP_URL} within 90 seconds.\n\nCheck that Ollama and PostgreSQL are running.`;
      dialog.showErrorBox("App did not start", detail);
    }
  });
}

function stopServers() {
  if (managedExternally) return;
  if (serverProc) {
    killProc(serverProc, "SIGTERM");
    serverProc = null;
  }
}

function stopInstaller() {
  if (installerProc) {
    killProc(installerProc, "SIGTERM");
    installerProc = null;
  }
}

/**
 * Poll url every second for up to maxSeconds.
 * Returns true when any non-connection-refused response arrives.
 */
function waitForServer(url, maxSeconds) {
  return new Promise((resolve) => {
    let attempts = 0;
    const check = () => {
      attempts++;
      const http = require("http");
      const req = http.get(url, () => { resolve(true); });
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
// Manual update source
// ---------------------------------------------------------------------------
function isApprovedReleaseUrl(candidate) {
  try {
    const approved = new URL(candidate);
    return (
      approved.protocol === "https:" &&
      approved.hostname === "github.com" &&
      !approved.username &&
      !approved.password &&
      approved.pathname === `/${APPROVED_RELEASE_OWNER}/${APPROVED_RELEASE_REPOSITORY}/releases`
    );
  } catch (_) {
    return false;
  }
}

function openApprovedReleasePage() {
  // Do not accept release URLs from configuration, IPC, query parameters, or a
  // redirect response. The app carries no updater credentials and delegates
  // the explicit, operator-reviewed download to the approved HTTPS origin.
  if (!isApprovedReleaseUrl(APPROVED_RELEASE_PAGE)) {
    throw new Error("Approved release source invariant failed");
  }
  shell.openExternal(APPROVED_RELEASE_PAGE);
}

// ---------------------------------------------------------------------------
// IPC: renderer → main
// ---------------------------------------------------------------------------
ipcMain.on("installer-cancel", (event) => {
  if (!trustedFileEvent(event, setupWindow, path.join(__dirname, "setup.html"))) return;
  stopInstaller();
  stopServers();
  app.quit();
});

// ── Model-switcher IPC ──────────────────────────────────────────────────────

ipcMain.handle("model-switcher-get-current", (event) => {
  if (!trustedFileEvent(event, modelSwitcherWindow, path.join(__dirname, "model-switcher.html"))) throw Error("Settings window required");
  return { model: getCurrentModelFromEnv() };
});

ipcMain.on("model-switcher-pull", (_event, model) => {
  if (!trustedFileEvent(_event, modelSwitcherWindow, path.join(__dirname, "model-switcher.html"))) return;
  if (managedExternally) {
    dialog.showErrorBox("Supervised Hub settings", "Change models through the local Hub's approved operator workflow, not the Electron-owned installer.");
    return;
  }
  if (!model || typeof model !== "string") return;

  const send = (type, text, extra = {}) => {
    if (modelSwitcherWindow && !modelSwitcherWindow.isDestroyed()) {
      modelSwitcherWindow.webContents.send("model-switcher-progress", { type, text, ...extra });
    }
  };

  if (pullProc) {
    send("error", "A model pull is already in progress.");
    return;
  }

  const tag = model.trim().replace(/[^a-zA-Z0-9.:_-]/g, "");
  if (!tag) {
    send("error", "Invalid model tag.");
    return;
  }

  pullCancelled = false;

  try {
    pullProc = spawn("ollama", ["pull", tag], {
      cwd: REPO_ROOT,
      env: { ...process.env },
    });
  } catch (err) {
    send("error", `Failed to start ollama pull: ${err.message}`);
    pullProc = null;
    return;
  }

  pullProc.stdout.on("data", (d) => send("stdout", d.toString()));
  pullProc.stderr.on("data", (d) => send("stderr", d.toString()));

  pullProc.on("error", (err) => {
    pullProc = null;
    if (!pullCancelled) {
      send("error", `ollama pull failed: ${err.message}`);
    }
  });

  pullProc.on("close", (code) => {
    pullProc = null;

    if (pullCancelled) {
      send("cancelled", "Pull cancelled.");
      pullCancelled = false;
      return;
    }

    if (code === 0) {
      const wrote = writeModelToEnv(tag);
      if (wrote) {
        send("done", `Model '${tag}' pulled and set as the active local model. Restart the app to use it.`, { model: tag });
      } else {
        send("error", `Model pulled but .env.offline could not be updated. Set AI_LOCAL_MODEL=${tag} manually.`);
      }
    } else if (code !== null) {
      send("error", `ollama pull exited with code ${code}. Check the output above.`);
    }
  });
});

ipcMain.on("model-switcher-cancel", (event) => {
  if (!trustedFileEvent(event, modelSwitcherWindow, path.join(__dirname, "model-switcher.html"))) return;
  if (pullProc) {
    pullCancelled = true;
    killProc(pullProc, "SIGTERM");
  }
});

// ---------------------------------------------------------------------------
// Application menu (restores standard macOS keyboard shortcuts)
// ---------------------------------------------------------------------------

/**
 * Build and register the native application menu.
 *
 * Without this, macOS Electron apps have no menu bar, which silently breaks
 * every standard shortcut (Cmd+C/V/X/A, Cmd+R, Cmd+Q, Cmd+W, etc.).
 *
 * Role-based items delegate to Electron's built-in implementations so that
 * copy/paste/undo work correctly inside <input> and <textarea> elements.
 */
function setApplicationMenu() {
  const template = [
    // ── Apple menu (first menu is always the app menu on macOS) ────────────
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        {
          label: "Quit Jacob",
          accelerator: "CmdOrCtrl+Q",
          click() {
            stopServers();
            app.quit();
          },
        },
      ],
    },

    // ── File ────────────────────────────────────────────────────────────────
    {
      label: "File",
      submenu: [
        {
          label: "Close Window",
          accelerator: "CmdOrCtrl+W",
          click() {
            // Hide rather than destroy — keeps the tray app alive.
            const win = mainWindow;
            if (win && !win.isDestroyed()) win.hide();
          },
        },
      ],
    },

    // ── Settings ─────────────────────────────────────────────────────────────
    {
      label: "Settings",
      submenu: [
        {
          label: "Open native agent skills…",
          click() { void openBundledSkills(); },
        },
        {
          label: "Change Local Model…",
          enabled: !managedExternally,
          accelerator: "CmdOrCtrl+Shift+M",
          click() {
            openModelSwitcherWindow();
          },
        },
      ],
    },

    // ── Edit ────────────────────────────────────────────────────────────────
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "pasteAndMatchStyle" },
        { role: "delete" },
        { role: "selectAll" },
      ],
    },

    // ── View ────────────────────────────────────────────────────────────────
    {
      label: "View",
      submenu: [
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click() {
            const win = mainWindow;
            if (win && !win.isDestroyed()) win.webContents.reload();
          },
        },
        {
          label: "Force Reload",
          accelerator: "CmdOrCtrl+Shift+R",
          click() {
            const win = mainWindow;
            if (win && !win.isDestroyed()) win.webContents.reloadIgnoringCache();
          },
        },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },

    // ── Window ──────────────────────────────────────────────────────────────
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        { type: "separator" },
        { role: "front" },
        {
          label: "Open Jacob",
          accelerator: "CmdOrCtrl+1",
          click() {
            if (appReady) focusOrOpenAppWindow();
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
app.whenReady().then(async () => {
  const supervised = IS_MAC ? inspectManagedHub() : { mode: "unmanaged" };
  managedExternally = supervised.mode !== "unmanaged";
  if (supervised.mode === "managed") APP_URL = supervised.url;
  // Native application menu (must come before any window is created so that
  // macOS picks it up immediately on the first focus event).
  setApplicationMenu();

  // System tray
  const icon = nativeImage.createFromPath(ICON_PATH);
  tray = new Tray(IS_WIN ? icon : icon.resize({ width: 16, height: 16 }));
  tray.setToolTip("Jacob · Guardian Posse");
  tray.setContextMenu(buildTrayMenu());
  tray.on("click", () => {
    if (appReady) focusOrOpenAppWindow();
    else tray.popUpContextMenu();
  });

  if (supervised.mode === "unknown") {
    dialog.showErrorBox("Hub startup inspection failed", supervised.reason);
    return;
  }
  if (supervised.mode === "managed") {
    managedExternally = true;
    APP_URL = supervised.url;
    startServers();
  } else {
    if (IS_PACKAGED) {
      try {
        REPO_ROOT = await prepareRuntimeHome({
          bundledRoot: BUNDLED_ROOT, userData: app.getPath("userData"),
          identity: require("./package.json").jacobRuntimeInputPin,
          confirm: async () => {
            const choice = await dialog.showMessageBox({
              type: "question", title: "Prepare this computer for Jacob",
              message: "Prepare a separate local runtime for this desktop profile?",
              detail: "This copies packaged code into your private application-data folder, then runs the existing setup. Setup can provision PostgreSQL, local model tools and network dependencies. It does not migrate existing Hub data or credentials. Windows supervisor discovery is not yet qualified. If you already have a Hub that was not detected, cancel and review the operator manual first.",
              buttons: ["Cancel", "Prepare local runtime"], defaultId: 0, cancelId: 0,
            });
            return choice.response === 1;
          },
        });
        ENV_FILE = path.join(REPO_ROOT, ".env.offline");
        INSTALL_SCRIPT = path.join(REPO_ROOT, "scripts/offline", IS_WIN ? "install-windows.ps1" : "install.sh");
        START_SCRIPT = path.join(REPO_ROOT, "scripts/offline", IS_WIN ? "start-windows.ps1" : "start.sh");
      } catch {
        dialog.showErrorBox("Local setup not started", "The private runtime was not prepared or belongs to another candidate. Existing code, configuration and evidence were not replaced. Review the v1.1 operator checks before retrying.");
        return;
      }
    }
    if (firstRunNeeded()) runInstaller();
    else startServers();
  }
});

app.on("window-all-closed", (e) => {
  // Keep the app running in the tray even when all windows are closed.
  e.preventDefault();
});

app.on("before-quit", () => {
  app.isQuitting = true;
  stopInstaller();
  stopServers();
});

app.on("second-instance", () => {
  // A second launch attempt should surface the existing window.
  if (appReady) {
    focusOrOpenAppWindow();
  } else {
    dialog.showMessageBox({
      type: "info",
      title: "Jacob",
      message: "Jacob is already running.",
      detail: "Check the system-tray icon to open the app or quit.",
      buttons: ["OK"],
    });
  }
});

// ---------------------------------------------------------------------------
// Test-only exports — inactive in production; activated by NODE_ENV=test.
// Exposes internal functions and state so unit tests can exercise the
// did-fail-load handler without launching a real Electron window.
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV === "test") {
  module.exports = {
    openAppWindow,
    APP_URL,
    isApprovedReleaseUrl,
    _getState: () => ({
      reconnectAttempts,
      transientReloadPending,
      reconnectTimer,
    }),
    _resetState: () => {
      reconnectAttempts = 0;
      transientReloadPending = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      mainWindow = null;
    },
  };
}
