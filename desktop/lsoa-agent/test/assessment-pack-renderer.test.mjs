import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import { build } from "esbuild";
const require = createRequire(new URL("../../../artifacts/guardian-qs/package.json", import.meta.url));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const source = fileURLToPath(new URL("../../../lib/jacob-lsoa-desktop-agent/src", import.meta.url));

test("web console renders mandatory lessons, pending qualification and worksheet download", async () => {
  const bundled = await build({
    entryPoints: [path.join(source, "components/AssessmentTrainingPack.tsx")],
    alias: { "@": source }, bundle: true, platform: "node", format: "cjs", jsx: "automatic",
    external: ["react", "react/jsx-runtime"], write: false,
  });
  const module = { exports: {} };
  vm.runInNewContext(bundled.outputFiles[0].text, { module, require });
  const html = renderToStaticMarkup(React.createElement(module.exports.default));
  for (const text of ["Required: CMMC Level 1", "Preparation only", "59", "Read the eight required lessons", "Download blank Level 1 gap worksheet", "assessment POA"])
    assert.ok(html.includes(text), text);
  const consoleSource = fs.readFileSync(path.join(source, "pages/console.tsx"), "utf8");
  assert.match(consoleSource, /<AssessmentTrainingPack\s*\/>/);
});
test("native training status and renderer disclose the same required preparation pack", () => {
  const training = fs.readFileSync(new URL("../src-main/training.ts", import.meta.url), "utf8");
  const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
  const js = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");
  assert.match(training, /requiredAssessmentPack: assessmentCurriculumStatus\(\)/);
  assert.match(html, /id="training-assessment-pack"/);
  assert.match(js, /status.requiredAssessmentPack/);
  assert.match(js, /Preparation only\. Still required/);
});
