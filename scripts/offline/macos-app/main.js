/**
 * Guardian Posse — Offline Edition
 * Electron main process
 *
 * Responsibilities:
 *   1. On first launch, run install.sh and show a native setup-progress window.
 *   2. On subsequent launches, start api-server + guardian-qs directly.
 *   3. Open the app in an embedded BrowserWindow once the server is ready.
 *   4. Put a system-tray icon in the menu bar with Open / Quit options.
 *   5. On quit, cleanly stop all child processes.
 *
 * Build environment requirements (not enforced here — see build-macos-app.sh):
 *   - macOS 12+ build host
 *   - Apple Developer account with "Developer ID Application" certificate
 *   - App-specific password for notarytool (stored in keychain, not here)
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
const { autoUpdater } = require("electron-updater");

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
const IS_PACKAGED = app.isPackaged;

/**
 * When packaged, the repo is extracted into the app bundle's
 * extraResources/app directory.  In development (electron . from this dir)
 * the repo root is three directories up.
 */
const REPO_ROOT = IS_PACKAGED
  ? path.join(process.resourcesPath, "app")
  : path.resolve(__dirname, "../../..");

const ENV_FILE = path.join(REPO_ROOT, ".env.offline");
const INSTALL_SCRIPT = path.join(REPO_ROOT, "scripts", "offline", "install.sh");
const START_SCRIPT = path.join(REPO_ROOT, "scripts", "offline", "start.sh");

const ASSETS_DIR = path.join(__dirname, "assets");
const ICON_PATH = path.join(ASSETS_DIR, "icon.png");

// Ports used by the two services (must match .env.offline / start.sh)
const API_PORT = 8080;
const GQS_PORT = 5000;
const APP_URL = `http://localhost:${GQS_PORT}`;

// ---------------------------------------------------------------------------
// Single-instance lock — must be acquired BEFORE app.whenReady().
// A second instance sees the lock is taken, shows an error, and exits.
// ---------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  // Show a brief native error then exit immediately (no window yet).
  const { execSync } = require("child_process");
  try {
    execSync(
      `osascript -e 'display dialog "Guardian Posse is already running. Check the menu-bar icon." buttons {"OK"} default button 1 with title "Already Running"'`
    );
  } catch (_) {}
  app.exit(0);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let tray = null;
let setupWindow = null;
let mainWindow = null;    // the embedded app window (replaces shell.openExternal)
let installerProc = null; // the install.sh child (non-null during first-run)
let serverProc = null;    // the start.sh child process
let appReady = false;
let updateReady = false;  // true once an update has been downloaded

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function firstRunNeeded() {
  return !fs.existsSync(ENV_FILE);
}

