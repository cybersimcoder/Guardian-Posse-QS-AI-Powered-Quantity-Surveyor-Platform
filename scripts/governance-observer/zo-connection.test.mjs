import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { emptyWorksheet, validateWorksheet, planWorksheet, ENDPOINT } from "./zo-connection-contract.mjs";
import { preflight, main, readWorksheet } from "./zo-cloud-preflight.mjs";

function transport(status, body, calls, behavior = "normal") {
  return (url, options, callback) => {
    calls.push({ url, options });
    const req = new EventEmitter();
    req.destroy = () => {};
    req.end = () => queueMicrotask(() => {
      if (behavior === "silent") return;
      if (behavior === "error") { req.emit("error", Error("SENSITIVE REMOTE ERROR")); return; }
      const res = new EventEmitter(); res.statusCode = status;
      res.destroy = () => res.emit("aborted");
      callback(res);
      if (behavior === "abort") { res.emit("aborted"); return; }
      res.emit("data", Buffer.from(body)); res.emit("end");
    });
    return req;
  };
}

test("a blank CMMC worksheet does not require Pi references or assert approval", () => {
  const result = planWorksheet(emptyWorksheet());
  assert.deepEqual(result.missingReferences, ["packetSha256"]);
  assert.equal(result.authenticatedReadEnabled, false);
  assert.equal(result.productionReady, false);
});
test("Pi reference collection reports gaps without issuing access", () => {
  const w = emptyWorksheet(); w.workflow = "PI_CLOUD_METADATA";
  const p = planWorksheet(w);
  assert.ok(p.missingReferences.includes("sourceNodeId"));
  assert.ok(!p.missingReferences.includes("reviewRequestId"));
  assert.equal(p.credentialIssued, false);
});
test("a filled reference sheet remains an unapproved plan", () => {
  const w = emptyWorksheet(); w.fields.packetSha256 = "a".repeat(64);
  assert.deepEqual(planWorksheet(w).missingReferences, []);
  assert.equal(planWorksheet(w).status, "PLAN_ONLY_NOT_AUTHORIZED");
});
for (const [name, change] of [
  ["unknown raw-data field", w => { w.fields.rawEvidence = "anything"; }],
  ["approval upgrade", w => { w.approvalState = "APPROVED"; }],
  ["alternate cloud endpoint", w => { w.cloudBase = "https://other.example"; }],
  ["injected token", w => { w.fields.sourceNodeId = "gpo_do-not-copy"; }],
  ["same reviewer and owner", w => { w.fields.ownerSubject = w.fields.reviewerSubject = "clerk:fixture"; }],
  ["invalid fingerprint", w => { w.fields.spkiSha256 = "Pi 1"; }],
]) {
  test(`worksheet refuses ${name}`, () => {
    const w = emptyWorksheet(); change(w); assert.throws(() => validateWorksheet(w));
  });
}
test("probe makes exactly one fixed TLS request with no credentials or cookies", async () => {
  const calls = [];
  const r = await preflight(transport(401, '{"error":"observer_delegation_required"}', calls));
  assert.equal(r.status, "AUTH_GATE_OBSERVED"); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, ENDPOINT); assert.equal(calls[0].options.rejectUnauthorized, true);
  assert.deepEqual(Object.keys(calls[0].options.headers).sort(), ["Accept", "Accept-Encoding"]);
  assert.equal(r.authenticatedReadEnabled, false); assert.equal(r.airGapConnected, false);
});
for (const [name, status, body, behavior, expected] of [
  ["redirect", 302, '{"location":"https://elsewhere.example"}', "normal", "UNEXPECTED_RESPONSE"],
  ["unexpected successful data", 200, '{"raw":"SENSITIVE"}', "normal", "UNEXPECTED_RESPONSE"],
  ["unrelated rejection", 401, '{"error":"something_else"}', "normal", "UNEXPECTED_RESPONSE"],
  ["malformed body", 401, "not json", "normal", "UNEXPECTED_RESPONSE"],
  ["oversized body", 401, "x".repeat(4097), "normal", "TRANSPORT_OR_LIMIT_FAILURE"],
  ["network failure", 0, "", "error", "TRANSPORT_OR_LIMIT_FAILURE"],
  ["aborted response", 401, "", "abort", "TRANSPORT_OR_LIMIT_FAILURE"],
  ["deadline", 0, "", "silent", "TRANSPORT_OR_LIMIT_FAILURE"],
]) {
  test(`probe handles ${name} without following or logging the response`, async () => {
    const calls = [];
    const r = await preflight(transport(status, body, calls, behavior), 20);
    assert.equal(r.status, expected); assert.equal(calls.length, 1);
    assert.equal(JSON.stringify(r).includes("SENSITIVE"), false);
    assert.equal(r.productionReady, false);
  });
}
test("unsupported authenticated mode cannot trigger a request", async () => {
  let called = false;
  await assert.rejects(main(["--read"], async () => { called = true; }));
  assert.equal(called, false);
});
test("plan is offline; symlinks and oversized inputs are refused", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zo-plan-"));
  try {
    const file = path.join(dir, "worksheet.json");
    fs.writeFileSync(file, JSON.stringify(emptyWorksheet()));
    const result = await main(["--plan", file], () => { throw Error("Network forbidden"); });
    assert.equal(result.status, "PLAN_ONLY_NOT_AUTHORIZED");
    fs.symlinkSync(file, path.join(dir, "link"));
    assert.throws(() => readWorksheet(path.join(dir, "link")));
    fs.writeFileSync(file, " ".repeat(16385));
    assert.throws(() => readWorksheet(file));
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});
test("packaged worksheet saves, reopens and checks locally with exact archive pins", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zo-kit-")), out = path.join(dir, "out");
  try {
    const args = ["scripts/governance-observer/package-zo-connection-kit.py", "--output-dir", out];
    execFileSync("python3", args);
    assert.throws(() => execFileSync("python3", args, {stdio:"pipe"}));
    // Use the existing workspace test dependency; do not add a browser package.
    const require = createRequire(new URL("../../artifacts/guardianposse-grid/package.json", import.meta.url));
    const { JSDOM } = require("jsdom");
    const html = fs.readFileSync(path.join(out, "gp-zo-connection-worksheet.html"), "utf8");
    assert.ok(!html.includes("__ZIP_")); assert.ok(!html.includes("__CONTRACT_SOURCE__"));
    assert.ok(!/<(?:script|link|img)[^>]*(?:src|href)=["']https?:/i.test(html));
    const dom = new JSDOM(html, {runScripts:"outside-only"});
    const w = dom.window, d = w.document;
    let downloaded;
    w.Blob = class { constructor(parts) { downloaded = parts.join(""); } };
    w.URL.createObjectURL = () => "blob:local";
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = () => {};
    w.eval(d.querySelector("script").textContent.replace(/^export /gm, ""));
    d.getElementById("packetSha256").value = "b".repeat(64);
    d.getElementById("save").click();
    const saved = JSON.parse(downloaded);
    assert.equal(saved.fields.packetSha256, "b".repeat(64));
    assert.equal(saved.connectionState, "NOT_CONNECTED");
    d.getElementById("packetSha256").value = "";
    const load = d.getElementById("load");
    Object.defineProperty(load, "files", {value:[{size:downloaded.length,text:async()=>downloaded}]});
    await load.onchange({target:load});
    assert.equal(d.getElementById("packetSha256").value, "b".repeat(64));
    d.getElementById("plan").click();
    assert.deepEqual(JSON.parse(d.getElementById("result").textContent).missingReferences, []);
    assert.equal(JSON.parse(d.getElementById("result").textContent).productionReady, false);
    dom.window.close();
    execFileSync("python3", ["-c", `
import base64, hashlib, json, pathlib, re, sys, zipfile
p=pathlib.Path(sys.argv[1])
h=(p/"gp-zo-connection-worksheet.html").read_text()
b=(p/"gp-zo-cloud-preparation-kit.zip").read_bytes()
assert base64.b64decode(re.search(r"data:application/zip;base64,([^\\\"]+)",h).group(1)) == b
assert hashlib.sha256(b).hexdigest() in h
with zipfile.ZipFile(p/"gp-zo-cloud-preparation-kit.zip") as z:
 assert set(z.namelist()) == {"README.txt","SHA256SUMS","zo-cloud-preflight.mjs","zo-connection-contract.mjs","zo-connection-worksheet.json"}
 for line in z.read("SHA256SUMS").decode().splitlines():
  expected,name=line.split("  ",1)
  assert hashlib.sha256(z.read(name)).hexdigest()==expected
 assert not json.loads(z.read("zo-connection-worksheet.json"))["productionReady"]
assert p.stat().st_mode & 0o077 == 0
`, out]);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});
