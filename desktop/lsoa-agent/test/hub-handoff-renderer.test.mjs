import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");
const start = source.indexOf("async function applyHubSetupRequest()");
const end = source.indexOf("\nfunction showCandidate", start);
assert.ok(start > 0 && end > start);

test("native reader connection feedback stays next to its own controls", () => {
  const html = readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
  const reader = readFileSync(new URL("../src-renderer/spiderclaw-connect.js", import.meta.url), "utf8");
  assert.equal((html.match(/id="spiderclaw-connect-status"/g) ?? []).length, 1);
  assert.equal((html.match(/id="spiderclaw-open-status"/g) ?? []).length, 1);
  assert.match(reader, /\$\("spiderclaw-connect-status"\)/);
  assert.doesNotMatch(reader, /\$\("spiderclaw-open-status"\)/);
});

test("native handoff prefills a reviewable draft without saving, connecting or issuing credentials", async () => {
  const fields = Object.fromEntries(["hub-url", "hub-message"].map(id => [id, {
    value: "", textContent: "", className: "", focus() {}, scrollIntoView() {},
  }]));
  let taken = 0;
  const context = vm.createContext({
    $: id => fields[id],
    lsoaAgent: {
      takeHubSetup: async () => taken++ === 0 ? "https://hub.example/api" : null,
      saveHubConfig: () => { throw Error("Must not save"); },
      connectHub: () => { throw Error("Must not connect"); },
      pairSpiderClawReader: () => { throw Error("Must not pair"); },
    },
  });
  vm.runInContext(`let hubSetupDraft = false;\n${source.slice(start, end)}\nthis.apply = applyHubSetupRequest; this.draft = () => hubSetupDraft;`, context);
  await context.apply();
  assert.equal(context.draft(), true);
  assert.equal(fields["hub-url"].value, "https://hub.example/api");
  assert.match(fields["hub-message"].textContent, /not connected/);
  assert.match(fields["hub-message"].textContent, /No settings or credentials have changed/);
  await context.apply();
  assert.equal(fields["hub-url"].value, "https://hub.example/api");
  assert.match(source, /if \(!hubSetupDraft && document.activeElement !== \$\("hub-url"\)\)/);
});
