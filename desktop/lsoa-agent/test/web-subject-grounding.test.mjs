import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import { build } from "esbuild";

const result = await build({
  entryPoints: [fileURLToPath(new URL("../../../artifacts/lsoa-desktop-agent/src/lib/subject-grounding.ts", import.meta.url))],
  bundle: true, platform: "browser", format: "cjs", write: false,
});
function browserModule() {
  const module = { exports: {} };
  vm.runInNewContext(result.outputFiles[0].text, { module, crypto: webcrypto, TextEncoder });
  return module.exports;
}
test("browser verifies the same curated pack and rejects altered excerpt bytes", async () => {
  const mod = browserModule();
  await mod.verifySubjectPack();
  mod.subjectPack.sources[0].contentExcerpt += " corrupted";
  await assert.rejects(mod.verifySubjectPack(), /integrity check failed/);
});
test("browser rejects pack metadata substitution", async () => {
  const mod = browserModule();
  mod.subjectPack.packVersion += "-changed";
  await assert.rejects(mod.verifySubjectPack(), /pack integrity check failed/);
});
test("browser and native source selection agree", () => {
  const mod = browserModule();
  const sources = mod.retrieveSubjectSources("DOE EVMS performance measurement baseline", mod.subjectPack);
  assert.equal(sources[0].sourceId, "doe-std-7101-evms");
  const messages = mod.buildSubjectMessages("DOE EVMS", mod.subjectPack, sources);
  assert.equal(messages[0].role, "system");
  assert.match(messages[1].content, /doe-std-7101-evms/);
});
test("web console connects grounding and source disclosure to the actual chat request", () => {
  const consoleCode = fs.readFileSync(new URL("../../../artifacts/lsoa-desktop-agent/src/pages/console.tsx", import.meta.url), "utf8");
  assert.match(consoleCode, /await verifySubjectPack\(\)/);
  assert.match(consoleCode, /messages: buildSubjectMessages\(text, subjectPack, sources\)/);
  assert.match(consoleCode, /redirect: 'error'/);
  assert.match(consoleCode, /msg\.sources\.map/);
  assert.match(consoleCode, /source\.contentExcerpt/);
  assert.match(consoleCode, /source\.sourceHash/);
  assert.match(consoleCode, /const base = '\/api\/lsoa'/);
  assert.doesNotMatch(consoleCode, /messages: \[\{ role: 'user', content: text \}\]/);
});
