import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { buildAdmitted } from "./build.mjs";
import { NativePcm, permitFor, requestJob } from "./pcm.mjs";
import { NativeVeriGateReceiver } from "./receiver.mjs";
import { receiverCall } from "./transport.mjs";
import { hash, seal, sha } from "./common.mjs";
import { checklistHtml } from "./checklist.mjs";
import { main } from "./cli.mjs";

let root, nativeRoot, build, authority, source, receiver, observation, spider;
const review = "I inspected the printed checklist signature and exact job scope";
before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-native-admission-"));
  nativeRoot = path.join(root, "native"); fs.mkdirSync(nativeRoot, { mode: 0o700 });
  [authority, source, receiver, observation, spider] = Array.from({ length: 5 }, () => generateKeyPairSync("ed25519"));
  build = buildAdmitted({ stateRoot: nativeRoot, authorityPublicKey: authority.publicKey,
    policyDigest: hash("fixture-checklist-policy-not-production"), output: path.join(root, "build"),
    opensslInclude: process.env.GP_TEST_OPENSSL_INCLUDE ?? "/usr/include",
    opensslLib: process.env.GP_TEST_OPENSSL_LIB ?? "/usr/lib" });
});
after(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); });
function fixture(t) {
  const base = fs.mkdtempSync(path.join(root, "case-")), store = path.join(base, "pcm");
  fs.mkdirSync(store, { mode: 0o700 });
  const opts = { root: store, nativeRoot, binary: build.binary, binaryDigest: build.binaryDigest,
    policyDigest: build.policyDigest, authorityKey: authority.privateKey, authorityPublicKey: authority.publicKey,
    sourceKey: source.privateKey, sourcePublicKey: source.publicKey, reviewerId: "fixture-operator-NOT-A-REAL-SIGNATURE",
    workspace: "fixture-workspace", node: "fixture-node" };
  const pcm = new NativePcm(opts); t.after(() => pcm.close());
  const now = Math.floor(Date.now() / 1000);
  const obs = seal({ schema: "gp.lsoa.native-observation.v1", node: "fixture-node", workspace: "fixture-workspace",
    observedAt: now, inputBase64: Buffer.from("SYNTHETIC OBSERVATION FIXTURE. ".repeat(80)).toString("base64") }, observation.privateKey);
  const req = seal({ schema: "gp.spiderclaw.bounded-nc2-request.v1", node: "fixture-node", workspace: "fixture-workspace",
    requestedAt: now, observationDigest: hash(obs), operation: "nucleus.nc2.admitted-roundtrip", maxInputBytes: 4096 }, spider.privateKey);
  const { job, input } = requestJob({ observation: obs, boundedRequest: req, observationKey: observation.publicKey,
    requestKey: spider.publicKey, target: { workspace: "fixture-workspace", node: "fixture-node",
      binaryDigest: build.binaryDigest, policyDigest: build.policyDigest } });
  pcm.request(job);
  const scan = path.join(base, "synthetic.pdf");
  fs.writeFileSync(scan, "%PDF-1.7\nSYNTHETIC TEST FIXTURE, NO HUMAN SIGNATURE\n", { mode: 0o600 });
  const approve = () => pcm.registerChecklist(job.id, scan, review);
  const receiverOpts = { root: path.join(base, "receiver"), authorityRoot: store, nativeRoot,
    authorityPublicKey: authority.publicKey, sourcePublicKey: source.publicKey,
    receiverKey: receiver.privateKey, receiverPublicKey: receiver.publicKey, workspace: job.workspace,
    node: job.node, binaryDigest: build.binaryDigest, policyDigest: build.policyDigest };
  fs.mkdirSync(receiverOpts.root, { mode: 0o700 });
  return { base, opts, pcm, job, input, scan, approve, receiverOpts, obs, req };
}
function nativeRun(input, permit, args = ["--admitted-roundtrip"]) {
  return spawnSync(build.binary, args, { input, encoding: "utf8", timeout: 5000,
    stdio: ["pipe", "pipe", "pipe", permit ?? "ignore"] });
}
test("admitted native binary denies diagnostic, absent permit, short and forged permits before codec", t => {
  const f = fixture(t);
  for (const args of [["--roundtrip"], ["--once"], ["--service"], ["--admitted-roundtrip"]]) {
    const r = nativeRun(f.input, undefined, args); assert.notEqual(r.status, 0); assert.equal(r.stdout, "");
  }
  // Real FD 3 packet tests use a pipe-backed file descriptor, not a JS authority seam.
  for (const data of [Buffer.alloc(10), Buffer.alloc(200)]) {
    const p = path.join(f.base, `permit-${data.length}`); fs.writeFileSync(p, data);
    const fd = fs.openSync(p, "r");
    try { assert.notEqual(nativeRun(f.input, fd).status, 0); } finally { fs.closeSync(fd); }
  }
  assert.equal(fs.existsSync(path.join(nativeRoot, `${f.job.id}.spent`)), false);
});
test("signed agent bindings and exact input scope are required", t => {
  const f = fixture(t), altered = structuredClone(f.req); altered.body.observationDigest = hash("other");
  assert.throws(() => requestJob({ observation: f.obs, boundedRequest: altered,
    observationKey: observation.publicKey, requestKey: spider.publicKey, target: f.job }), /signature/);
  assert.throws(() => f.pcm.registerChecklist(f.job.id, f.scan, "yes"), /human_signature_review/);
});
test("unapproved dispatch never creates native spend; reviewed fixture runs real admitted FreeRTOS worker", async t => {
  const f = fixture(t);
  await assert.rejects(f.pcm.execute(f.job.id, f.input), /authority_denied/);
  f.approve();
  const result = await f.pcm.execute(f.job.id, f.input);
  assert.equal(result.body.result.nativeAdmissionVerified, true);
  assert.equal(result.body.result.roundtripValid, true);
  assert.equal(result.body.productionReady, false);
  assert.equal(fs.readFileSync(path.join(nativeRoot, `${f.job.id}.spent`), "utf8"),
    sha(Buffer.from(result.body.permitBase64, "base64")));
  await assert.rejects(f.pcm.execute(f.job.id, f.input), /authority_denied/);
});
test("native replay, modified input, expiry, revocation and wrong authority are denied independently", t => {
  const f = fixture(t), approval = f.approve();
  const invoke = (job, key = authority.privateKey, input = f.input) => {
    const permit = permitFor(job, hash(approval), key), p = path.join(f.base, "packet");
    fs.writeFileSync(p, permit); const fd = fs.openSync(p, "r");
    try { return nativeRun(input, fd); } finally { fs.closeSync(fd); }
  };
  assert.notEqual(invoke(f.job, source.privateKey).status, 0);
  assert.notEqual(invoke(f.job, authority.privateKey, Buffer.from("changed")).status, 0);
  const now = Math.floor(Date.now() / 1000);
  assert.notEqual(invoke({ ...f.job, issuedAt: now - 20, expiresAt: now - 1 }).status, 0);
  assert.equal(invoke(f.job).status, 0);
  assert.notEqual(invoke(f.job).status, 0);
  const other = fixture(t), approved = other.approve(); other.pcm.revoke(other.job.id);
  const packet = permitFor(other.job, hash(approved), authority.privateKey), p = path.join(other.base, "packet");
  fs.writeFileSync(p, packet); const fd = fs.openSync(p, "r");
  try { assert.notEqual(nativeRun(other.input, fd).status, 0); } finally { fs.closeSync(fd); }
});
test("separate receiver retains verdict before lost reply, exact retry closes without another native spend", async t => {
  const f = fixture(t); f.approve();
  const evidence = await f.pcm.execute(f.job.id, f.input);
  const keyfile = path.join(f.base, "receiver-key.pem");
  fs.writeFileSync(keyfile, receiver.privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const config = path.join(f.base, "receiver.json");
  fs.writeFileSync(config, JSON.stringify({ root: f.receiverOpts.root, authorityRoot: f.opts.root, nativeRoot,
    authorityPublicPem: authority.publicKey.export({ type: "spki", format: "pem" }),
    sourcePublicPem: source.publicKey.export({ type: "spki", format: "pem" }),
    receiverPublicPem: receiver.publicKey.export({ type: "spki", format: "pem" }),
    receiverPrivateKeyFile: keyfile, workspace: f.job.workspace, node: f.job.node,
    binaryDigest: build.binaryDigest, policyDigest: build.policyDigest }), { mode: 0o600 });
  const call = (op, envelope, signal) => receiverCall(config, op, envelope, signal);
  const ack = await call("accept", evidence); // Receiver committed; simulate losing this reply.
  const before = fs.readFileSync(path.join(nativeRoot, `${f.job.id}.spent`));
  const pending = await f.pcm.deliver(f.job.id, async () => { throw Error("lost reply"); }, async () => null, receiver.publicKey);
  assert.equal(pending.status, "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
  assert.deepEqual(await call("accept", evidence), ack);
  const result = await f.pcm.deliver(f.job.id, (e, s) => call("accept", e, s),
    (e, s) => call("readback", e, s), receiver.publicKey);
  assert.equal(result.status, "NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE");
  assert.deepEqual(fs.readFileSync(path.join(nativeRoot, `${f.job.id}.spent`)), before);
  assert.equal(f.pcm.db.prepare("SELECT count(*) AS n FROM events WHERE job=? AND state='SPENT'").get(f.job.id).n, 1);
});
test("offline receiver re-decodes retained bytes and rejects forged acknowledgements or canonical gaps", async t => {
  const f = fixture(t); f.approve(); const evidence = await f.pcm.execute(f.job.id, f.input);
  const r = new NativeVeriGateReceiver(f.receiverOpts); t.after(() => r.close());
  const ack = r.accept(evidence); assert.deepEqual(r.readback(evidence).ack, ack);
  const pending = await f.pcm.deliver(f.job.id, async () => ({ ok: true }), async () => null, receiver.publicKey);
  assert.equal(pending.status, "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
  const altered = structuredClone(evidence.body); altered.result.encodedHex = "00";
  assert.throws(() => r.accept(seal(altered, source.privateKey)), /artifact_invalid/);
  f.pcm.db.prepare("UPDATE jobs SET result='{}' WHERE id=?").run(f.job.id);
  assert.throws(() => r.readback(evidence), /canonical_retained_result/);
});
test("revoked paper authority, missing scan and wrong input cannot dispatch", async t => {
  const f = fixture(t); f.approve(); f.pcm.revoke(f.job.id);
  await assert.rejects(f.pcm.execute(f.job.id, f.input), /authority_denied/);
  const g = fixture(t), approval = g.approve();
  fs.unlinkSync(path.join(g.opts.root, "signed-checklists", approval.body.documentDigest));
  await assert.rejects(g.pcm.execute(g.job.id, g.input));
  const h = fixture(t); h.approve();
  await assert.rejects(h.pcm.execute(h.job.id, Buffer.from("different")), /binding_invalid/);
});
test("interruption retains UNKNOWN and denies execution retry after reopening", async t => {
  const f = fixture(t); f.approve();
  const controller = new AbortController();
  // Abort after durable PCM spend and before payload release to the real child.
  const original = f.pcm.db.prepare("SELECT count(*) AS n FROM events").get().n;
  const pending = f.pcm.execute(f.job.id, f.input, { signal: controller.signal }); controller.abort();
  await assert.rejects(pending, /outcome_unknown/);
  assert.equal(f.pcm.row(f.job.id).state, "UNKNOWN");
  assert.ok(f.pcm.db.prepare("SELECT count(*) AS n FROM events").get().n > original);
  const reopened = new NativePcm(f.opts); t.after(() => reopened.close());
  await assert.rejects(reopened.execute(f.job.id, f.input), /authority_denied/);
});
test("reconciliation cannot classify live or reused supervisor PID as interrupted", t => {
  const f = fixture(t); f.approve();
  f.pcm.db.prepare("UPDATE jobs SET state='SPENT',supervisor=? WHERE id=?").run(process.pid, f.job.id);
  assert.throws(() => f.pcm.reconcile(f.job.id), /live_or_reused/);
  assert.equal(f.pcm.row(f.job.id).state, "SPENT");
});
test("printed checklist binds exact scope and has an empty human signature line", t => {
  const f = fixture(t), html = checklistHtml(f.job);
  for (const value of [hash(f.job), f.job.inputDigest, f.job.observationDigest, f.job.requestDigest,
    f.job.binaryDigest, f.job.policyDigest, f.job.id]) assert.ok(html.includes(value));
  assert.ok(html.includes("Signature required"));
  assert.ok(html.includes("Signature:</div>"));
  assert.ok(html.includes("No arbitrary commands"));
  assert.equal(f.pcm.row(f.job.id).state, "REQUESTED");
});
test("concurrent execution consumes one approval only; mismatched workspace never registers", async t => {
  const f = fixture(t); f.approve();
  assert.throws(() => f.pcm.request({ ...f.job, workspace: "other" }), /runtime_scope/);
  const attempts = await Promise.allSettled([f.pcm.execute(f.job.id, f.input), f.pcm.execute(f.job.id, f.input)]);
  assert.equal(attempts.filter(x => x.status === "fulfilled").length, 1);
  assert.equal(f.pcm.db.prepare("SELECT count(*) AS n FROM events WHERE job=? AND state='SPENT'").get(f.job.id).n, 1);
});
test("an absent, changed or unreviewed paper record cannot become machine authority", async t => {
  const f = fixture(t);
  assert.throws(() => f.pcm.registerChecklist(f.job.id, path.join(f.base, "absent.pdf"), review));
  const approval = f.approve();
  const file = path.join(f.opts.root, "signed-checklists", approval.body.documentDigest);
  fs.writeFileSync(file, "%PDF-CHANGED", { mode: 0o600 });
  await assert.rejects(f.pcm.execute(f.job.id, f.input), /binding_invalid/);
  assert.equal(f.pcm.row(f.job.id).state, "APPROVED");
});
test("signed ack without retained readback and tampered retained ack never close the source", async t => {
  const f = fixture(t); f.approve(); const evidence = await f.pcm.execute(f.job.id, f.input);
  const r = new NativeVeriGateReceiver(f.receiverOpts); t.after(() => r.close());
  const ack = r.accept(evidence);
  assert.equal((await f.pcm.deliver(f.job.id, async () => ack, async () => null, receiver.publicKey)).status,
    "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
  const close = () => f.pcm.deliver(f.job.id, async e => r.accept(e), async e => r.readback(e), receiver.publicKey);
  assert.equal((await close()).status, "NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE");
  r.db.prepare("UPDATE deliveries SET ack='{}' WHERE id=?").run(f.job.id);
  assert.equal((await close()).status, "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
});
test("uncertain spend is retained through restart without any automatic redispatch", async t => {
  const f = fixture(t); f.approve();
  f.pcm.db.prepare("UPDATE jobs SET state='SPENT',supervisor=NULL,pid=NULL WHERE id=?").run(f.job.id);
  f.pcm.reconcile(f.job.id);
  assert.equal(f.pcm.row(f.job.id).state, "UNKNOWN");
  await assert.rejects(f.pcm.execute(f.job.id, f.input), /authority_denied/);
  assert.equal(fs.existsSync(path.join(nativeRoot, `${f.job.id}.spent`)), false);
});
test("builder refuses an occupied output and native state with unsafe permissions", t => {
  assert.throws(() => buildAdmitted({ stateRoot: nativeRoot, authorityPublicKey: authority.publicKey,
    policyDigest: build.policyDigest, output: path.join(root, "build"),
    opensslInclude: "/usr/include", opensslLib: "/usr/lib" }));
  const bad = path.join(root, "public-state"); fs.mkdirSync(bad, { mode: 0o755 });
  assert.throws(() => buildAdmitted({ stateRoot: bad, authorityPublicKey: authority.publicKey,
    policyDigest: build.policyDigest, output: path.join(root, "not-created"),
    opensslInclude: "/usr/include", opensslLib: "/usr/lib" }), /private_directory/);
});
test("CLI rejects a noninteractive signature approval instead of accepting a yes flag", async t => {
  const f = fixture(t);
  const priv = (name, key) => {
    const file = path.join(f.base, name);
    fs.writeFileSync(file, key.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    return file;
  };
  const pem = key => key.export({ type: "spki", format: "pem" });
  const file = path.join(f.base, "source-config.json");
  fs.writeFileSync(file, JSON.stringify({ root: f.opts.root, nativeRoot, binary: build.binary,
    binaryDigest: build.binaryDigest, policyDigest: build.policyDigest, authorityPublicPem: pem(authority.publicKey),
    authorityPrivateKeyFile: priv("authority.pem", authority.privateKey), sourcePublicPem: pem(source.publicKey),
    sourcePrivateKeyFile: priv("source.pem", source.privateKey), reviewerId: f.opts.reviewerId,
    observationPublicPem: pem(observation.publicKey), requestPublicPem: pem(spider.publicKey),
    receiverPublicPem: pem(receiver.publicKey), receiverConfigFile: path.join(f.base, "not-used"),
    opensslInclude: "/usr/include", opensslLib: "/usr/lib", workspace: f.job.workspace, node: f.job.node }),
    { mode: 0o600 });
  await assert.rejects(main(["approve", "--config", file, "--job", f.job.id, "--scan", f.scan]),
    /interactive_local_signature_review_required/);
  await assert.rejects(main(["approve", "--config", file, "--job", f.job.id, "--scan", f.scan, "--yes", "true"]),
    /invalid_arguments/);
  assert.equal(f.pcm.row(f.job.id).state, "REQUESTED");
});
test("CLI delivery waits for separate receiver; offline verification needs no private keys or DB changes", async t => {
  const f = fixture(t); f.approve(); await f.pcm.execute(f.job.id, f.input);
  const pem = key => key.export({ type: "spki", format: "pem" });
  const keyfile = path.join(f.base, "receiver-private.pem");
  fs.writeFileSync(keyfile, receiver.privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const rc = path.join(f.base, "receiver-config.json");
  fs.writeFileSync(rc, JSON.stringify({ root: f.receiverOpts.root, authorityRoot: f.opts.root, nativeRoot,
    authorityPublicPem: pem(authority.publicKey), sourcePublicPem: pem(source.publicKey),
    receiverPublicPem: pem(receiver.publicKey), receiverPrivateKeyFile: keyfile, workspace: f.job.workspace,
    node: f.job.node, binaryDigest: build.binaryDigest, policyDigest: build.policyDigest }), { mode: 0o600 });
  const config = path.join(f.base, "source-config.json");
  fs.writeFileSync(config, JSON.stringify({ root: f.opts.root, nativeRoot, binary: build.binary,
    binaryDigest: build.binaryDigest, policyDigest: build.policyDigest, authorityPublicPem: pem(authority.publicKey),
    authorityPrivateKeyFile: path.join(f.base, "ABSENT-AUTHORITY-PRIVATE-KEY"),
    sourcePublicPem: pem(source.publicKey), sourcePrivateKeyFile: path.join(f.base, "ABSENT-SOURCE-PRIVATE-KEY"),
    reviewerId: f.opts.reviewerId, observationPublicPem: pem(observation.publicKey), requestPublicPem: pem(spider.publicKey),
    receiverPublicPem: pem(receiver.publicKey), receiverConfigFile: rc, opensslInclude: "/usr/include",
    opensslLib: "/usr/lib", workspace: f.job.workspace, node: f.job.node }), { mode: 0o600 });
  const args = command => [command, "--config", config, "--job", f.job.id];
  assert.equal((await main(args("deliver"))).status, "NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE");
  fs.unlinkSync(keyfile);
  const files = [f.pcm.file, path.join(f.receiverOpts.root, "receiver.sqlite")];
  const before = files.map(p => sha(fs.readFileSync(p)));
  assert.equal((await main(args("verify"))).status, "NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE");
  assert.deepEqual(files.map(p => sha(fs.readFileSync(p))), before);
});
