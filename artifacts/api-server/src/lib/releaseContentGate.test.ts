import { it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertReleaseContent, rebaseOfflineApiSelfLink, pruneOfflineParserFixtures } from "./releaseContentGate.js";

it("rebases only the known API checkout link and verifies the delivered bytes", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-offline-content-"));
  try {
    const checkout = path.join(root, "artifacts/api-server");
    const runtime = path.join(root, "runtime");
    const link = path.join(runtime, "node_modules/.pnpm/node_modules/@workspace/api-server");
    fs.mkdirSync(checkout, { recursive: true });
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.writeFileSync(path.join(runtime, "readme.txt"), "Nucleus and PCM");
    fs.symlinkSync(path.relative(path.dirname(link), checkout), link, "dir");
    expect(() => assertReleaseContent(runtime)).toThrow();
    rebaseOfflineApiSelfLink(root, runtime);
    expect(fs.realpathSync(link)).toBe(runtime);
    expect(() => assertReleaseContent(runtime)).not.toThrow();
    fs.unlinkSync(link);
    fs.symlinkSync(checkout, link, "dir");
    fs.renameSync(checkout, checkout + "-other");
    expect(() => assertReleaseContent(runtime)).toThrow();
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

it("omits only the reviewed parser version's development fixtures, retaining runtime and license", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-parser-content-"));
  try {
    const parser = path.join(root, "node_modules/pdf-parse");
    fs.mkdirSync(path.join(parser, "test/data"), { recursive: true });
    fs.writeFileSync(path.join(parser, "package.json"), JSON.stringify({ name: "pdf-parse", version: "1.1.1" }));
    for (const file of ["index.js", "LICENSE", "test/data/invalid.pdf"])
      fs.writeFileSync(path.join(parser, file), "synthetic");
    pruneOfflineParserFixtures(root);
    expect(fs.existsSync(path.join(parser, "test"))).toBe(false);
    expect(fs.existsSync(path.join(parser, "index.js"))).toBe(true);
    expect(fs.existsSync(path.join(parser, "LICENSE"))).toBe(true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
