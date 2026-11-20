#!/usr/bin/env node
// Local review only. No network, database, model, or original-evidence writes.
const fs = require("node:fs");
const {
  createPrivateKey, createPublicKey, generateKeyPairSync, diffieHellman, hkdfSync,
  randomBytes, createCipheriv, createDecipheriv, sign, verify,
} = require("node:crypto");
const { prepare, hash, localInputs } = require("./jacob-correction-case.cjs");
const { prepareSpiderClawBaseline } = require("./spiderclaw-correction-baseline.cjs");
const casesBySchema = new Map([
  ["jacob.correction-case.v1", {
    digest: "e741b7416e49a82020f70c86994fe994524073584be7a3abf249e1054d42f1f0",
    decisionSchema: "jacob.correction-decision.v1",
  }],
  ["spiderclaw.correction-case.v1", {
    digest: "24259773e4e856f4835e5fe15451f3eecce780643919de53a9ba757f2219828d",
    decisionSchema: "spiderclaw.correction-decision.v1",
  }],
]);
const SCHEMA = "jacob.workspace-correction.v1";
const encode = value => Buffer.from(JSON.stringify(value));
const der = publicKey => publicKey.export({ type: "spki", format: "der" });
const readJson = file => JSON.parse(fs.readFileSync(file));
const choices = ["CONCUR_WITH_CORRECTION", "DO_NOT_CONCUR", "DEFER"];

function workspace(label, recipientPem, reviewerPem) {
  if (![recipientPem, reviewerPem].every(pem => typeof pem === "string" && pem.trim().startsWith("-----BEGIN PUBLIC KEY-----"))) {
    throw Error("Workspace configuration must contain public keys only");
  }
  const recipient = createPublicKey(recipientPem), reviewer = createPublicKey(reviewerPem);
  if (typeof label !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(label) ||
      recipient.asymmetricKeyType !== "x25519" || reviewer.asymmetricKeyType !== "ed25519") {
    throw Error("Expected workspace label, X25519 recipient, and Ed25519 reviewer");
  }
  const id = hash(encode([SCHEMA, label, der(recipient).toString("hex"), der(reviewer).toString("hex")]));
  return { label, id, recipient, reviewer };
}

function derive(privateKey, publicKey, nonce) {
  return hkdfSync("sha256", diffieHellman({ privateKey, publicKey }), nonce, SCHEMA, 32);
}

function matchingPrivateKey(pem, publicKey, role) {
  let key;
  try { key = createPrivateKey(pem); }
  catch { throw Error(`${role} key must be a readable, unencrypted PKCS#8 PEM private key`); }
  if (key.asymmetricKeyType !== publicKey.asymmetricKeyType || !der(createPublicKey(key)).equals(der(publicKey))) {
    throw Error(role === "Workspace" ? "Review belongs to another workspace or the workspace key does not match" :
      "Key is not the authorized workspace reviewer");
  }
  return key;
}

function privateKeyFile(file, role) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || (process.platform !== "win32" && (stat.mode & 0o077) !== 0)) {
      throw Error(`${role} key must be a private regular file (chmod 600 on macOS/Linux)`);
    }
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function seal(ws, kind, body) {
  const ephemeral = generateKeyPairSync("x25519");
  const nonce = randomBytes(12);
  const header = { schema: SCHEMA, workspaceId: ws.id, kind };
  const cipher = createCipheriv("aes-256-gcm", derive(ephemeral.privateKey, ws.recipient, nonce), nonce);
  cipher.setAAD(encode(header));
  const ciphertext = Buffer.concat([cipher.update(encode(body)), cipher.final()]);
  return { ...header, ephemeral: der(ephemeral.publicKey).toString("base64"), nonce: nonce.toString("base64"),
    ciphertext: ciphertext.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

function open(ws, recipientPem, kind, envelope) {
  const key = matchingPrivateKey(recipientPem, ws.recipient, "Workspace");
  if (envelope?.workspaceId !== ws.id || envelope.schema !== SCHEMA || envelope.kind !== kind) {
    throw Error("Review belongs to another workspace or has the wrong record type");
  }
  const nonce = Buffer.from(envelope.nonce, "base64");
  const ephemeral = createPublicKey({ key: Buffer.from(envelope.ephemeral, "base64"), format: "der", type: "spki" });
  const decipher = createDecipheriv("aes-256-gcm", derive(key, ephemeral, nonce), nonce, { authTagLength: 16 });
  decipher.setAAD(encode({ schema: SCHEMA, workspaceId: ws.id, kind }));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]));
}

function pinnedCase(body) {
  const entry = casesBySchema.get(body?.schema);
  if (!entry || hash(encode(body)) !== entry.digest) throw Error("Proposal does not match a pinned correction case");
  return entry;
}

function readProposal(ws, key, envelope) {
  const body = open(ws, key, "proposal", envelope);
  pinnedCase(body);
  return body;
}

