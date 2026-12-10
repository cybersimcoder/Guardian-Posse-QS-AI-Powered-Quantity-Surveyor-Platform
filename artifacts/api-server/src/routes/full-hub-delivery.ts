import { Router, type Express } from "express";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import rateLimit from "express-rate-limit";

const files = {
  "install-mac-hub.sh": "scripts/offline/install-mac-hub.sh",
  "check-full-hub-links.mjs": "scripts/offline/check-full-hub-links.mjs",
  "FULL_HUB_INSTALL.md": "docs/offline-edition/FULL_HUB_INSTALL.md",
} as const;
type Name = keyof typeof files;

export function readFullHubDelivery(root: string) {
  const realRoot = fs.realpathSync(root);
  return Object.entries(files).map(([name, relative]) => {
    const target = path.join(realRoot, relative);
    const real = fs.realpathSync(target);
    if (real !== target || !fs.lstatSync(target).isFile()) {
      throw Error("Installation delivery must use regular, unlinked files");
    }
    const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    let bytes: Buffer;
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size > 1024 * 1024) throw Error("Invalid installation source file");
      bytes = fs.readFileSync(fd);
    } finally { fs.closeSync(fd); }
    return { name: name as Name, bytes, sha256: createHash("sha256").update(bytes).digest("hex") };
  });
}

function sourceRoot() {
  // Fixed server-local candidates only; never use a request path or header.
  for (const root of [process.cwd(), path.resolve(process.cwd(), "../..")]) {
    if (fs.existsSync(path.join(root, files["install-mac-hub.sh"]))) return root;
  }
  throw Error("Reviewed installation files unavailable");
}

export function fullHubDeliveryRouter(root: () => string = sourceRoot) {
  const router = Router();
  router.use(rateLimit({
    windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false,
    message: { error: "installation_download_rate_limited" },
  }));
  router.get(["/", "/:name"], (req, res) => {
    const name = req.params.name;
    if (name && (typeof name !== "string" || name !== "SHA256SUMS" && !Object.hasOwn(files, name))) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const snapshot = readFullHubDelivery(root());
      if (!name) {
        res.json({
          schema: "gp.full-hub.delivery.v1",
          kind: "SOURCE_INSTALLER_TOOLS",
          status: "TARGET_ACCEPTANCE_REQUIRED",
          completeSourceCheckoutRequired: true,
          nativeReleaseIncluded: false,
          independentReleaseSignatureVerified: false,
          authMode: "local",
          installCommand: "bash scripts/offline/install-mac-hub.sh --full-platforms",
          checkCommand: "node scripts/offline/check-full-hub-links.mjs",
          files: snapshot.map(({ name, bytes, sha256 }) => ({ name, bytes: bytes.length, sha256 })),
        });
        return;
      }
      res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
      if (name === "SHA256SUMS") {
        res.type("text/plain").send(snapshot.map(file => `${file.sha256}  ${file.name}\n`).join(""));
        return;
      }
      const file = snapshot.find(file => file.name === name)!;
      if (req.query.sha256 !== undefined && req.query.sha256 !== file.sha256) {
        res.removeHeader("Content-Disposition");
        res.status(409).json({ error: "full_hub_source_changed_refresh_metadata" });
        return;
      }
      res.setHeader("X-Content-SHA256", file.sha256);
      res.type("application/octet-stream").send(file.bytes);
    } catch {
      // Do not leak filesystem paths or silently deliver a partial/stale kit.
      res.status(503).json({ error: "full_hub_installation_files_unavailable" });
    }
  });
  return router;
}

export function releaseCatalogueRouter(root: () => string = sourceRoot) {
  const router = Router();
  router.use(rateLimit({
    windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false,
    message: { error: "release_catalogue_rate_limited" },
  }));
  router.get("/", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const target = path.join(fs.realpathSync(root()), "config/gpjacob-release-catalogue.json");
      const raw = fs.readFileSync(target, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed?.schema !== "gp.gpjacob.release-catalogue.v1" || parsed?.product !== "GPJacob") {
        throw Error("Unexpected release catalogue schema");
      }
      res.json(parsed);
    } catch {
      res.status(503).json({ error: "release_catalogue_unavailable" });
    }
  });
  return router;
}

export function mountFullHubDelivery(app: Express) {
  // These exact GET downloads contain source tools, never keys, data or authority.
  // Mount before cloud decoration; every application/device gate stays in place.
  for (const prefix of ["/api/kojie/full-hub", "/api-server/api/kojie/full-hub"]) {
    app.use(prefix, fullHubDeliveryRouter());
  }
  for (const prefix of ["/api/kojie/release-catalogue", "/api-server/api/kojie/release-catalogue"]) {
    app.use(prefix, releaseCatalogueRouter());
  }
}
