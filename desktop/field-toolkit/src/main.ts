/**
 * Kojie Field Toolkit — Electron main process.
 *
 * Boots a private localhost-only HTTP server that serves three pre-built
 * static web bundles (guardian-qs Field Mode, kojie-tools, autospec) from
 * disk, then opens a BrowserWindow pointed at the local URL.
 *
 * Hard guarantees enforced here (the procurement story):
 *   1. Server binds to 127.0.0.1 only — no LAN exposure.
 *   2. Random ephemeral port per launch — no fixed listening port.
 *   3. All external network requests from the renderer are blocked
 *      by a session-level request filter. The bundled web apps cannot
 *      phone home, even if a future build accidentally adds a fetch.
 *   4. Navigation outside the local origin is intercepted; external
 *      links open in the user's default browser instead of the app.
 *
 * The static server is intentionally built on Node's core `http`/`fs`
 * modules with zero third-party dependencies — easier to audit, no
 * supply-chain surface beyond Electron itself.
 */
import { app, BrowserWindow, session, shell, Menu } from "electron";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";
import { detectSpark, proxyChat, type SparkStatus } from "./ai";

const isDev = !app.isPackaged;

/**
 * Cached Spark status. Probed once at boot and on demand via
 * `/__ai/status?refresh=1`. We deliberately do NOT poll on a timer —
 * polling generates background traffic that procurement audits flag.
 */
let sparkStatus: SparkStatus = {
  available: false,
  endpoint: null,
  models: [],
  detectedAt: 0,
};

/** Where the staged web bundles live. */
function webRoot(): string {
  if (isDev) {
    // dev: served from desktop/field-toolkit/resources/web
    return path.resolve(__dirname, "..", "resources", "web");
  }
  // packaged: electron-builder copies resources/web → process.resourcesPath/web
  return path.join(process.resourcesPath, "web");
}

/** Minimal MIME map — covers everything Vite emits. */
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js":   "application/javascript; charset=utf-8",
  ".mjs":  "application/javascript; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg":  "image/svg+xml",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif":  "image/gif",
  ".webp": "image/webp",
  ".ico":  "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf":  "font/ttf",
  ".txt":  "text/plain; charset=utf-8",
  ".map":  "application/json; charset=utf-8",
  ".pdf":  "application/pdf",
};

/**
 * Routing strategy (single-app-at-root, two-apps-at-subpath):
 *   /kojie-tools/* → resources/web/kojie/*   (SPA fallback to its own index.html)
 *   /autospec/*    → resources/web/autospec/*
 *   /*             → resources/web/guardian/* (SPA fallback to its own index.html)
 */
function resolveFsPath(root: string, urlPath: string): { fsPath: string; spaIndex: string } {
  // Strip query string + decode.
  const cleanPath = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);

  if (cleanPath.startsWith("/kojie-tools")) {
    const sub = cleanPath.slice("/kojie-tools".length) || "/";
    return {
      fsPath: path.join(root, "kojie", sub),
      spaIndex: path.join(root, "kojie", "index.html"),
    };
  }
  if (cleanPath.startsWith("/autospec")) {
    const sub = cleanPath.slice("/autospec".length) || "/";
    return {
      fsPath: path.join(root, "autospec", sub),
      spaIndex: path.join(root, "autospec", "index.html"),
    };
  }
  return {
    fsPath: path.join(root, "guardian", cleanPath),
    spaIndex: path.join(root, "guardian", "index.html"),
  };
}

