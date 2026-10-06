import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURE, singleHostCheck, restoreNc2, checkOnMac } from "./check-mac-nucleus-single-host.mjs";
import { nc2Encode } from "../../artifacts/api-server/src/lib/embeddedCodec.ts";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function actualEncoded(data = FIXTURE) {
  return { ...nc2Encode(data), algorithm: "nc2-lz77-v2" };
}

test("actual NC2 encoding restores exact bytes; one fixed local POST, no decoder/service calls", async () => {
  let count = 0;
  const report = await singleHostCheck(async (url, options) => {
    count++;
    assert.equal(url, "http://127.0.0.1:18080/api/nucleus/compress-transfer");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(Object.keys(options.headers).sort(), ["Accept", "Content-Type"]);
    assert.equal(JSON.parse(options.body).data, FIXTURE);
    return json(actualEncoded());
  });
  assert.equal(count, 1);
  assert.equal(report.status, "LOCAL_SYNTHETIC_TEXT_ROUNDTRIP_PASS");
  assert.equal(report.byteExact, true);
  assert.equal(report.originalBytes, Buffer.byteLength(FIXTURE));
  assert.equal(report.inputSha256, report.restoredSha256);
  assert.equal(report.readiness, "NOT_READY");
  assert.equal(report.networkSavings, "NOT_MEASURED");
  assert.match(report.decoder, /7341 NOT_TESTED/);
  for (const forbidden of ["compressed", "sealTag", "receiptId", "data", "sessionKeyHex"])
    assert.equal(Object.hasOwn(report, forbidden), false);
});

test("denial and absent endpoints stop after one request without consuming raw errors", async () => {
  for (const status of [401, 403, 404, 500]) {
    let count = 0;
    const report = await singleHostCheck(async () => { count++; return json({ error: "synthetic-sensitive-error" }, status); });
    assert.equal(count, 1);
    assert.equal(report.status, "BLOCKED_OR_FAILED");
    assert.equal(report.httpStatus, status);
    assert.ok(!JSON.stringify(report).includes("synthetic-sensitive-error"));
  }
});

test("rejects unknown codec, incorrect sizes, and a valid but different restored input", async () => {
  const cases = [
    { ...actualEncoded(), algorithm: "nucleus-full" },
    { ...actualEncoded(), originalBytes: 1 },
    { ...actualEncoded(), compressedBytes: 1 },
    { ...actualEncoded("different fixture"), originalBytes: Buffer.byteLength(FIXTURE) },
    { ...actualEncoded(), compressedBytes: null },
  ];
  for (const body of cases) {
    const report = await singleHostCheck(async () => json(body));
    assert.equal(report.status, "BLOCKED_OR_FAILED");
    assert.equal(report.byteExact, undefined);
    assert.equal(report.inputSha256, undefined);
  }
});

test("rejects HTML, invalid JSON, oversized JSON, and oversized streamed responses", async () => {
  const responses = [
    new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
    new Response("{", { headers: { "content-type": "application/json" } }),
    json({ unwanted: "x".repeat(17000) }),
    new Response(new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(9000));
      controller.enqueue(new Uint8Array(9000)); controller.close();
    } }), { headers: { "content-type": "application/json" } }),
  ];
  for (const response of responses) {
    const report = await singleHostCheck(async () => response);
    assert.equal(report.status, "BLOCKED_OR_FAILED");
  }
});

test("communication errors and exception contents are never posted or retried", async () => {
  let count = 0;
  const report = await singleHostCheck(async () => { count++; throw Error("synthetic-private-error"); });
  assert.equal(count, 1);
  assert.equal(report.reason, "communication-or-response-failure");
  assert.ok(!JSON.stringify(report).includes("synthetic-private-error"));
});

test("strict decoder rejects malformed, noncanonical, overflowing and invalid UTF-8 inputs", () => {
  for (const payload of ["", "?", "Zg=", "Zh==", Buffer.from([0xfe]).toString("base64"),
    Buffer.from([0xfe, 0, 1, 3]).toString("base64"), Buffer.from([0xff]).toString("base64"),
    "eA==".repeat(5000)]) assert.throws(() => restoreNc2(payload, 128));
  assert.throws(() => restoreNc2(Buffer.from("long").toString("base64"), 1));
  assert.throws(() => restoreNc2("eA==", 0));
  assert.throws(() => restoreNc2("eA==", 20000));
  assert.throws(() => restoreNc2("eA==", 1.5));
});

test("strict decoder accepts overlapping valid references and literal text passthrough", () => {
  assert.equal(restoreNc2(Buffer.from([65, 0xfe, 0, 1, 3]).toString("base64"), 4).toString(), "AAAA");
  assert.equal(restoreNc2(Buffer.from("lab text").toString("base64"), 8).toString(), "lab text");
});

test("native entry refuses cloud execution before any fixture call", async () => {
  if (process.platform !== "darwin") await assert.rejects(
    checkOnMac(["--approved-local-fixture"]), /normal-user-ARM64-Mac-required/);
});
