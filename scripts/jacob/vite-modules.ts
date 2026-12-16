import path from "node:path";
import { promises as fs } from "node:fs";
import { createPublicKey } from "node:crypto";
import { JACOB_MODULES } from "../../lib/jacob-shell/src/areas";

const root = path.resolve(import.meta.dirname, "../..");
export function jacobSourceModule(file: string | undefined) {
  const normalized = file?.replaceAll("\\", "/") ?? "";
  return JACOB_MODULES.find(m => normalized.includes(`/lib/jacob-${m.id}/`) || normalized.includes(`/artifacts/${m.id}/src/`));
}
export function jacobAliasTarget(source: string, importer: string | undefined) {
  const module = jacobSourceModule(importer);
  return module ? path.join(root, "lib", `jacob-${module.id}`, "src", source) : null;
}

/**
 * Preserve each migrated module's real asset/router base while compiling it
 * into the SAME frontend graph. No iframe, reverse proxy, or second app server.
 */
export function jacobModulesPlugin(workspaceRoot = root) {
  const publicKeyId = "\0jacob/legal-verifier-public-key";
  const publicKeyPath = path.join(workspaceRoot, "artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem");
  return {
    name: "jacob-consolidated-modules",
    enforce: "pre" as const,
    async resolveId(source: string, importer?: string) {
      if (jacobSourceModule(importer)?.id !== "verified-legal-ai") return null;
      const [file, query = ""] = source.split("?");
      if (!file.endsWith("/verifier-signing-key.pub.pem") || !new URLSearchParams(query).has("raw")) return null;
      const candidate = path.resolve(path.dirname(importer!.split("?")[0]), file);
      if (await fs.realpath(candidate) !== await fs.realpath(publicKeyPath)) {
        throw new Error("Unadmitted verifier public-key import");
      }
      return publicKeyId;
    },
    async load(this: { addWatchFile(file: string): void }, id: string) {
      if (id !== publicKeyId) return null;
      const expected = path.join(await fs.realpath(path.dirname(publicKeyPath)), "verifier-signing-key.pub.pem");
      if (await fs.realpath(publicKeyPath) !== expected) throw new Error("Verifier public key escaped its declared source");
      const pem = await fs.readFile(publicKeyPath, "utf8");
      if (!/-----BEGIN (?:RSA )?PUBLIC KEY-----/.test(pem) || /PRIVATE KEY/.test(pem)) {
        throw new Error("The verifier asset is not a public key");
      }
      createPublicKey(pem);
      this.addWatchFile(publicKeyPath);
      // Exact checked-in public trust anchor; never fetch an untrusted key or
      // relax Vite's filesystem deny rules for arbitrary PEM/private files.
      return `export default ${JSON.stringify(pem)};`;
    },
    async transform(code: string, file: string) {
      const module = jacobSourceModule(file);
      if (!module || !/\.[cm]?[jt]sx?(?:\?|$)/.test(file)) return null;
      let result = code
        .replace(/import\.meta\.env\.BASE_URL/g, JSON.stringify(`${module.path}/`))
        .replace(/(["'])@clerk\/react\1/g, JSON.stringify(path.join(workspaceRoot, "artifacts/guardian-qs/src/lib/jacob-clerk-provider.tsx")))
        .replace(/(["'])@tanstack\/react-query\1/g, JSON.stringify(path.join(workspaceRoot, "artifacts/guardian-qs/src/lib/jacob-query-provider.tsx")));
      // Only rewrite existing public assets, NEVER API/action/navigation URLs.
      const publicRoot = path.join(workspaceRoot, "artifacts", module.id, "public");
      const candidates = [...new Set([...result.matchAll(/(["'])(\/[^"'\\\n]*)\1/g)].map(m => m[2]))];
      for (const candidate of candidates) {
        if (/^\/(?:api|_clerk|ws)(?:\/|$)/.test(candidate)) continue;
        const assetPath = candidate.split(/[?#]/)[0];
        const target = path.resolve(publicRoot, `.${assetPath}`);
        if (!target.startsWith(`${publicRoot}${path.sep}`) || !(await fs.stat(target).catch(() => null))?.isFile()) continue;
        const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        result = result.replace(new RegExp(`(["'])${escaped}\\1`, "g"), (_match, quote) => `${quote}${module.path}${candidate}${quote}`);
      }
      return result === code ? null : { code: result, map: null };
    },
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: () => void) => {
        if (req.method !== "GET" && req.method !== "HEAD") { next(); return; }
        let pathname: string;
        try { pathname = decodeURIComponent((req.url ?? "").split("?")[0]); } catch { next(); return; }
        const module = JACOB_MODULES.find(m => pathname.startsWith(`${m.path}/`));
        if (!module) { next(); return; }
        const relative = pathname.slice(module.path.length + 1);
        if (!relative || relative.split("/").some(segment => segment.startsWith("."))) { next(); return; }
        const publicRoot = path.join(workspaceRoot, "artifacts", module.id, "public");
        const target = path.resolve(publicRoot, relative);
        if (!target.startsWith(`${publicRoot}${path.sep}`)) { next(); return; }
        const stat = await fs.stat(target).catch(() => null);
        if (!stat?.isFile()) { next(); return; }
        let realRoot: string, realTarget: string;
        try { [realRoot, realTarget] = await Promise.all([fs.realpath(publicRoot), fs.realpath(target)]); }
        catch { res.statusCode = 503; res.end("Public asset unavailable."); return; }
        if (!realTarget.startsWith(`${realRoot}${path.sep}`)) { res.statusCode = 403; res.end("Public asset boundary rejected."); return; }
        // Let Vite's own static middleware set MIME and conditional headers.
        req.url = `/@fs/${realTarget}${req.url.includes("?") ? `?${req.url.split("?").slice(1).join("?")}` : ""}`;
        next();
      });
    },
    async writeBundle(options: { dir?: string }) {
      if (!options.dir) throw new Error("Jacob requires a known consolidated output directory.");
      for (const module of JACOB_MODULES) {
        const publicRoot = path.join(workspaceRoot, "artifacts", module.id, "public");
        if (!await fs.stat(publicRoot).catch(() => null)) continue;
        const realRoot = await fs.realpath(publicRoot);
        await fs.cp(publicRoot, path.join(options.dir, module.path.slice(1)), {
          recursive: true, dereference: true,
          filter: async source => {
            const real = await fs.realpath(source);
            if (real !== realRoot && !real.startsWith(`${realRoot}${path.sep}`)) throw new Error(`Public asset escaped its module: ${module.id}`);
            return true;
          },
        });
      }
    },
  };
}

/** Scope legacy themes to their module; the shared Jacob shell stays stable. */
export function jacobScopedStyles() {
  return {
    postcssPlugin: "jacob-module-style-boundary",
    Once(rootNode: any) {
      const module = jacobSourceModule(rootNode.source?.input?.file);
      if (!module) return;
      const scope = `:where([data-jacob-module="${module.id}"])`;
      rootNode.walkRules((rule: any) => {
        let parent = rule.parent;
        while (parent) {
          if (parent.type === "atrule" && /keyframes$/i.test(parent.name)) return;
          parent = parent.parent;
        }
        rule.selectors = rule.selectors.map((selector: string) => {
          const replaced = selector.replace(/:root\b|:host\b|^(?:html|body)(?=[\s.:#\[]|$)/g, scope);
          return replaced.includes(scope) ? replaced : `${scope} ${replaced}`;
        });
      });
    },
  };
}
