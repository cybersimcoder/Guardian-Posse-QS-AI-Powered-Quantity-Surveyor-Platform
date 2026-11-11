import assert from "node:assert/strict";
import test from "node:test";
import {
  parseArguments, runNc2Check,
} from "../../artifacts/guardian-qs/public/downloads/gp-mac-nucleus-roundtrip.mjs";

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json" },
});
const native = { platform: "darwin", arch: "arm64", randomId: () => "fixture" };

function fixture(options = {}) {
  let data;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const request = JSON.parse(init.body);
    if (url.endsWith("/compress-transfer")) {
      data = request.data;
      if (options.encodeResponse) return options.encodeResponse();
      return json({
        ok: true, algorithm: "nc2-lz77-v2",
        originalBytes: Buffer.byteLength(data),
        compressedBytes: 3, compressed: "TkMy", secret: "MUST_NOT_APPEAR",
        ...options.encodeOverrides,
      });
    }
    if (options.decodeResponse) return options.decodeResponse();
    assert.equal("data" in request, false);
    return json({
      ok: true, data: options.wrongOutput ? data + "changed" : data,
      secret: "MUST_NOT_APPEAR",
    });
  };
  return { fetchImpl, calls };
}

test("Mac test uses two fixed local POSTs with labelled synthetic data and no secrets", async () => {
  const f = fixture();
  const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
  assert.equal(report.result, "pass");
  assert.equal(report.exactByteRestoration, true);
  assert.equal(report.input.sha256, report.output.sha256);
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(({ url, init }) =>
    url.startsWith("http://127.0.0.1:8080/api/nucleus/") &&
    init.method === "POST" && init.redirect === "manual" && !init.headers.authorization));
  assert.ok(JSON.parse(f.calls[0].init.body).label.startsWith("gp-hub-qualification-"));
  assert.ok(!JSON.stringify(report).includes("MUST_NOT_APPEAR"));
  assert.equal(report.evidenceAuthority, "unsigned-local-test-observation");
});

test("cloud or non-native Node never contacts local APIs", async () => {
  for (const hardware of [{ platform: "linux", arch: "x64" }, { platform: "darwin", arch: "x64" }]) {
    const report = await runNc2Check({
      ...hardware, fetchImpl: () => { throw new Error("No requests allowed"); },
    });
    assert.equal(report.result, "blocked");
  }
});

test("a mismatch fails instead of promoting healthy HTTP to restoration", async () => {
  const f = fixture({ wrongOutput: true });
  const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
  assert.equal(report.result, "fail");
  assert.equal(report.exactByteRestoration, false);
});

test("authentication rejection does not trigger a retry, credential read or decoder call", async () => {
  const f = fixture({ encodeResponse: () => json({ error: "Denied" }, 401) });
  const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
  assert.equal(report.result, "blocked");
  assert.equal(f.calls.length, 1);
});

test("evaluation profiles and inconsistent byte counts never pass", async () => {
  for (const override of [
    { algorithm: "nucleus-full-lossless-v2" },
    { algorithm: undefined },
    { originalBytes: 1 },
    { compressedBytes: 100 },
    { compressed: "!not-base64" },
    { compressed: "TkMy=" },
  ]) {
    const f = fixture({ encodeOverrides: override });
    const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
    assert.notEqual(report.result, "pass");
    assert.equal(f.calls.length, 1);
  }
});

test("a decode protocol failure is reported without activation fallback", async () => {
  const f = fixture({ decodeResponse: () => json({ error: "payload and sessionKeyHex required" }, 400) });
  const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
  assert.equal(report.result, "blocked");
  assert.equal(report.decode.httpStatus, 400);
  assert.equal(f.calls.length, 2);
});

test("HTML, redirects, invalid JSON and oversize responses never count as API success", async () => {
  const responses = [
    () => new Response("<html>SPA</html>", { headers: { "content-type": "text/html" } }),
    () => new Response(null, { status: 302, headers: { location: "https://example.com" } }),
    () => new Response("{", { headers: { "content-type": "application/json" } }),
    () => json({ data: "x".repeat(70000) }),
  ];
  for (const encodeResponse of responses) {
    const f = fixture({ encodeResponse });
    const report = await runNc2Check({ ...native, fetchImpl: f.fetchImpl });
    assert.equal(report.result, "blocked");
    assert.equal(f.calls.length, 1);
  }
});

test("network failure is bounded and does not expose exception text", async () => {
  const report = await runNc2Check({
    ...native, fetchImpl: () => { throw new Error("PRIVATE MATERIAL"); },
  });
  assert.equal(report.result, "blocked");
  assert.ok(!JSON.stringify(report).includes("PRIVATE MATERIAL"));
});

test("execution needs explicit controlled-test flag and cannot accept arbitrary destinations", () => {
  assert.deepEqual(parseArguments(["--help"]), { help: true });
  assert.deepEqual(parseArguments(["--run-controlled-test"]), { port: 8080 });
  assert.deepEqual(parseArguments(["--run-controlled-test", "--port", "18080"]), { port: 18080 });
  for (const args of [
    [], ["--run-controlled-test", "--url", "https://example.com"],
    ["--run-controlled-test", "--port", "8080/path"],
    ["--run-controlled-test", "--port", "0"], ["--run-controlled-test", "--port", "65536"],
    ["--run-controlled-test", "--port", "8080", "--reset"],
  ]) assert.throws(() => parseArguments(args));
});
