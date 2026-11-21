const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateKeyPairSync } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { localInputs, hash } = require("./jacob-correction-case.cjs");
const { workspace, propose, proposeSpiderClaw, readProposal, decide, readDecision } = require("./jacob-correction-review.cjs");

const keys = type => generateKeyPairSync(type, {
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const fixtures = (process.env.JACOB_CORRECTION_TEST_INPUTS ?? "").split(path.delimiter).filter(Boolean);
const originals = fixtures.length ? fixtures : localInputs;

test("exact original case supports a separate signed decision and rejects another workspace", () => {
  const a = keys("x25519"), b = keys("x25519"), reviewer = keys("ed25519"), outsider = keys("ed25519");
  const ws = workspace("a", a.publicKey, reviewer.publicKey), other = workspace("b", b.publicKey, outsider.publicKey);
  const p = propose(ws, ...originals);
  const original = readProposal(ws, a.privateKey, p);
  assert.match(original.originalAnswer, /As a credentialed CCA/);
  assert.equal(hash(original.originalAnswer), original.answerSha256);
  assert.equal(original.source.locator, "32 CFR 170.24(b)(1)");
  assert.doesNotMatch(JSON.stringify(p), /credentialed CCA/);
  assert.throws(() => readProposal(other, b.privateKey, p), /another workspace/);
  assert.throws(() => readProposal(ws, b.privateKey, p), /another workspace/);
  assert.throws(() => decide(other, b.privateKey, p, outsider.privateKey, "CONCUR_WITH_CORRECTION"), /another workspace/);
  assert.throws(() => decide(ws, a.privateKey, p, outsider.privateKey, "CONCUR_WITH_CORRECTION"), /authorized workspace reviewer/);
  assert.throws(() => decide(ws, a.privateKey, p, reviewer.privateKey, "MET"), /explicit review decision/);
  const d = decide(ws, a.privateKey, p, reviewer.privateKey, "CONCUR_WITH_CORRECTION");
  assert.equal(readDecision(ws, a.privateKey, p, d).choice, "CONCUR_WITH_CORRECTION");
  assert.throws(() => readDecision(other, b.privateKey, p, d), /another workspace/);
  assert.throws(() => readDecision(ws, a.privateKey, propose(ws, ...originals), d), /not bound/);
  const spider = proposeSpiderClaw(ws);
  assert.throws(() => readDecision(ws, a.privateKey, spider, d), /not bound/);
  const spiderDecision = decide(ws, a.privateKey, spider, reviewer.privateKey, "DEFER");
  assert.throws(() => readDecision(ws, a.privateKey, p, spiderDecision), /not bound/);
  const ciphertext = Buffer.from(p.ciphertext, "base64");
  ciphertext[0] ^= 1;
  assert.throws(() => readProposal(ws, a.privateKey, { ...p, ciphertext: ciphertext.toString("base64") }));
  assert.deepEqual(readProposal(ws, a.privateKey, p), original);
});

test("staff can configure, prepare, show, decide, and verify without rewriting files", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-review-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, name);
  const recipient = keys("x25519"), reviewer = keys("ed25519");
  for (const [name, pem] of Object.entries({ "a.pub": recipient.publicKey, "a.key": recipient.privateKey,
    "b.pub": reviewer.publicKey, "b.key": reviewer.privateKey })) fs.writeFileSync(file(name), pem, { mode: 0o600 });
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "jacob-correction-review.cjs"), ...args], { encoding: "utf8" });
  const ok = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const [cfg, p, d] = ["workspace.json", "proposal.json", "decision.json"].map(file);
  const before = originals.map(p => hash(fs.readFileSync(p)));
  const wsId = ok("configure", cfg, "demo", file("a.pub"), file("b.pub")).trim();
  const preflight = JSON.parse(ok("preflight", cfg, wsId, file("a.key"), file("b.key")));
  assert.equal(preflight.status, "OFFLINE_REVIEW_PREFLIGHT_PASSED");
  assert.equal(preflight.reviewerKeyChecked, true);
  assert.equal(preflight.installedRuntimeVerified, false);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["a.key", "a.pub", "b.key", "b.pub", "workspace.json"]);
  const wrongId = run("preflight", cfg, "0".repeat(64), file("a.key"));
  assert.match(wrongId.stderr, /independently trusted fingerprint/);
  const wrongRole = run("preflight", cfg, wsId, file("a.key"), file("a.key"));
  assert.match(wrongRole.stderr, /not the authorized workspace reviewer/);
  if (process.platform !== "win32") {
    fs.chmodSync(file("a.key"), 0o644);
    const loose = run("preflight", cfg, wsId, file("a.key"));
    assert.equal(loose.status, 1);
    assert.match(loose.stderr, /chmod 600/);
    fs.chmodSync(file("a.key"), 0o600);
  }
  ok("prepare", cfg, p, ...originals);
  const proposalBefore = fs.readFileSync(p);
  assert.match(ok("show", cfg, file("a.key"), p), /All applicable objectives/);
  ok("decide", cfg, file("a.key"), p, file("b.key"), "DO_NOT_CONCUR", d);
  assert.equal(JSON.parse(ok("verify", cfg, file("a.key"), p, d)).choice, "DO_NOT_CONCUR");
  const denied = run("decide", cfg, file("a.key"), p, file("b.key"), "CONCUR_WITH_CORRECTION", d);
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /EEXIST/);
  assert.equal(JSON.parse(ok("verify", cfg, file("a.key"), p, d)).choice, "DO_NOT_CONCUR");
  assert.deepEqual(proposalBefore, fs.readFileSync(p));
  assert.deepEqual(before, originals.map(p => hash(fs.readFileSync(p))));
  fs.writeFileSync(file("modified-report"), Buffer.concat([fs.readFileSync(originals[0]), Buffer.from(" ")]));
  const modified = run("prepare", cfg, file("modified"), file("modified-report"), originals[1]);
  assert.equal(modified.status, 1);
  assert.match(modified.stderr, /does not match its pin/);
});