/** Reject any resolved path that escapes the bundle root (path traversal guard). */
function isUnderRoot(filePath: string, root: string): boolean {
  const rel = path.relative(root, filePath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function sendFile(res: http.ServerResponse, filePath: string, status = 200): void {
  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = status;
  res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
  res.setHeader("Cache-Control", "no-store");
  fs.createReadStream(filePath)
    .on("error", () => { res.statusCode = 500; res.end(); })
    .pipe(res);
}

/** Spin up the local static server and return its URL. */
function startLocalServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    const root = webRoot();

    const server = http.createServer(async (req, res) => {
      try {
        const url = req.url ?? "/";

        // ── AI proxy routes ────────────────────────────────────────
        // Surfaced to the renderer as same-origin so the existing
        // webRequest lockdown stays intact. All upstream traffic to
        // Spark/Ollama originates here in the main process.
        if (url.startsWith("/__ai/status")) {
          if (url.includes("refresh=1") || sparkStatus.detectedAt === 0) {
            sparkStatus = await detectSpark();
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          return res.end(JSON.stringify(sparkStatus));
        }
        if (url.startsWith("/__ai/chat") && req.method === "POST") {
          if (!sparkStatus.available || !sparkStatus.endpoint) {
            res.statusCode = 503;
            res.setHeader("Content-Type", "application/json");
            return res.end(JSON.stringify({ error: "Spark not available" }));
          }
          const chunks: Buffer[] = [];
          req.on("data", (c: Buffer) => chunks.push(c));
          req.on("end", () => {
            proxyChat(sparkStatus.endpoint!, Buffer.concat(chunks), res);
          });
          req.on("error", (err) => {
            console.error("[field-toolkit] chat request error:", err);
            if (!res.headersSent) { res.statusCode = 400; res.end(); }
          });
          return;
        }

        const { fsPath, spaIndex } = resolveFsPath(root, url);

        if (!isUnderRoot(fsPath, root)) {
          res.statusCode = 403;
          return res.end("forbidden");
        }

        // If the path is a directory, serve its index.html.
        let target = fsPath;
        try {
          const st = fs.statSync(target);
          if (st.isDirectory()) target = path.join(target, "index.html");
        } catch {
          // Doesn't exist — fall through to SPA fallback below.
        }

        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          return sendFile(res, target);
        }

        // SPA fallback: serve the app's index.html and let client-side
        // routing handle the deep link.
        if (fs.existsSync(spaIndex)) {
          return sendFile(res, spaIndex);
        }

        res.statusCode = 404;
        res.end("not found");
      } catch (err) {
        console.error("[field-toolkit] request error:", err);
        res.statusCode = 500;
        res.end("internal error");
      }
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (typeof addr === "object" && addr) {
        resolve(`http://127.0.0.1:${addr.port}`);
      } else {
        reject(new Error("failed to bind local server"));
      }
    });
  });
}

/** Block any network request that isn't to our own localhost server. */
function lockDownNetwork(allowedOrigin: string): void {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["<all_urls>"] },
    (details, callback) => {
      const url = details.url;
      if (
        url.startsWith(allowedOrigin) ||
        url.startsWith("devtools://") ||
        url.startsWith("chrome-extension://") ||
        url.startsWith("file://") ||
        url.startsWith("data:") ||
        url.startsWith("blob:")
      ) {
        return callback({ cancel: false });
      }
      console.warn(`[field-toolkit] blocked external request: ${url}`);
      callback({ cancel: true });
    },
  );
}

async function createWindow(): Promise<void> {
  const origin = await startLocalServer();
  lockDownNetwork(origin);

  // Probe Spark at boot so the first /__ai/status call is instant.
  // Fire-and-forget; failure leaves sparkStatus.available=false.
  detectSpark().then((s) => {
    sparkStatus = s;
    if (s.available) {
      console.log(`[field-toolkit] Spark detected at ${s.endpoint} (${s.models.length} models)`);
    } else {
      console.log("[field-toolkit] no local AI endpoint detected — running pure-offline");
    }
  }).catch(() => { /* already absorbed in detectSpark */ });

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 720,
    title: "Kojie Field Toolkit",
    backgroundColor: "#0b0f17",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  // External links → user's default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(origin)) {
      shell.openExternal(url).catch(() => {});
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(origin)) {
      e.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  // Boot straight into Field Mode — the curated offline catalog.
  await win.loadURL(`${origin}/field-mode`);

  if (isDev) win.webContents.openDevTools({ mode: "detach" });
}

// Strip the default menu — workers don't need File/Edit/View.
Menu.setApplicationMenu(null);

app.whenReady().then(createWindow).catch((err) => {
  console.error("[field-toolkit] failed to start:", err);
  app.exit(1);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
