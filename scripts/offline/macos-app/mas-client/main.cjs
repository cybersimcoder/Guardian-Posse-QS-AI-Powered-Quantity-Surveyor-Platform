/**
 * Guardian Posse — Mac App Store client (Jacob command center)
 *
 * This is the ONLY main process packaged into the Mac App Store build
 * (see ../electron-builder.mas.json). It is deliberately small:
 *   1. First run: Jacob explains the choice between a local Hub the customer
 *      already runs and the hosted service. Nothing connects yet.
 *   2. The user reviews the exact address and confirms. Only then is the
 *      choice saved (inside the app's sandbox container) and opened.
 *   3. Later launches open the confirmed address. "Change connection…" in the
 *      app menu forgets it and shows the choice again.
 *
 * White label (brand.cjs): every customer-visible name, the hosted address
 * and the accent color come from mas-client/brand.json. The code is shared.
 *
 * Trust boundary (policy.cjs): only the packaged first-run page, as the top
 * frame and while no site is open, can review or confirm a connection. The
 * window shows only that page or the confirmed site (plus, for the hosted
 * service only, the brand's explicit sign-in origins); other navigations and
 * redirects are stopped and web links open in the user's browser.
 *
 * What this app never does (enforced by ../mas-gate.mjs):
 *   - install, start or stop Hub services (PostgreSQL, Ollama, launch agents)
 *   - run shell commands or child processes
 *   - read or write outside its own sandbox container
 *   - update itself (updates come only through the App Store)
 *
 * The direct-download signed Mac app (../main.js) is a separate product and
 * keeps the full Hub installer.
 */
"use strict";
const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const connection = require("./connection.cjs");
const policy = require("./policy.cjs");
const { activeBrand } = require("./brand.cjs");

const BRAND = activeBrand();

const FIRST_RUN_PAGE = path.join(__dirname, "first-run.html");
const FIRST_RUN_URL = pathToFileURL(FIRST_RUN_PAGE).toString();
const PRELOAD = path.join(__dirname, "preload.cjs");

let mainWindow = null;
let current = null; // the confirmed { kind, url } while it is open, otherwise null

function containerDir() {
  // Inside the App Store sandbox this resolves within
  // ~/Library/Containers/<app id>/Data — the app's own container.
  return app.getPath("userData");
}

/** Navigation policy inputs for the current state. Sign-in origins apply only to the hosted service. */
function navigationInput(url) {
  return {
    targetUrl: url,
    confirmedUrl: current?.url,
    firstRunUrl: FIRST_RUN_URL,
    signInOrigins: current?.kind === "hosted" ? BRAND.signInOrigins : [],
  };
}

/** Apply the navigation policy; returns true when the navigation must be stopped. */
function stopUnlessAllowed(url) {
  const decision = policy.navigationDecision(navigationInput(url));
  if (decision === "allow") return false;
  if (decision === "external") shell.openExternal(url);
  return true;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: `${BRAND.companyName} — ${BRAND.assistantName}`,
    backgroundColor: "#0b1624",
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  const contents = mainWindow.webContents;
  contents.on("will-navigate", (event, url) => {
    if (stopUnlessAllowed(url)) event.preventDefault();
  });
  // Server-side redirects (e.g. a same-origin endpoint answering 302 to another site).
  contents.on("will-redirect", (event, url, _isInPlace, isMainFrame) => {
    if (isMainFrame === false) return;
    if (stopUnlessAllowed(url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (policy.navigationDecision(navigationInput(url)) === "allow" && current) {
      mainWindow.loadURL(url);
    } else {
      stopUnlessAllowed(url);
    }
    return { action: "deny" };
  });
  contents.on("did-fail-load", (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || !current || code === -3) return;
    showFirstRun({ error: `Could not open ${url || current.url} (${description || code}). Check that the Hub is running, or choose a different connection.` });
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

function showFirstRun(query = {}) {
  current = null;
  if (!mainWindow) createWindow();
  const search = new URLSearchParams({
    hosted: connection.HOSTED_URL,
    companyName: BRAND.companyName,
    assistantName: BRAND.assistantName,
    accentColor: BRAND.accentColor,
    ...query,
  }).toString();
  mainWindow.loadFile(FIRST_RUN_PAGE, { search });
}

function openCommandCenter(saved) {
  current = saved;
  if (!mainWindow) createWindow();
  mainWindow.loadURL(saved.url);
}

function buildMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { label: "Change connection…", click: () => { connection.forgetConnection(containerDir()); showFirstRun(); } },
        { type: "separator" },
        { role: "hide" }, { role: "hideOthers" }, { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/** Check that an IPC call comes from the first-run page in this app's window. */
function senderCheck(event) {
  const frame = event.senderFrame;
  const fromOurWindow = !!mainWindow && event.sender === mainWindow.webContents;
  return policy.connectionChangeAllowed({
    frameUrl: frame?.url ?? "",
    isTopFrame: fromOurWindow && !!frame && frame === mainWindow.webContents.mainFrame,
    firstRunUrl: FIRST_RUN_URL,
    connected: current !== null,
  });
}

// The first-run page asks main to check an address (no connection is made).
ipcMain.handle("mas-client:review", (event, choice) => {
  const allowed = senderCheck(event);
  return allowed.ok ? connection.resolveChoice(choice) : allowed;
});

// Only an explicit confirmation from the first-run page saves and connects.
ipcMain.handle("mas-client:confirm", (event, choice) => {
  const allowed = senderCheck(event);
  if (!allowed.ok) return allowed;
  const saved = connection.saveConfirmedConnection(containerDir(), choice, { confirmed: true });
  if (saved.ok) openCommandCenter(saved);
  return saved;
});

app.whenReady().then(() => {
  buildMenu();
  const saved = connection.loadConfirmedConnection(containerDir());
  if (saved) openCommandCenter(saved);
  else showFirstRun();
  app.on("activate", () => {
    if (mainWindow) return;
    const again = connection.loadConfirmedConnection(containerDir());
    if (again) openCommandCenter(again); else showFirstRun();
  });
});

app.on("window-all-closed", () => app.quit());
