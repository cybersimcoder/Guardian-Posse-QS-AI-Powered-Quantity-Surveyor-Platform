// Kojie Field Toolkit — Electron main process.
//
// Design intent (procurement / DOE security posture):
//   * Zero outbound network traffic. We do not open any sockets except the
//     loopback Express server on 127.0.0.1, on an OS-assigned ephemeral port.
//   * The renderer has node integration disabled, context isolation on, and
//     a hardened CSP that forbids 'unsafe-eval' and any remote resource.
//   * Navigation is locked to 127.0.0.1:<our port>. Any attempt to open a
//     window or follow a link to another origin is blocked, not opened in
//     the system browser (avoids the "we clicked a link and it phoned home"
//     finding in an IT review).
//   * The whole bundle is read-only: web assets live in `resources/web/*`
//     and Express serves them with no write paths.
//
// In dev mode (FIELD_TOOLKIT_DEV=1) the same security posture is enforced;
// the only differences are devtools is opened and the asset root resolves
// to the source tree instead of the asar bundle.

import { app, BrowserWindow, shell, session } from "electron";
import express from "express";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";

const IS_DEV = process.env.FIELD_TOOLKIT_DEV === "1";

// In a packaged build (asar) electron exposes resources at
// process.resourcesPath. In dev we read straight from the source tree.
function resolveWebRoot(): string {
  if (IS_DEV) return path.resolve(__dirname, "..", "resources", "web");
  return path.join(process.resourcesPath, "web");
}

interface AppMount {
  slug: "guardian" | "kojie" | "autospec";
  title: string;
  desc: string;
}
const APPS: AppMount[] = [
  { slug: "guardian", title: "Guardian-QS Field Mode", desc: "Radiation protection, MARSSIM, carpentry, electrical, safety calculators." },
  { slug: "kojie",    title: "Kojie-Tools",            desc: "100+ nuclear decommissioning & engineering calculators." },
  { slug: "autospec", title: "AutoSpec",               desc: "Automation engineering calculators (instrument loops, panels, datasheets)." },
];

