import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Inspect the assembled resources before release signing or distribution.
export default async function checkReleaseContent(context) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const resources = context.electronPlatformName === "darwin"
    ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents/Resources")
    : path.join(context.appOutDir, "resources");
  execFileSync("python3", [path.join(root, "scripts/release-content-gate.py"), resources],
    { stdio: "inherit" });
}
