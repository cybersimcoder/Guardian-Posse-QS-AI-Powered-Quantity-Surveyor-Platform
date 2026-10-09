import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (f) => fs.readFileSync(new URL(`../src-renderer/${f}`, import.meta.url), "utf8");
const html = read("index.html");
const js = read("app.js");
const section = js.slice(js.indexOf("// ---- Native skill governance"), js.indexOf("// ---- Offline recruiting"));

test("panel ids referenced by script exist in html", () => {
  const ids = [...section.matchAll(/\$\("(governance-[a-z-]+)"\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 8);
  for (const id of new Set(ids)) assert.ok(html.includes(`id="${id}"`), id);
});

test("all preload governance APIs are called, with no mock success fallback", () => {
  for (const name of ["getSkillGovernance", "setGovernancePaused", "setSkillEnabled", "verifySkillLedger", "verifySkillReplay", "deleteSkillReplay", "exportSkillTrainingDraft"]) {
    assert.ok(section.includes(`"${name}"`), name);
  }
  assert.match(section, /Nothing is simulated/);
  assert.doesNotMatch(section, /approved\s*:\s*true|confirmed\s*:\s*true/);
});

test("raw data uses textContent, not innerHTML", () => {
  assert.doesNotMatch(section, /innerHTML/);
  assert.match(section, /textContent/);
});

test("draft export is limited to retained completed local.chat and disclaimers present", () => {
  assert.match(section, /skillId === "local\.chat" && e\.phase === "completed" && e\.retained === true/);
  assert.match(html, /not an approved corpus/);
  assert.match(html, /no training is executed/);
  assert.match(html, /does not guarantee the same AI output or live host state/);
});

test("existing actions remain wired", () => {
  for (const s of ["chat-form", "training-start", "nucleus-run", "overwatch-scan"]) assert.ok(js.includes(s));
});
