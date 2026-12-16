// Development-fixture cache integrity only; not release signing or Mac qualification.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const digest = value => createHash("sha256").update(value).digest("hex");
export function fixtureState(base, expected, recipeFiles) {
  const runtime = path.join(base, "runtime");
  if (!fs.lstatSync(runtime).isDirectory() || fs.lstatSync(runtime).isSymbolicLink())
    throw Error("Fixture runtime must be a real directory");
  const files = [];
  function walk(directory) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(directory, item.name);
      const relative = path.relative(runtime, absolute).split(path.sep).join("/");
      const stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink()) {
        const target = fs.realpathSync(absolute);
        if (!target.startsWith(runtime + path.sep)) throw Error("Fixture symlink escapes runtime");
        files.push({ path: relative, link: fs.readlinkSync(absolute) });
      } else if (stat.isDirectory()) walk(absolute);
      else if (stat.isFile()) files.push({ path: relative, sha256: digest(fs.readFileSync(absolute)), mode: stat.mode & 0o777 });
      else throw Error("Unsupported fixture file");
    }
  }
  walk(runtime);
  for (const binary of ["postgres", "psql", "initdb", "pg_ctl", "createdb"]) {
    const item = files.find(file => file.path === `bin/${binary}`);
    if (!item?.sha256 || !(item.mode & 0o111)) throw Error("Required fixture executable missing");
  }
  return {
    schema: "gp.catalog-postgres-fixture-cache.v1", sourceSha256: expected,
    platform: process.platform, arch: process.arch, runtimePrefix: fs.realpathSync(runtime),
    recipeSha256: digest(recipeFiles.map(file => digest(fs.readFileSync(file))).join("\n")), files,
  };
}
export function checkFixtureState(base, expected, recipeFiles) {
  try {
    return JSON.stringify(JSON.parse(fs.readFileSync(path.join(base, "runtime-state.json"), "utf8"))) ===
      JSON.stringify(fixtureState(base, expected, recipeFiles));
  } catch { return false; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [mode, expected] = process.argv.slice(2);
  if (!["--check", "--write"].includes(mode) || !/^[a-f0-9]{64}$/.test(expected ?? "")) process.exit(64);
  const base = path.join(root, "generated-artifacts/catalog-qualification");
  const recipes = [fileURLToPath(import.meta.url), path.join(root, "scripts/offline/prepare-catalog-postgres-fixture.sh")];
  if (mode === "--check") process.exit(checkFixtureState(base, expected, recipes) ? 0 : 10);
  const state = fixtureState(base, expected, recipes);
  const temporary = path.join(base, `runtime-state.${process.pid}.tmp`);
  fs.writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(temporary, path.join(base, "runtime-state.json"));
}
