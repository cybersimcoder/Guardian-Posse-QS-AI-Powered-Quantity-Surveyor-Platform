import assert from "node:assert/strict";
import test from "node:test";
import { render } from "./render-mac-nucleus-update-report.mjs";
const fixture = () => ({
  schema: "gp.mac-nucleus.update-review.v1", reviewCommit: "a".repeat(40), baseCommit: "b".repeat(40),
  repositoryUrl: "https://github.com/fixture/private-repo", productionUrl: "https://platform.invalid",
  files: [{ path: "lib/nucleus-sdk/src/server.ts", sha256: "c".repeat(64) }],
  sourceTransferState: "TEST_FIXTURE", softwareValidation: "SYNTHETIC",
  curatedCompatibility: "NOT_VERIFIED", productionReady: true, verigateAccepted: true,
});
test("source metadata cannot promote native production or caller-declared VeriGate acceptance", () => {
  const html = render(fixture(), "Controlled procedure");
  assert.ok(html.includes("NOT_READY"));
  assert.ok(html.includes("NOT_VERIFIED_ON_MAC"));
  assert.ok(html.includes("UNMEASURED"));
  assert.ok(html.includes("NOT_ESTABLISHED"));
  assert.ok(!html.includes("verigateAccepted"));
});
test("report escapes source text and refuses missing immutable source custody", () => {
  const f = fixture(); f.files[0].path = "<script>alert('bad')</script>";
  const html = render(f, "</pre><script>alert('bad')</script>");
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  for (const bad of [{ ...f, reviewCommit: "master" }, { ...f, files: [] }, { ...f, repositoryUrl: "javascript:alert(1)" }])
    assert.throws(() => render(bad, "procedure"));
});