function buildTrayMenu() {
  const items = [
    {
      label: "Open Guardian Posse",
      click: () => focusOrOpenAppWindow(),
      enabled: appReady,
    },
    { type: "separator" },
  ];

  if (updateReady) {
    items.push({
      label: "Update available — restart to install",
      click: () => {
        autoUpdater.quitAndInstall(false, true);
      },
    });
    items.push({ type: "separator" });
  }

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
 */
function openAppWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: "Guardian Posse",
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // The app is a trusted local server — allow mixed content from localhost.
      webSecurity: true,
    },
  });

  mainWindow.loadURL(APP_URL);

  // Intercept any navigation away from the local origin and open it in the
  // system browser instead of navigating the embedded window.
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(APP_URL)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Intercept target="_blank" links (new-window requests) and open them in
  // the system browser rather than spawning a second Electron window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_URL)) {
      // Internal link that wants a new tab — load it in the same window.
      mainWindow.loadURL(url);
    } else {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

/**
 * Focus the existing app window, or open it if it has been closed.
 */
function focusOrOpenAppWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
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
    title: "Guardian Posse — First-Run Setup",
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
// Run install.sh with streaming output → setup window
// ---------------------------------------------------------------------------
function runInstaller() {
  openSetupWindow();

  installerProc = spawn("bash", [INSTALL_SCRIPT], {
    cwd: REPO_ROOT,
    env: { ...process.env, TERM: "dumb" },
  });

  const send = (type, text) => {
    if (setupWindow && !setupWindow.isDestroyed()) {
      setupWindow.webContents.send("installer", { type, text });
    }
  };

  installerProc.stdout.on("data", (d) => send("stdout", d.toString()));
  installerProc.stderr.on("data", (d) => send("stderr", d.toString()));

  installerProc.on("close", (code) => {
    installerProc = null;
    if (code === 0) {
      send("done", "Setup complete.");
      startServers();
    } else if (code !== null) {
      // null = killed intentionally (e.g. Cancel button) — no dialog needed
      send("error", `Installer exited with code ${code}.`);
      dialog.showErrorBox(
        "Setup failed",
        `install.sh exited with code ${code}.\n\nCheck the output above for details.`
      );
    }
  });

  installerProc.on("error", (err) => {
    installerProc = null;
    send("error", `Failed to run installer: ${err.message}`);
    dialog.showErrorBox(
      "Setup failed",
      `Could not run install.sh:\n${err.message}`
    );
  });
}

// ---------------------------------------------------------------------------
// Start servers via start.sh
// ---------------------------------------------------------------------------
function startServers() {
  serverProc = spawn("bash", [START_SCRIPT, "--no-open"], {
    cwd: REPO_ROOT,
    env: { ...process.env, TERM: "dumb", OFFLINE_NO_BROWSER: "1" },
    detached: false,
  });

  serverProc.on("error", (err) => {
    dialog.showErrorBox(
      "Failed to start servers",
      `start.sh could not be launched:\n${err.message}`
    );
  });

  serverProc.on("close", (code) => {
    if (code !== 0 && code !== null) {
      dialog.showErrorBox(
        "Servers stopped unexpectedly",
        `start.sh exited with code ${code}.`
      );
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
      dialog.showErrorBox(
        "App did not start",
        `Guardian Posse did not respond on ${APP_URL} within 90 seconds.\n\nCheck that Ollama and PostgreSQL are running.`
      );
    }
  });
}

function stopServers() {
  if (serverProc && !serverProc.killed) {
    try {
      process.kill(-serverProc.pid, "SIGTERM");
    } catch (_) {
      serverProc.kill("SIGTERM");
    }
    serverProc = null;
  }
}

function stopInstaller() {
  if (installerProc && !installerProc.killed) {
    try {
      // Kill the whole process group so any brew/psql/ollama children also die
      process.kill(-installerProc.pid, "SIGTERM");
    } catch (_) {
      try { installerProc.kill("SIGTERM"); } catch (__) {}
    }
    installerProc = null;
  }
}

/**
 * Poll url every second for up to maxSeconds.
 * Returns true when a 2xx (or any non-connection-refused) response arrives.
 */
function waitForServer(url, maxSeconds) {
  return new Promise((resolve) => {
    let attempts = 0;
    const check = () => {
      attempts++;
      const http = require("http");
      const req = http.get(url, (res) => {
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
// Auto-updater (electron-updater → GitHub Releases)
// ---------------------------------------------------------------------------
function configureAutoUpdater() {
  // Only active in a packaged build; silently skip in dev mode.
  if (!IS_PACKAGED) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-downloaded", () => {
    updateReady = true;
    updateTray();
  });

  // Non-fatal: log errors but don't surface a dialog — the app works without updates.
  autoUpdater.on("error", (err) => {
    console.error("[auto-updater] error:", err == null ? "unknown" : err.message);
  });

  // Check once shortly after launch; don't block startup.
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((err) => {
      console.error("[auto-updater] checkForUpdates failed:", err == null ? "unknown" : err.message);
    });
  }, 10_000);
}

// ---------------------------------------------------------------------------
// IPC: renderer → main
// ---------------------------------------------------------------------------
ipcMain.on("installer-cancel", () => {
  stopInstaller(); // kill install.sh + its brew/psql/ollama children
  stopServers();
  app.quit();
});

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
app.whenReady().then(() => {
  // System tray
  const icon = nativeImage.createFromPath(ICON_PATH);
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip("Guardian Posse");
  tray.setContextMenu(buildTrayMenu());
  tray.on("click", () => {
    if (appReady) focusOrOpenAppWindow();
    else tray.popUpContextMenu();
  });

  // Wire up background update checks (no-op in dev mode).
  configureAutoUpdater();

  if (firstRunNeeded()) {
    runInstaller();
  } else {
    startServers();
  }
});

app.on("window-all-closed", (e) => {
  // Keep the app running in the tray even when all windows are closed.
  e.preventDefault();
});

app.on("before-quit", () => {
  stopInstaller();
  stopServers();
});

app.on("second-instance", () => {
  // A second launch attempt should surface the existing window.
  if (appReady) focusOrOpenAppWindow();
});