function sealProposal(ws, body) {
  pinnedCase(body);
  return seal(ws, "proposal", body);
}

const propose = (ws, report, cases) => sealProposal(ws, prepare(report, cases));
const proposeSpiderClaw = ws => sealProposal(ws, prepareSpiderClawBaseline());

function decide(ws, recipientKey, proposalEnvelope, reviewerPem, choice) {
  const entry = pinnedCase(readProposal(ws, recipientKey, proposalEnvelope));
  const key = matchingPrivateKey(reviewerPem, ws.reviewer, "Reviewer");
  if (!choices.includes(choice)) throw Error("Use an explicit review decision");
  const decision = { schema: entry.decisionSchema, workspaceId: ws.id,
    caseSha256: entry.digest, proposalSha256: hash(encode(proposalEnvelope)), choice, recordedAt: new Date().toISOString() };
  return seal(ws, "decision", { decision, signature: sign(null, encode(decision), key).toString("base64") });
}

function readDecision(ws, key, proposalEnvelope, envelope) {
  const entry = pinnedCase(readProposal(ws, key, proposalEnvelope));
  const { decision, signature } = open(ws, key, "decision", envelope);
  if (!verify(null, encode(decision), ws.reviewer, Buffer.from(signature, "base64")) ||
      decision.schema !== entry.decisionSchema || decision.workspaceId !== ws.id ||
      decision.caseSha256 !== entry.digest || decision.proposalSha256 !== hash(encode(proposalEnvelope)) ||
      !choices.includes(decision.choice)) throw Error("Decision is not bound to this workspace and proposal");
  return decision;
}

function writeNew(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode: 0o600 });
}

function main([command, config, ...args]) {
  if (Number(process.versions.node.split(".")[0]) < 22) throw Error("Node.js 22 or later is required for offline review");
  if (command === "configure" && config && args.length === 3) {
    const [label, recipientFile, reviewerFile] = args;
    const recipientPem = fs.readFileSync(recipientFile, "utf8"), reviewerPem = fs.readFileSync(reviewerFile, "utf8");
    const ws = workspace(label, recipientPem, reviewerPem);
    writeNew(config, { label, recipientPem, reviewerPem, workspaceId: ws.id });
    console.log(ws.id);
    return;
  }
  const sizes = { prepare: [1, 3], "prepare-spiderclaw": [1], preflight: [2, 3], show: [2], decide: [5], verify: [3] };
  if (!Object.hasOwn(sizes, command) || !config || !sizes[command].includes(args.length)) {
    throw Error("Usage: configure <workspace.json> <label> <recipient-public-pem> <reviewer-public-pem> | preflight <workspace.json> <trusted-workspace-id> <workspace-key> [<reviewer-key>] | prepare <workspace.json> <proposal> [<report> <cases>] | prepare-spiderclaw <workspace.json> <proposal> | show <workspace.json> <workspace-key> <proposal> | decide <workspace.json> <workspace-key> <proposal> <reviewer-key> <choice> <decision> | verify <workspace.json> <workspace-key> <proposal> <decision>");
  }
  const { label, recipientPem, reviewerPem, workspaceId } = readJson(config);
  const ws = workspace(label, recipientPem, reviewerPem);
  if (workspaceId !== ws.id) throw Error("Workspace manifest does not match its pinned identity");
  if (command === "preflight") {
    if (ws.id !== args[0]) throw Error("Workspace does not match the independently trusted fingerprint");
    const key = privateKeyFile(args[1], "Workspace");
    readProposal(ws, key, proposeSpiderClaw(ws)); // Exercise the crypto provider in memory; write no files.
    if (args[2]) matchingPrivateKey(privateKeyFile(args[2], "Reviewer"), ws.reviewer, "Reviewer");
    console.log(JSON.stringify({ status: "OFFLINE_REVIEW_PREFLIGHT_PASSED", workspaceId: ws.id,
      reviewerKeyChecked: Boolean(args[2]), installedRuntimeVerified: false }));
    return;
  }
  if (command === "prepare") {
    if (args.length === 1 && !localInputs.every(file => fs.existsSync(file))) {
      throw Error("Jacob's original inputs are not bundled. Pass the pinned report and cases as the last two arguments.");
    }
    return writeNew(args[0], propose(ws, ...(args.length === 3 ? args.slice(1) : localInputs)));
  }
  if (command === "prepare-spiderclaw") return writeNew(args[0], proposeSpiderClaw(ws));
  const key = privateKeyFile(args[0], "Workspace"), proposal = readJson(args[1]);
  if (command === "decide") return writeNew(args[4], decide(ws, key, proposal, privateKeyFile(args[2], "Reviewer"), args[3]));
  console.log(JSON.stringify(command === "show" ? readProposal(ws, key, proposal) : readDecision(ws, key, proposal, readJson(args[2])), null, 2));
}

module.exports = { workspace, propose, proposeSpiderClaw, readProposal, decide, readDecision, writeNew };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
