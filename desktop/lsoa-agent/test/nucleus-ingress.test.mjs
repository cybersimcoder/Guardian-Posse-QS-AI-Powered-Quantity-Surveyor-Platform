import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const { NucleusIngress, localIngressUrl, MAX_INGRESS_BYTES } = createRequire(import.meta.url)("../dist/nucleus-ingress.js");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const credential = "a".repeat(43);

async function fixture(t, override) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "lsoa-ingress-"));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const calls = [];
  let now = Date.now();
  const request = async (url, init = {}) => {
    calls.push({ url, init });
    assert.equal(init.redirect, "error");
    const body = init.body ? JSON.parse(init.body) : null;
    let result;
    if (url.endsWith("/lsoa/session")) result = { ok: true, session: { session_id: body.sessionId }, relayCredential: credential };
    else if (url.endsWith("/policy")) result = { ok: true, policy: { runtime: { ready: true }, codec: { fingerprint: hash("codec") } } };
    else {
      assert.equal(init.headers.Authorization, `Bearer ${credential}`);
      const compressed = "bounded-NC2-representation";
      result = { ok: true, format: "nucleus-embedded-nc2", compressed, roundTripVerified: true,
        originalBytes: body.nativeIngress.inputBytes, packedBytes: 12, runId: crypto.randomUUID(),
        nativeIngress: { ...body.nativeIngress, sessionAuthority: "opaque-session-token" },
        audit: { actionId: body.nativeIngress.sourceId, sourceHash: hash(body.data),
          chainHash: hash("hub-chain"), compressedHash: hash(compressed) } };
    }
    return new Response(JSON.stringify(override ? await override(url, result, body, init) : result), { status: 200 });
  };
  return { home, calls, request, ingress: new NucleusIngress(home, request, () => now), advance: value => { now += value; } };
}

test("payload endpoint and GUI reject cloud, LAN, credentials, redirects and arbitrary API paths", () => {
  for (const url of ["https://localhost/api", "http://192.168.1.5/api", "https://cloud.example/api",
    "http://localhost.evil/api", "http://user:secret@localhost/api", "http://localhost/api?next=cloud", "http://localhost/else"]) {
    assert.throws(() => localIngressUrl(url, true));
  }
  assert.equal(localIngressUrl("http://[::1]:8080/", true), "http://[::1]:8080/api");
  assert.equal(localIngressUrl("http://127.0.0.1:5173/customer/", false), "http://127.0.0.1:5173/customer/");
});

test("approved text goes only to local Hub; exact binding and hash-only observations survive restart", async t => {
  const f = await fixture(t);
  await f.ingress.connect();
  const text = "operator-private-source ".repeat(12);
  const source = await f.ingress.pointText(text);
  assert.equal(f.calls.length, 1, "pointing data sends no request");
  const completed = await f.ingress.run(source.sourceId);
  assert.equal(completed.phase, "completed");
  assert.equal(completed.hubReceipt.receiverAccepted, false);
  assert.equal(completed.hubReceipt.productionReady, false);
  const request = JSON.parse(f.calls.at(-1).init.body);
  assert.equal(request.data, text);
  assert.equal(request.nativeIngress.sourceHash, hash(text));
  const stored = await fs.readFile(path.join(f.home, "observations.jsonl"), "utf8");
  assert.ok(!stored.includes(text));
  assert.ok(!stored.includes(credential));
  const restarted = new NucleusIngress(f.home, f.request);
  const status = await restarted.status();
  assert.equal(status.journal.verified, true);
  assert.equal(status.journal.records.length, 2);
  assert.equal(status.connected, false, "persisted token is not a live connection");
  assert.equal(status.staged, null);
  assert.ok(!JSON.stringify(status).includes(credential));
  await assert.rejects(() => f.ingress.run(source.sourceId), /fresh source/);
});

