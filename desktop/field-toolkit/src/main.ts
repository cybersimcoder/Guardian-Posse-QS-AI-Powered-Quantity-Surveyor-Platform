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
import { app, BrowserWindow, dialog, net, session, shell, Menu, type MenuItemConstructorOptions } from "electron";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";
import { detectSpark, proxyChat, type SparkStatus } from "./ai";

/**
 * Source-of-truth for the update-check endpoint. Hits GitHub's public
 * Releases API only when the user clicks Help → Check for Updates.
 *
 * Procurement story (NEVER weaken without security review):
 *   · No background polling — only fires on explicit user click.
 *   · Only outbound destination ever contacted from the main process
 *     other than the user's own LAN AI endpoint.
 *   · No request body, no headers carrying identity, no telemetry.
 *   · The repo is public; GitHub returns the same JSON to everyone.
 *
 * If your fork of the toolkit lives elsewhere, change UPDATE_REPO to
 * `owner/repo` of your release source and the menu will follow.
 */
const UPDATE_REPO = "kojie-works/kojie-monorepo";
const UPDATE_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;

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

/** Block any network request that isn't to our own localhost server.
 *
 *  Two carve-outs (and ONLY two):
 *    · allowedOrigin — the local 127.0.0.1 static server (renderer)
 *    · The exact GitHub Releases /latest URL for THIS repo, ONLY when
 *      the user actively clicked Help → Check for Updates (gated on
 *      `updateCheckInFlight`) AND ONLY for main-process-originated
 *      requests (where `details.webContentsId` is undefined — renderer
 *      requests always carry a numeric webContentsId, so they cannot
 *      ride the temporary allow window).
 *
 *  The Spark/Ollama AI endpoint is NOT carved out here because the
 *  main-process proxy in src/ai.ts uses Node's `http` module, which is
 *  outside Electron's webRequest pipeline — it doesn't need a carve-out
 *  and the renderer talks to /__ai/chat on `allowedOrigin`, never to
 *  the AI endpoint directly.
 *
 *  Every other outbound request is silently dropped. */
