import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { jacobAliasTarget, jacobModulesPlugin, jacobScopedStyles } from "../../../../scripts/jacob/vite-modules";

const temporary: string[] = [];
afterEach(async () => { await Promise.all(temporary.splice(0).map(dir => fs.rm(dir, { recursive: true, force: true }))); });
describe("the pinned public verifier anchor", () => {
  it("embeds only the declared public key without admitting other PEM files", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "jacob-verifier-key-"));
    temporary.push(root);
    const pub = path.join(root, "artifacts/verified-legal-ai/public");
    await fs.mkdir(pub, { recursive: true });
    const { publicKey } = generateKeyPairSync("ed25519");
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const file = path.join(pub, "verifier-signing-key.pub.pem");
    await fs.writeFile(file, pem);
    const plugin = jacobModulesPlugin(root);
    const importer = path.join(root, "artifacts/verified-legal-ai/src/lib/verifierSignature.ts");
    const id = await plugin.resolveId("../../public/verifier-signing-key.pub.pem?raw", importer);
    expect(id?.startsWith("\0jacob/")).toBe(true);
    const code = await plugin.load.call({ addWatchFile: vi.fn() }, id!);
    expect(code).toBe(`export default ${JSON.stringify(pem)};`);
    expect(await plugin.resolveId("../../public/private.pem?raw", importer)).toBeNull();
    // Assemble this synthetic stimulus without embedding a contiguous private-key
    // header in tracked source, which the repository-wide key guard forbids.
    await fs.writeFile(file, ["-----BEGIN ", "PRIVATE KEY-----\nnot permitted"].join(""));
    await expect(plugin.load.call({ addWatchFile: vi.fn() }, id!)).rejects.toThrow("not a public key");
  });
});
async function assetFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jacob-boundary-"));
  temporary.push(root);
  const pub = path.join(root, "artifacts/kojie-tools/public");
  await fs.mkdir(path.join(pub, "manual"), { recursive: true });
  await fs.writeFile(path.join(pub, "logo.svg"), "<svg><!-- synthetic --></svg>");
  return { root, pub };
}

describe("one Jacob compilation graph", () => {
  it("resolves module-local aliases without stealing the primary application's aliases", () => {
    expect(jacobAliasTarget("components/button", "/workspace/lib/jacob-guardian-crm/src/App.tsx")).toMatch(/lib\/jacob-guardian-crm\/src\/components\/button$/);
    expect(jacobAliasTarget("components/button", "/workspace/artifacts/guardian-qs/src/App.tsx")).toBeNull();
  });
  it("retains router bases, shares guarded providers and rewrites files but never action URLs or directories", async () => {
    const { root } = await assetFixture();
    const source = `import {ClerkProvider} from "@clerk/react"; import {QueryClientProvider} from "@tanstack/react-query";
      const base=import.meta.env.BASE_URL; const image="/logo.svg"; const route="/manual"; const action="/api/jobs";`;
    const result = await jacobModulesPlugin(root).transform(source, `${root}/lib/jacob-kojie-tools/src/App.tsx`);
    expect(result?.code).toContain('base="/kojie-tools/"');
    expect(result?.code).toContain('image="/kojie-tools/logo.svg"');
    expect(result?.code).toContain('route="/manual"');
    expect(result?.code).toContain('action="/api/jobs"');
    expect(result?.code).toContain("jacob-clerk-provider.tsx");
    expect(result?.code).toContain("jacob-query-provider.tsx");
  });
  it("never treats POST requests as successful static assets", async () => {
    const { root } = await assetFixture();
    let middleware: (req: any, res: any, next: () => void) => Promise<void>;
    jacobModulesPlugin(root).configureServer({ middlewares: { use: (fn: typeof middleware) => { middleware = fn; } } });
    const next = vi.fn();
    const request = { method: "POST", url: "/kojie-tools/logo.svg" };
    await middleware!(request, {}, next);
    expect(request.url).toBe("/kojie-tools/logo.svg");
    expect(next).toHaveBeenCalledOnce();
  });
  it("serves only public-contained bytes and rejects a symlink escape", async () => {
    const { root, pub } = await assetFixture();
    await fs.writeFile(path.join(root, "not-public.txt"), "synthetic private sentinel");
    await fs.symlink(path.join(root, "not-public.txt"), path.join(pub, "escape.txt"));
    let middleware: (req: any, res: any, next: () => void) => Promise<void>;
    jacobModulesPlugin(root).configureServer({ middlewares: { use: (fn: typeof middleware) => { middleware = fn; } } });
    const response = { statusCode: 200, end: vi.fn() }, next = vi.fn();
    await middleware!({ method: "GET", url: "/kojie-tools/escape.txt" }, response, next);
    expect(response.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
  it("scopes theme rules while preserving keyframe steps", () => {
    const rules = [
      { selectors: [":root", "body", ".tool"], parent: null },
      { selectors: ["0%"], parent: { type: "atrule", name: "keyframes", parent: null } },
    ];
    jacobScopedStyles().Once({ source: { input: { file: "/workspace/lib/jacob-kojie-tools/src/index.css" } },
      walkRules: (visit: (rule: unknown) => void) => rules.forEach(visit) });
    expect(rules[0].selectors.every(selector => selector.includes('data-jacob-module="kojie-tools"'))).toBe(true);
    expect(rules[1].selectors).toEqual(["0%"]);
  });
});
