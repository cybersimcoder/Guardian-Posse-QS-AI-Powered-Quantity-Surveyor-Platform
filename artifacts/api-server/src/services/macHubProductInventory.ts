import { readdir, lstat, readFile } from "node:fs/promises";
import path from "node:path";

type Product = {
  id: string; title: string;
  payloadState: "built-payload-present" | "source-only" | "unavailable";
  payloadModifiedAt: string | null;
};

// This inventories delivery-root payloads, NOT activation, native packages,
// licensing, signatures or compliance. The caller supplies a host-local gate.
export async function readMacHubProductInventory(root = process.env.GP_HUB_PRODUCT_ROOT) {
  const unavailable = { state: "unavailable" as const, truncated: false, products: [] as Product[] };
  if (!root || !path.isAbsolute(root)) return unavailable;
  try {
    const directory = path.join(root, "artifacts");
    if (!(await lstat(directory)).isDirectory()) return unavailable;
    const entries = (await readdir(directory, { withFileTypes: true }))
      .filter(e => e.isDirectory() && /^[a-z0-9][a-z0-9-]{0,79}$/.test(e.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const products: Product[] = [];
    for (const entry of entries.slice(0, 50)) {
      const productRoot = path.join(directory, entry.name);
      let title = entry.name === "guardianposse-grid" ? "Guardian Posse PCM^RTOS" : entry.name.replaceAll("-", " ");
      // Read a bounded installed artifact title, not arbitrary source or credentials.
      try {
        if (!(await lstat(path.join(productRoot, ".replit-artifact"))).isDirectory()) throw new Error("manifest_directory_unavailable");
        const manifest = path.join(productRoot, ".replit-artifact", "artifact.toml");
        const info = await lstat(manifest);
        if (info.isFile() && info.size <= 16_384) {
          const text = await readFile(manifest, "utf8");
          title = text.match(/^title\s*=\s*"([^"\r\n]{1,128})"/m)?.[1] ?? title;
        }
      } catch { /* Product identifier remains visible without a manifest. */ }
      let payloadState: Product["payloadState"] = "source-only";
      let payloadModifiedAt: string | null = null;
      try {
        const dist = path.join(productRoot, "dist");
        const publicDir = path.join(dist, "public");
        // Do not follow payload symlinks outside the delivery root.
        if (!(await lstat(dist)).isDirectory() || !(await lstat(publicDir)).isDirectory()) {
          payloadState = "unavailable";
        } else {
          const payload = await lstat(path.join(publicDir, "index.html"));
          if (payload.isFile() && payload.size > 0) {
            payloadState = "built-payload-present";
            payloadModifiedAt = payload.mtime.toISOString();
          } else payloadState = "unavailable";
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") payloadState = "unavailable";
      }
      products.push({ id: entry.name, title, payloadState, payloadModifiedAt });
    }
    return { state: "available" as const, truncated: entries.length > products.length, products };
  } catch { return unavailable; }
}