let updateCheckInFlight = false;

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
      // GitHub Releases API: only the EXACT UPDATE_URL, only while a
      // user-initiated check is in flight, only from the main process
      // (`webContentsId` is undefined for non-renderer requests). The
      // flag is set right before `net.request` and cleared in `finally`.
      // No background polling, no renderer fetch, no wildcard path on
      // api.github.com — procurement story stays intact.
      if (
        updateCheckInFlight &&
        details.webContentsId === undefined &&
        url === UPDATE_URL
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

/**
 * Build a minimal application menu that exposes a single
 * Help → Check for Updates… item. Everything else stays hidden — workers
 * don't need File/Edit/View, and adding them encourages copy/paste of
 * regulated data out of the app.
 *
 * Wired into `app.whenReady()` below so it replaces the default menu
 * before any window appears.
 */
function buildAppMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: "Help",
      submenu: [
        {
          label: "Check for Updates…",
          click: () => { void checkForUpdatesInteractive(); },
        },
        { type: "separator" },
        {
          label: "About Kojie Field Toolkit",
          click: () => {
            const focused = BrowserWindow.getFocusedWindow() ?? undefined;
            dialog.showMessageBox(focused as BrowserWindow, {
              type: "info",
              title: "About Kojie Field Toolkit",
              message: `Kojie Field Toolkit ${app.getVersion()}`,
              detail:
                "Fully-offline DOE field calculators — Guardian-QS, Kojie-Tools, AutoSpec.\n\n" +
                "This app does not phone home. The only outbound connection " +
                "the main process ever makes is to a local AI endpoint " +
                "(Ollama / NVIDIA Spark) when you have one configured, and " +
                "to GitHub's public Releases API when you click Check for " +
                "Updates.",
              buttons: ["OK"],
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/**
 * One-shot, user-initiated update check. NEVER called from a timer.
 *
 * Compares this build's version (from package.json baked in at build
 * time) to the `tag_name` of the latest GitHub Release. Shows a dialog
 * either way so the user has feedback that the click did something.
 */
async function checkForUpdatesInteractive(): Promise<void> {
  const focused = BrowserWindow.getFocusedWindow() ?? undefined;
  const here = `v${app.getVersion()}`;

  updateCheckInFlight = true;
  try {
    const latest = await fetchLatestRelease();
    const there = latest.tag_name;
    const upToDate = compareSemver(here, there) >= 0;

    if (upToDate) {
      await dialog.showMessageBox(focused as BrowserWindow, {
        type: "info",
        title: "Kojie Field Toolkit",
        message: "You're up to date.",
        detail: `Installed: ${here}\nLatest release: ${there}`,
        buttons: ["OK"],
      });
      return;
    }

    const choice = await dialog.showMessageBox(focused as BrowserWindow, {
      type: "info",
      title: "Kojie Field Toolkit",
      message: `A new version is available: ${there}`,
      detail:
        `Installed: ${here}\nLatest release: ${there}\n\n` +
        "Open the release page to download the signed installer? " +
        "The toolkit does not auto-install updates — you stay in control.",
      buttons: ["Open Release Page", "Not Now"],
      defaultId: 0,
      cancelId: 1,
    });

    if (choice.response === 0) {
      shell.openExternal(latest.html_url).catch(() => {});
    }
  } catch (err) {
    await dialog.showMessageBox(focused as BrowserWindow, {
      type: "warning",
      title: "Kojie Field Toolkit",
      message: "Couldn't check for updates.",
      detail:
        `Installed: ${here}\n\n` +
        `Reason: ${(err as Error).message}\n\n` +
        "This can happen offline or if your network blocks GitHub. " +
        "Visit https://github.com/" + UPDATE_REPO + "/releases directly " +
        "to see what's available.",
      buttons: ["OK"],
    });
  } finally {
    updateCheckInFlight = false;
  }
}

interface GitHubRelease {
  tag_name: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
}

/**
 * Fetch /releases/latest via Electron's `net` module (not Node's `http`)
 * so the request is subject to the session's webRequest filter — i.e.
 * a future tightening of the allow-list will also gate the update check.
 */
function fetchLatestRelease(): Promise<GitHubRelease> {
  return new Promise((resolve, reject) => {
    const req = net.request({
      method: "GET",
      url: UPDATE_URL,
      redirect: "follow",
    });
    req.setHeader("Accept", "application/vnd.github+json");
    req.setHeader("User-Agent", `KojieFieldToolkit/${app.getVersion()}`);

    const chunks: Buffer[] = [];
    req.on("response", (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        reject(new Error(`GitHub returned HTTP ${res.statusCode}`));
        return;
      }
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as GitHubRelease;
          if (!payload?.tag_name || !payload?.html_url) {
            reject(new Error("Unexpected response shape from GitHub"));
            return;
          }
          resolve(payload);
        } catch (e) {
          reject(new Error("Couldn't parse GitHub response: " + (e as Error).message));
        }
      });
      res.on("error", (e: Error) => reject(e));
    });
    req.on("error", (e) => reject(e));
    req.end();
  });
}

/** Returns -1 / 0 / 1 like memcmp. Tolerates `v` prefix and ignores
 *  pre-release suffixes (`-rc.1`, etc.) — pre-releases compare equal to
 *  their base version for the purpose of "is there something newer". */
function compareSemver(a: string, b: string): number {
  const norm = (v: string) => v.replace(/^v/, "").split(/[-+]/)[0].split(".").map((p) => parseInt(p, 10) || 0);
  const av = norm(a);
  const bv = norm(b);
  for (let i = 0; i < Math.max(av.length, bv.length); i++) {
    const ai = av[i] ?? 0;
    const bi = bv[i] ?? 0;
    if (ai !== bi) return ai < bi ? -1 : 1;
  }
  return 0;
}

app.whenReady().then(() => {
  buildAppMenu();
  return createWindow();
}).catch((err) => {
  console.error("[field-toolkit] failed to start:", err);
  app.exit(1);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
