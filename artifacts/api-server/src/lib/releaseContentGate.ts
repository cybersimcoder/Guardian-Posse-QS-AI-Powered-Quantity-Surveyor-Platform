import { existsSync, lstatSync, realpathSync, unlinkSync, symlinkSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

/** Use the packaged, fingerprinted asset when bundled; source mode uses the
 * maintained workspace tool. No checkout or remote service is needed offline. */
export function assertReleaseContent(target: string): void {
  const packaged = fileURLToPath(new URL("./release-content-gate.py", import.meta.url));
  const source = fileURLToPath(new URL("../../../../scripts/release-content-gate.py", import.meta.url));
  execFileSync("python3", [existsSync(packaged) ? packaged : source, target],
    { stdio: ["ignore", "pipe", "pipe"] });
}

/** pnpm --legacy deploy retains this one checkout-bound self-reference.
 * Rebase only the verified API self-link; unknown external links stay rejected. */
export function rebaseOfflineApiSelfLink(workspaceRoot: string, runtime: string): void {
  const link = path.join(runtime, "node_modules/.pnpm/node_modules/@workspace/api-server");
  if (!existsSync(link)) return;
  if (lstatSync(link).isSymbolicLink() &&
      realpathSync(link) === realpathSync(path.join(workspaceRoot, "artifacts/api-server"))) {
    unlinkSync(link);
    symlinkSync(path.relative(path.dirname(link), runtime), link, "dir");
  }
}

/** This locked parser version ships deliberately invalid development PDFs.
 * Exclude its tests from delivery, not from inspection. Runtime and license stay. */
export function pruneOfflineParserFixtures(runtime: string): void {
  const parser = path.join(runtime, "node_modules/pdf-parse");
  if (!existsSync(parser)) return;
  const real = realpathSync(parser);
  const relative = path.relative(realpathSync(runtime), real);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error("Offline parser dependency escapes its runtime");
  }
  const pkg = JSON.parse(readFileSync(path.join(real, "package.json"), "utf8"));
  if (pkg.name === "pdf-parse" && pkg.version === "1.1.1") {
    rmSync(path.join(real, "test"), { recursive: true, force: true });
  }
}
