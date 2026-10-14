import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const workflow = fs.readFileSync(
  fileURLToPath(new URL("../../../.github/workflows/release-installer.yml", import.meta.url)),
  "utf8",
);

test("API CI provisions real PDF/OCR tools before the unchanged extraction tests", () => {
  const regressions = fs.readFileSync(
    fileURLToPath(new URL("../../../.github/workflows/qs-platform-regressions.yml", import.meta.url)), "utf8",
  );
  const api = regressions.slice(regressions.indexOf("  api-regressions:"), regressions.indexOf("  ui-regressions:"));
  const prerequisite = api.indexOf("Real PDF extraction and OCR prerequisites");
  assert.ok(prerequisite >= 0);
  assert.ok(prerequisite < api.indexOf("API software suite"));
  assert.match(api, /sudo apt-get install --yes --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-eng/);
  assert.match(api, /for tool in pdftotext pdfinfo pdftoppm tesseract/);
  assert.match(api, /tesseract --list-langs \| grep -Fx eng/);
  assert.doesNotMatch(api, /--exclude[^\n]*resumeTextExtraction/);
});

test("installer signing conditions use supported env context and preserve Azure precedence", () => {
  assert.doesNotMatch(workflow, /^\s*if:.*\bsecrets\./m);
  const ats = workflow.match(/^\s*ATS_CONFIGURED: (.+)$/m)?.[1];
  const pfx = workflow.match(/^\s*PFX_CONFIGURED: (.+)$/m)?.[1];
  assert.ok(ats);
  assert.ok(pfx);
  assert.equal((ats.match(/secrets\.AZURE_TRUSTED_SIGNING_/g) || []).length, 6);
  assert.equal((pfx.match(/secrets\.WINDOWS_CERT_/g) || []).length, 2);
  assert.match(workflow, /if: \$\{\{ env\.ATS_CONFIGURED == 'true' \}\}/);
  assert.match(workflow, /if: \$\{\{ env\.ATS_CONFIGURED != 'true' && env\.PFX_CONFIGURED == 'true' \}\}/);
  for (let mask = 0; mask < 256; mask++) {
    const atsReady = Array.from({ length: 6 }, (_, bit) => !!(mask & (1 << bit))).every(Boolean);
    const pfxReady = !!(mask & 64) && !!(mask & 128);
    const azureSelected = String(atsReady) === "true";
    const pfxSelected = String(atsReady) !== "true" && String(pfxReady) === "true";
    assert.equal(azureSelected, atsReady);
    assert.equal(pfxSelected, !atsReady && pfxReady);
    assert.equal(azureSelected && pfxSelected, false);
  }
});
