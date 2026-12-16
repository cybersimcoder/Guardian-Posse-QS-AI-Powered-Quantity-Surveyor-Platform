import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { isabelleHarnessDownload } from "./isabelleHarnessDownload";

const directories: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-download-test-"));
  directories.push(root);
  fs.mkdirSync(path.join(root, "formal"), { recursive: true });
  fs.mkdirSync(path.join(root, "scripts/spiderclaw-pi"), { recursive: true });
  fs.writeFileSync(path.join(root, "formal/ROOT"), "session Example = HOL +");
  fs.writeFileSync(path.join(root, "scripts/spiderclaw-pi/isabelle-harness.mjs"),
    'console.log("embedded runner", ...process.argv.slice(2));');
  return root;
}
afterEach(() => { for (const root of directories.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });

describe("packaged Isabelle harness download", () => {
  it.each(["artifacts/api-server/src/routes", "artifacts/api-server/dist"])(
    "resolves fixed assets from %s", (directory) => {
      const root = fixture();
      expect(isabelleHarnessDownload(path.join(root, directory))).toContain("embedded runner");
    },
  );
  it("honors an explicit packaged source root without falling back", () => {
    const root = fixture();
    expect(isabelleHarnessDownload("/unrelated", root)).toContain("embedded runner");
    expect(() => isabelleHarnessDownload(path.join(root, "artifacts"), "/absent")).toThrow("assets unavailable");
  });
  it("fails closed when a packaged runner is missing", () => {
    const root = fixture();
    fs.unlinkSync(path.join(root, "scripts/spiderclaw-pi/isabelle-harness.mjs"));
    expect(() => isabelleHarnessDownload(root)).toThrow("assets unavailable");
  });
  it("produces an executable standalone download with forwarded arguments", () => {
    const root = fixture();
    const script = path.join(root, "download.sh");
    fs.writeFileSync(script, isabelleHarnessDownload(root));
    const result = spawnSync("bash", [script, "--source-root", root, "--offline"], { encoding: "utf8" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`embedded runner --source-root ${root} --offline`);
  });
});