// Build the local launcher HTML on the fly so we don't have to maintain
// it as a separate file in two places. This is also the renderer entry
// point for the BrowserWindow.
function renderLauncher(missing: string[]): string {
  const cards = APPS.map((a) => {
    const disabled = missing.includes(a.slug);
    return `
      <a class="card ${disabled ? "disabled" : ""}" href="${disabled ? "#" : `/${a.slug}/`}" ${disabled ? `aria-disabled="true"` : ""}>
        <div class="card-title">${a.title}</div>
        <div class="card-desc">${a.desc}</div>
        ${disabled ? `<div class="card-warn">⚠ Bundle missing — re-run <code>pnpm bundle:web</code></div>` : `<div class="card-cta">Open →</div>`}
      </a>`;
  }).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Kojie Field Toolkit</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;" />
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; background: #0b0f17; color: #e6edf3; }
  header { padding: 32px 40px 8px; }
  h1 { margin: 0 0 4px; font-size: 28px; font-weight: 700; letter-spacing: -0.01em; }
  .sub { color: #8b95a7; font-size: 14px; }
  main { padding: 16px 40px 40px; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
  .card { display: block; padding: 22px; border-radius: 14px; background: #131a26; border: 1px solid #1f2937; text-decoration: none; color: inherit; transition: border-color 120ms, transform 120ms; }
  .card:hover:not(.disabled) { border-color: #d4af37; transform: translateY(-1px); }
  .card.disabled { opacity: 0.5; cursor: not-allowed; }
  .card-title { font-size: 18px; font-weight: 600; margin-bottom: 6px; }
  .card-desc { font-size: 13px; color: #8b95a7; line-height: 1.5; }
  .card-cta { margin-top: 14px; color: #d4af37; font-size: 13px; font-weight: 500; }
  .card-warn { margin-top: 14px; color: #f59e0b; font-size: 12px; }
  footer { padding: 0 40px 24px; color: #586273; font-size: 12px; line-height: 1.6; }
  code { background: #1f2937; padding: 1px 6px; border-radius: 4px; font-size: 12px; }
</style>
</head>
<body>
  <header>
    <h1>Kojie Field Toolkit</h1>
    <div class="sub">Offline DOE field calculators · v${app.getVersion()} · no network</div>
  </header>
  <main>${cards}</main>
  <footer>
    All apps run entirely on this machine. No telemetry, no auto-update, no outbound network.
    The installer is the entitlement — every gate is bypassed because you bought the package.
  </footer>
</body>
</html>`;
}

function startInternalServer(webRoot: string): Promise<{ port: number; missing: string[] }> {
  const application = express();
  application.disable("x-powered-by");
  application.disable("etag"); // deterministic responses, harmless for static bundles

  const missing: string[] = [];
  for (const a of APPS) {
    const dir = path.join(webRoot, a.slug);
    if (!fs.existsSync(path.join(dir, "index.html"))) {
      missing.push(a.slug);
      continue;
    }
    // Serve the artifact at its mounted prefix. Vite was built with
    // BASE_PATH=/<slug>/ so all asset URLs already resolve correctly.
    application.use(`/${a.slug}`, express.static(dir, { fallthrough: true, index: "index.html" }));
    // SPA fallback for client-side routing under this prefix.
    application.get(new RegExp(`^/${a.slug}/.*`), (_req, res) => {
      res.sendFile(path.join(dir, "index.html"));
    });
  }

  application.get("/", (_req, res) => {
    res.type("html").send(renderLauncher(missing));
  });

  return new Promise((resolve, reject) => {
    const server = http.createServer(application);
    server.on("error", reject);
    // Bind explicitly to loopback so the firewall reviewer sees we never
    // listen on the network. Port 0 = OS picks an ephemeral free port.
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") resolve({ port: addr.port, missing });
      else reject(new Error("server.address() returned null"));
    });
  });
}

function hardenSession(allowedPort: number) {
  // Block ALL outbound network requests except our own loopback origin.
  // This is the belt-and-suspenders companion to the CSP — if any future
  // code tries to fetch a CDN font or analytics pixel, it gets denied
  // here instead of leaking out.
  //
  // We intentionally do NOT allow `localhost` or other 127.0.0.1 ports —
  // an IT review will (correctly) flag any broad "loopback OK" rule
  // because it would let the app talk to other local services the user
  // has running (Docker, dev DBs, etc.). Lock to our exact port.
  // `data:` / `blob:` are allowed because Vite-built bundles use data
  // URLs for inlined SVG icons and blob URLs for image previews.
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const u = new URL(details.url);
      if (u.protocol === "data:" || u.protocol === "blob:" || u.protocol === "file:" || u.protocol === "devtools:") {
        return callback({ cancel: false });
      }
      const allowed =
        (u.protocol === "http:" || u.protocol === "ws:") &&
        u.hostname === "127.0.0.1" &&
        u.port === String(allowedPort);
      callback({ cancel: !allowed });
    } catch {
      callback({ cancel: true });
    }
  });
}

async function createWindow() {
  const webRoot = resolveWebRoot();
  if (!fs.existsSync(webRoot)) {
    fs.mkdirSync(webRoot, { recursive: true });
  }
  const { port } = await startInternalServer(webRoot);
  // Install the network allowlist AFTER we know the bound port so we
  // can lock the rule to that exact value instead of allowing all of
  // loopback. Must happen before the first window loads.
  hardenSession(port);

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#0b0f17",
    title: `Kojie Field Toolkit v${app.getVersion()}`,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      // Critical: no remote module, no insecure content.
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
  });

  // Lock down navigation: anything whose ORIGIN isn't exactly our
  // ephemeral loopback URL is denied, including window.open. We compare
  // parsed origins (not startsWith) so a malicious bundle can't slip a
  // navigation past us with e.g. `http://127.0.0.1:${port}.evil.com/`.
  // We do NOT call shell.openExternal — the procurement story is "this
  // app has no way to reach the internet, verifiable with Wireshark."
  const allowedOrigin = `http://127.0.0.1:${port}`;
  const isAllowed = (url: string): boolean => {
    try { return new URL(url).origin === allowedOrigin; } catch { return false; }
  };
  win.webContents.on("will-navigate", (e, url) => {
    if (!isAllowed(url)) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowed(url)) win.webContents.loadURL(url);
    return { action: "deny" };
  });

  await win.loadURL(allowedOrigin + "/");
  if (IS_DEV) win.webContents.openDevTools({ mode: "detach" });
}

// Single-instance lock so launching from the Start Menu twice focuses the
// existing window instead of starting two Express servers.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });

  app.whenReady().then(async () => {
    // Defense in depth: deny any external shell.openExternal request.
    const origOpen = shell.openExternal.bind(shell);
    shell.openExternal = async (url: string) => {
      console.warn(`[field-toolkit] blocked shell.openExternal: ${url}`);
      return;
    };
    void origOpen; // silence unused-var if linter complains
    await createWindow();
    app.on("activate", async () => {
      if (BrowserWindow.getAllWindows().length === 0) await createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
