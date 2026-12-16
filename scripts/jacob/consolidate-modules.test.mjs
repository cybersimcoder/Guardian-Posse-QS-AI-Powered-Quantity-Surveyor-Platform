import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { consolidateModule } from "./consolidate-modules.mjs";
const roots = [];
afterEach(async () => { for (const r of roots.splice(0)) await fs.rm(r, { recursive: true, force: true }); });
async function fixture() {
  const r = await fs.mkdtemp(path.join(os.tmpdir(), "jacob-source-test-")); roots.push(r);
  const p = path.join(r, "artifacts", "guardian-crm"); await fs.mkdir(path.join(p, "src"), { recursive: true });
  await fs.writeFile(path.join(p, "package.json"), '{"name":"@workspace/guardian-crm","dependencies":{"react":"^19.0.0","wouter":"catalog:"}}');
  await fs.writeFile(path.join(p, "src", "App.tsx"), "export default function App(){return null;}\n");
  await fs.writeFile(path.join(p, "src", "main.tsx"), 'import "./index.css";\n');
  await fs.writeFile(path.join(p, "src", "index.css"), "body {color: teal;}\n");
  await fs.mkdir(path.join(p, "public"));
  return r;
}
test("dry run never creates a library or moves the source", async () => {
  const r = await fixture(), result = await consolidateModule(r, "guardian-crm");
  assert.equal(result.state, "planned"); assert.equal(result.files, 3);
  assert.equal((await fs.lstat(path.join(r, "artifacts/guardian-crm/src"))).isDirectory(), true);
  await assert.rejects(fs.stat(path.join(r, "lib/jacob-guardian-crm")));
});
test("moves exact source bytes and preserves old paths without duplicate source", async () => {
  const r = await fixture(), before = await consolidateModule(r, "guardian-crm");
  const result = await consolidateModule(r, "guardian-crm", true);
  assert.equal(result.checksum, before.checksum);
  assert.equal((await fs.lstat(path.join(r, "artifacts/guardian-crm/src"))).isSymbolicLink(), true);
  assert.equal(await fs.readFile(path.join(r, "artifacts/guardian-crm/src/App.tsx"), "utf8"), "export default function App(){return null;}\n");
  assert.equal((await consolidateModule(r, "guardian-crm", true)).checksum, before.checksum);
  const manifest = JSON.parse(await fs.readFile(path.join(r, "lib/jacob-guardian-crm/package.json")));
  assert.equal(manifest.dependencies.react, undefined);
  assert.equal(manifest.peerDependencies.react, "^19.0.0");
  assert.match(await fs.readFile(path.join(r, "lib/jacob-guardian-crm/entry.tsx"), "utf8"), /\.\/src\/index\.css/);
});
test("never overwrites an existing canonical destination", async () => {
  const r = await fixture(); await fs.mkdir(path.join(r, "lib/jacob-guardian-crm"), { recursive: true });
  await assert.rejects(consolidateModule(r, "guardian-crm", true), /Refusing to overwrite/);
});
test("rebases shared styles from the original source directory", async () => {
  const r = await fixture();
  await fs.mkdir(path.join(r, "lib/brand-tokens/src"), { recursive: true });
  await fs.writeFile(path.join(r, "lib/brand-tokens/src/theme.css"), ".example{color:teal}");
  await fs.appendFile(path.join(r, "artifacts/guardian-crm/src/main.tsx"), 'import "../../../lib/brand-tokens/src/theme.css";\n');
  await consolidateModule(r, "guardian-crm", true);
  const library = path.join(r, "lib/jacob-guardian-crm");
  const entry = await fs.readFile(path.join(library, "entry.tsx"), "utf8");
  const relative = entry.match(/import "([^"]+theme\.css)"/)?.[1];
  assert.ok(relative);
  assert.equal(await fs.readFile(path.resolve(library, relative), "utf8"), ".example{color:teal}");
});
test("retains language initialization and original runtime providers", async () => {
  const r = await fixture();
  await fs.appendFile(path.join(r, "artifacts/guardian-crm/src/main.tsx"), `
import "./lib/i18n";
import { ErrorBoundary } from "@/components/error-boundary";
import { AppearanceProvider } from "@/components/layout/appearance";
render(<AppearanceProvider><ErrorBoundary><App /></ErrorBoundary></AppearanceProvider>);
`);
  await consolidateModule(r, "guardian-crm", true);
  const entry = await fs.readFile(path.join(r, "lib/jacob-guardian-crm/entry.tsx"), "utf8");
  assert.match(entry, /import "\.\/src\/lib\/i18n"/);
  assert.match(entry, /<I18nextProvider i18n=\{i18n\}><AppearanceProvider><ErrorBoundary><App \/><\/ErrorBoundary><\/AppearanceProvider><\/I18nextProvider>/);
});
