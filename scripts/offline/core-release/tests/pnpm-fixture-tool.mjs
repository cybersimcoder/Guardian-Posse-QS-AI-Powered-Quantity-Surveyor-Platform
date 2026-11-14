// Test prerequisite discovery only. Never a native tool review or authority.
import fs from "node:fs";
import path from "node:path";

export function resolvePnpmFixtureTool(command) {
  const real = fs.realpathSync(command);
  // setup-pnpm supplies a regular shell shim in node_modules/.bin; Nix and
  // ordinary npm installations commonly supply a symlink to bin/pnpm.cjs.
  const roots = [path.dirname(path.dirname(real)),
    path.resolve(path.dirname(command), "../pnpm")];
  for (const root of [...new Set(roots)]) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
      const entry = path.join(root, "bin/pnpm.cjs");
      if (pkg.name === "pnpm" && pkg.version === "10.26.1" &&
          fs.lstatSync(entry).isFile()) return fs.realpathSync(entry);
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
    }
  }
  throw Error("Existing pnpm 10.26.1 package and Node entry required; fixture must not be skipped");
}