test("file pointing freezes exact UTF-8 bytes and does not retain its private path", async t => {
  const f = await fixture(t), file = path.join(f.home, "private-customer-name.txt");
  await fs.writeFile(file, "original data ".repeat(20));
  const source = await f.ingress.pointFile(file);
  await fs.writeFile(file, "changed after approval");
  await f.ingress.connect();
  await f.ingress.run(source.sourceId);
  assert.equal(JSON.parse(f.calls.at(-1).init.body).data, "original data ".repeat(20));
  assert.ok(!(await fs.readFile(path.join(f.home, "observations.jsonl"), "utf8")).includes("private-customer-name"));
});

test("binary, symlink, empty, oversized and malformed text cannot stage", async t => {
  const f = await fixture(t);
  for (const value of ["", "\ud800", "x".repeat(MAX_INGRESS_BYTES + 1), {}, null]) {
    await assert.rejects(() => f.ingress.pointText(value));
  }
  const binary = path.join(f.home, "binary");
  await fs.writeFile(binary, Buffer.from([0xff, 0xfe]));
  await assert.rejects(() => f.ingress.pointFile(binary), /Binary|UTF-8/);
  const link = path.join(f.home, "link");
  await fs.symlink(binary, link);
  await assert.rejects(() => f.ingress.pointFile(link), /Symlink/);
  await assert.rejects(() => f.ingress.pointFile(f.home), /regular/);
});

test("expired or unregistered source never dispatches and configuration changes invalidate staging", async t => {
  const f = await fixture(t);
  let source = await f.ingress.pointText("bounded-source ".repeat(10));
  await assert.rejects(() => f.ingress.run(source.sourceId), /Register/);
  f.advance(300_001);
  await assert.rejects(() => f.ingress.run(source.sourceId), /fresh/);
  source = await f.ingress.pointText("fresh data");
  await f.ingress.configure({ localHubUrl: "http://localhost:9090/api", guiUrl: "http://localhost:5050/" });
  assert.equal((await f.ingress.status()).staged, null);
  assert.equal(f.calls.length, 0);
  await assert.rejects(() => f.ingress.viewUrl("http://evil.example"), /Unknown/);
  assert.equal(await f.ingress.viewUrl("gp_rtos"), "http://localhost:5050/gp-rtos-ai");
});

test("policy denial is failed before dispatch; mismatched result is unknown after dispatch, never replayed", async t => {
  for (const phase of ["policy", "result"]) {
    const f = await fixture(t, (url, result) => {
      if (phase === "policy" && url.endsWith("/policy")) result.policy.runtime.ready = false;
      if (phase === "result" && url.endsWith("/encode")) result.audit.sourceHash = hash("different bytes");
      return result;
    });
    await f.ingress.connect();
    const source = await f.ingress.pointText("source data ".repeat(20));
    await assert.rejects(() => f.ingress.run(source.sourceId));
    const status = await f.ingress.status();
    assert.equal(status.journal.records.at(-1).phase, phase === "policy" ? "failed_before_dispatch" : "unknown_after_dispatch");
    assert.equal(f.calls.filter(call => call.url.endsWith("/encode")).length, phase === "policy" ? 0 : 1);
    await assert.rejects(() => f.ingress.run(source.sourceId), /fresh/);
  }
});

test("journal tampering blocks new effects instead of replacing history", async t => {
  const f = await fixture(t);
  await f.ingress.connect();
  const source = await f.ingress.pointText("source ".repeat(20));
  await f.ingress.run(source.sourceId);
  const file = path.join(f.home, "observations.jsonl");
  const original = await fs.readFile(file, "utf8");
  await fs.writeFile(file, original.replace(source.sourceHash, hash("tampered")));
  const newSource = await f.ingress.pointText("another ".repeat(20));
  const before = f.calls.length;
  await assert.rejects(() => f.ingress.run(newSource.sourceId), /corrupt/);
  assert.equal(f.calls.length, before);
});