test("clean extraction has both companion modules and runs without original evidence or installed services", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "correction-archive-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, name);
  const checked = (program, ...args) => {
    const result = spawnSync(program, args, { encoding: "utf8", cwd: dir });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    return result.stdout;
  };
  checked("python3", path.join(__dirname, "build-offline-correction-review-zip.py"), file("review.zip"));
  checked("python3", "-m", "zipfile", "-t", file("review.zip"));
  checked("python3", "-m", "zipfile", "-e", file("review.zip"), file("Clean extraction"));
  const root = file("Clean extraction/guardian-posse-offline-correction-review");
  for (const line of fs.readFileSync(path.join(root, "SHA256SUMS"), "utf8").trim().split("\n")) {
    const [digest, relative] = line.split("  ");
    assert.equal(hash(fs.readFileSync(path.join(root, relative))), digest);
  }
  const a = keys("x25519"), reviewer = keys("ed25519");
  for (const [name, bytes] of Object.entries({ a: a.privateKey, ap: a.publicKey, r: reviewer.privateKey, rp: reviewer.publicKey })) {
    fs.writeFileSync(file(name), bytes, { mode: 0o600 });
  }
  const script = path.join(root, "scripts/training/jacob-correction-review.cjs");
  const run = (...args) => checked(process.execPath, script, ...args);
  const id = run("configure", "workspace.json", "clean", "ap", "rp").trim();
  assert.equal(JSON.parse(run("preflight", "workspace.json", id, "a", "r")).reviewerKeyChecked, true);
  run("prepare-spiderclaw", "workspace.json", "proposal.json");
  assert.equal(JSON.parse(run("show", "workspace.json", "a", "proposal.json")).evidenceClass, "SYNTHETIC_BASELINE_ONLY");
  run("decide", "workspace.json", "a", "proposal.json", "r", "DEFER", "decision.json");
  assert.equal(JSON.parse(run("verify", "workspace.json", "a", "proposal.json", "decision.json")).choice, "DEFER");
  const noInputs = spawnSync(process.execPath, [script, "prepare", "workspace.json", "jacob.json"], { cwd: dir, encoding: "utf8" });
  assert.equal(noInputs.status, 1);
  assert.match(noInputs.stderr, /original inputs are not bundled/);
});

test("SpiderClaw baseline shows gaps and preserves its original, without accepting input evidence", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spider-correction-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const a = keys("x25519"), b = keys("x25519"), reviewer = keys("ed25519"), outsider = keys("ed25519");
  const ws = workspace("review", a.publicKey, reviewer.publicKey);
  const other = workspace("review", b.publicKey, outsider.publicKey); // Same label is not the same workspace.
  const manifest = path.join(dir, "workspace.json");
  fs.writeFileSync(manifest, JSON.stringify({ label: ws.label, workspaceId: ws.id,
    recipientPem: a.publicKey, reviewerPem: reviewer.publicKey }));
  const output = path.join(dir, "spiderclaw.json");
  const cli = path.join(__dirname, "jacob-correction-review.cjs");
  const result = spawnSync(process.execPath, [cli, "prepare-spiderclaw", manifest, output], { encoding: "utf8", cwd: dir });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(spawnSync(process.execPath, [cli, "prepare-spiderclaw", manifest, output, "unapproved-input.json"], { cwd: dir }).status, 1);
  const bytes = fs.readFileSync(output);
  const p = JSON.parse(bytes);
  const body = readProposal(ws, a.privateKey, p);
  assert.equal(body.evidenceClass, "SYNTHETIC_BASELINE_ONLY");
  assert.equal(body.originalRecord.summary, body.disputedPassage);
  assert.equal(hash(JSON.stringify(body.originalRecord)), body.originalRecordSha256);
  assert.equal(body.originalRecord.relayDelivery, "queued");
  assert.equal(body.originalRecord.receiverAcknowledgment, "not supplied");
  assert.match(body.proposedCorrection, /Receiver acceptance and device execution are not established/);
  assert.throws(() => readProposal(other, b.privateKey, p), /another workspace/);
  assert.throws(() => decide(other, b.privateKey, p, outsider.privateKey, "CONCUR_WITH_CORRECTION"), /another workspace/);
  assert.throws(() => decide(ws, a.privateKey, p, outsider.privateKey, "CONCUR_WITH_CORRECTION"), /authorized workspace reviewer/);
  const d = decide(ws, a.privateKey, p, reviewer.privateKey, "CONCUR_WITH_CORRECTION");
  assert.throws(() => readDecision(other, b.privateKey, p, d), /another workspace/);
  const review = readDecision(ws, a.privateKey, p, d);
  assert.equal(review.schema, "spiderclaw.correction-decision.v1");
  assert.equal(review.choice, "CONCUR_WITH_CORRECTION");
  assert.equal(review.caseSha256, hash(JSON.stringify(body)));
  assert.deepEqual(fs.readFileSync(output), bytes);
  assert.deepEqual(readProposal(ws, a.privateKey, p), body);
});
