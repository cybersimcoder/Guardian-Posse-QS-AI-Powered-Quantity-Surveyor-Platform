import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { Module, createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { assertNativeDocument } from "../dist/native-ipc.js";
import { HubAuthority, credentialForHub, credentialsByHub, retainHubCredential } from "../dist/hub-authority.js";
import { atomicPrivateWrite, readReceiptStore } from "../dist/receipt-store.js";
import { recoverCompletedChatReceipts } from "../dist/receipt-recovery.js";
import { relayQueuedReceipts } from "../dist/receipt-sync.js";

const require = createRequire(import.meta.url);
const desktop = fileURLToPath(new URL("../dist/main.js", import.meta.url));
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const page = "file:///Applications/Jacob/renderer/index.html";
const dashboardPage = "file:///Applications/Jacob/renderer/spiderclaw-dashboard.html";
const frame = { processId: 10, routingId: 1, url: page };
const sender = { mainFrame: frame };

test("all native channel classes require the exact packaged main document", () => {
  const dashFrame = { processId: 10, routingId: 2, url: dashboardPage };
  const dashboard = { mainFrame: dashFrame };
  for (const channel of ["agent:evidence", "agent:skills:status", "agent:model:select-local",
    "agent:hub:connect", "training:start", "agent:connector:send"]) {
    assert.doesNotThrow(() => assertNativeDocument(channel, { sender, senderFrame: { ...frame, url: page + "#tools" } }, sender, page));
    for (const badFrame of [
      { ...frame, url: page + "?other=1" }, { ...frame, url: "file:///tmp/untrusted.html" },
      { ...frame, routingId: 999 }, { ...frame, processId: 99 },
    ]) assert.throws(() => assertNativeDocument(channel, { sender, senderFrame: badFrame }, sender, page), /packaged document/);
    assert.throws(() => assertNativeDocument(channel, { sender: dashboard, senderFrame: dashFrame },
      sender, page, dashboard, dashboardPage), /packaged document/);
  }
  assert.doesNotThrow(() => assertNativeDocument("agent:overwatch:spiderclaw-latest",
    { sender: dashboard, senderFrame: dashFrame }, sender, page, dashboard, dashboardPage));
});

test("Hub revocation aborts existing leases without reviving them on reconnect", () => {
  const authority = new HubAuthority(), first = authority.capture();
  authority.revoke();
  assert.equal(first.signal.aborted, true);
  assert.throws(first.assertCurrent, /authority changed/);
  const second = authority.capture();
  assert.equal(second.signal.aborted, false);
  assert.doesNotThrow(second.assertCurrent);
  assert.throws(first.assertCurrent);
});

test("credentials migrate only with their exact destination and survive A/B/A switching", () => {
  const a = "https://a.example/api", b = "https://b.example/api";
  const tokenA = "a".repeat(43), tokenB = "b".repeat(43);
  const legacy = { hubUrl: a, relayCredential: tokenA };
  assert.equal(credentialForHub(legacy, a), tokenA);
  assert.equal(credentialForHub(legacy, b), undefined);
  const disconnected = { ...legacy, hubCredentials: credentialsByHub(legacy), hubUrl: "" };
  const switched = retainHubCredential(disconnected, b, tokenB);
  assert.equal(credentialForHub(switched, a), tokenA);
  assert.equal(credentialForHub(switched, b), tokenB);
  assert.throws(() => retainHubCredential(switched, b, "c".repeat(43)), /explicit operator recovery/);
  assert.equal(credentialForHub({ hubUrl: "", relayCredential: tokenA }, a), undefined);
});

test("receipt batch stops after opt-out, preserving the unconfirmed tail", async () => {
  const authority = new HubAuthority(), lease = authority.capture(), calls = [];
  const records = [1, 2, 3].map(n => ({ actionId: String(n), sessionId: "fixture", relayStatus: "queued",
    relayEnvelope: { actionId: String(n), sessionId: "fixture", chainHash: hash(String(n)) } }));
  await relayQueuedReceipts(records, async envelope => {
    calls.push(envelope.actionId);
    authority.revoke();
    return { ...envelope, accepted: true };
  }, async () => {}, lease);
  assert.deepEqual(calls, ["1"]);
  assert.deepEqual(records.map(r => r.relayStatus), ["delivered", "queued", "queued"]);
});

test("receipt batch stops on rejected credentials or unknown delivery", async () => {
  const records = [1, 2].map(n => ({ actionId: String(n), sessionId: "fixture", relayStatus: "queued",
    relayEnvelope: { actionId: String(n), sessionId: "fixture", chainHash: hash(String(n)) } }));
  let calls = 0;
  await relayQueuedReceipts(records, async () => { calls++; throw new Error("401"); }, async () => {});
  assert.equal(calls, 1);
  assert.ok(records.every(r => r.relayStatus === "queued"));
});

async function temporary(run) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jacob-hardening-"));
  try { await run(root); } finally { await fs.rm(root, { recursive: true, force: true }); }
}

test("atomic receipt replacement keeps original bytes if replacement cannot begin", () => temporary(async root => {
  const file = path.join(root, "receipts.jsonl");
  await atomicPrivateWrite(file, '{"actionId":"one"}\n');
  if (process.platform !== "win32") assert.equal((await fs.stat(file)).mode & 0o077, 0);
  await atomicPrivateWrite(file, '{"actionId":"one"}\n{"actionId":"two"}\n');
  assert.equal((await readReceiptStore(file)).records.length, 2);
  const link = path.join(root, "link.jsonl");
  await fs.symlink(file, link);
  await assert.rejects(atomicPrivateWrite(link, "replacement"), /regular file/);
  assert.equal((await readReceiptStore(file)).records.length, 2);
}));

test("damaged receipt tail stays byte-for-byte intact and is explicitly reported", () => temporary(async root => {
  const file = path.join(root, "receipts.jsonl"), original = '{"actionId":"one"}\n{"actionId":';
  await fs.writeFile(file, original);
  const view = await readReceiptStore(file);
  assert.deepEqual(view.records, [{ actionId: "one" }]);
  assert.match(view.issue, /line 2.*preserved/);
  assert.equal(await fs.readFile(file, "utf8"), original);
}));

test("historical missing metadata is reported, never fabricated or inferred", async () => {
  let appends = 0;
  const result = await recoverCompletedChatReceipts([{ actionId: "historical", chainHash: "hash", timestamp: "time" }],
    new Set(), async () => { appends++; });
  assert.deepEqual(result.missing, ["historical"]);
  assert.equal(appends, 0);
});

// Execute the real compiled main module with an in-memory Electron adapter.
// This is source-level integration coverage, NOT native Electron/keychain QA.
async function loadDesktop(home) {
  const handlers = new Map();
  const adapter = {
    app: { getPath: () => home, requestSingleInstanceLock: () => false, quit() {} },
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog: { showMessageBox: async () => ({ response: 1 }), showErrorBox: () => {} },
    safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "fixture-only",
      encryptString: value => Buffer.from(value), decryptString: value => value.toString() },
  };
  for (const name of ["main", "skill-native", "training"]) delete require.cache[require.resolve(`../dist/${name}.js`)];
  const native = new Module(desktop);
  native.filename = desktop;
  native.paths = Module._nodeModulePaths(path.dirname(desktop));
  const original = Module._load;
  Module._load = function(id, parent, isMain) {
    return id === "electron" ? adapter : original.call(this, id, parent, isMain);
  };
  try {
    native._compile(await fs.readFile(desktop, "utf8") + `
      module.exports.testOnly = { installIpcHandlers, paths, skills, readState, writeConfigValue,
        connectHub, disconnectHub, readReceipts, verifyReceipts, reconcileChatReceipts,
        getRecovery: () => receiptRecovery,
        setWindow: window => { mainWindow = window; },
        idleRelay: async () => { while (receiptRelayRunning) await new Promise(setImmediate); } };
    `, desktop);
  } finally { Module._load = original; }
  const api = native.exports.testOnly;
  await api.readState();
  return { api, handlers };
}

test("every real registered IPC handler rejects an untrusted local document", () => temporary(async home => {
  const { api, handlers } = await loadDesktop(home);
  api.setWindow({ webContents: sender });
  api.installIpcHandlers();
  assert.ok(handlers.size > 40);
  for (const [channel, handler] of handlers) {
    await assert.rejects(Promise.resolve().then(() => handler({ sender,
      senderFrame: { ...frame, url: "file:///tmp/untrusted.html" } })), /packaged document/, channel);
  }
}));

test("real Hub registration retains separately issued credentials across A/B/A", () => temporary(async home => {
  const { api } = await loadDesktop(home);
  const previousFetch = globalThis.fetch, issued = new Map(), calls = [];
  globalThis.fetch = async (url, init = {}) => {
    if (url.endsWith("/api/tags")) return Response.json({ models: [] });
    assert.ok(url.endsWith("/lsoa/session"), url);
    assert.equal(init.redirect, "error");
    const body = JSON.parse(init.body), origin = new URL(url).origin;
    calls.push(origin);
    const token = origin.includes("hub-a") ? "a".repeat(43) : "b".repeat(43);
    const reply = { ok: true, session: { session_id: body.sessionId } };
    if (!issued.has(origin)) { issued.set(origin, token); reply.relayCredential = token; }
    return Response.json(reply);
  };
  try {
    for (const origin of ["https://hub-a.example", "https://hub-b.example", "https://hub-a.example"]) {
      await api.disconnectHub();
      await api.writeConfigValue("GP_HUB_URL", origin + "/api");
      await api.writeConfigValue("GP_HUB_ENABLED", "true");
      await api.connectHub();
      await api.idleRelay();
      const state = await api.readState();
      assert.equal(state.hubConnected, true);
      assert.equal(credentialForHub(state, origin + "/api"), issued.get(origin));
    }
    assert.equal(calls.length, 3);
  } finally { await api.idleRelay(); globalThis.fetch = previousFetch; }
}));

test("real disconnect aborts an in-flight batch and sends no later receipt", { timeout: 15000 }, () => temporary(async home => {
  const { api } = await loadDesktop(home), session = await api.readState();
  for (let i = 0; i < 3; i++) {
    await api.skills.runtime.run("local.chat", { instruction: `fixture-${i}` }, async () => ({
      response: `answer-${i}`, pack: { packVersion: "fixture", packHash: hash("pack") }, sources: [],
    }), { chatReceipt: { sessionId: session.sessionId, modelName: "fixture:local" }, forbidRetention: true });
  }
  await api.reconcileChatReceipts();
  const previousFetch = globalThis.fetch;
  let notifyAttempt, observedSignal, sends = 0;
  const firstAttempt = new Promise(resolve => { notifyAttempt = resolve; });
  globalThis.fetch = async (url, init = {}) => {
    if (url.endsWith("/api/tags")) return Response.json({ models: [] });
    if (url.endsWith("/lsoa/session")) return Response.json({ ok: true,
      session: { session_id: session.sessionId }, relayCredential: "a".repeat(43) });
    assert.ok(url.endsWith("/lsoa/receipt-intake"), "disconnect must not wait for an informational GET");
    sends++;
    observedSignal = init.signal;
    return new Promise((resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
      notifyAttempt();
    });
  };
  try {
    await api.writeConfigValue("GP_HUB_URL", "https://hub-a.example/api");
    await api.writeConfigValue("GP_HUB_ENABLED", "true");
    await api.connectHub();
    await firstAttempt;
    await api.disconnectHub();
    await api.idleRelay();
    assert.equal(observedSignal.aborted, true);
    assert.equal(sends, 1);
    assert.equal((await api.readState()).hubConnected, false);
    assert.ok((await api.readReceipts()).every(record => record.relayStatus === "queued"));
  } finally { await api.disconnectHub(); await api.idleRelay(); globalThis.fetch = previousFetch; }
}));

test("late registration cannot reconnect after opt-out and retains only a scoped bearer", { timeout: 15000 }, () => temporary(async home => {
  const { api } = await loadDesktop(home), session = await api.readState();
  const previousFetch = globalThis.fetch;
  let notifyAttempt, releaseReply;
  const attempted = new Promise(resolve => { notifyAttempt = resolve; });
  const reply = new Promise(resolve => { releaseReply = resolve; });
  globalThis.fetch = async url => {
    if (url.endsWith("/api/tags")) return Response.json({ models: [] });
    notifyAttempt();
    return reply; // Deliberately ignore abort to exercise a late transport completion.
  };
  try {
    await api.writeConfigValue("GP_HUB_URL", "https://hub-a.example/api");
    await api.writeConfigValue("GP_HUB_ENABLED", "true");
    const pending = api.connectHub();
    const rejected = assert.rejects(pending, /settings changed|authority changed/);
    await attempted;
    await api.disconnectHub();
    releaseReply(Response.json({ ok: true, session: { session_id: session.sessionId }, relayCredential: "a".repeat(43) }));
    await rejected;
    const state = await api.readState();
    assert.equal(state.hubConnected, false);
    assert.equal(credentialForHub(state, "https://hub-a.example/api"), "a".repeat(43));
    assert.equal(credentialForHub(state, "https://hub-b.example/api"), undefined);
  } finally { globalThis.fetch = previousFetch; }
}));

test("restart recovers the real receipt from the authenticated completion with no inference", () => temporary(async home => {
  const first = await loadDesktop(home), session = await first.api.readState();
  const context = { sessionId: session.sessionId, modelName: "fixture:local" };
  const response = "private fixture answer", instruction = "private fixture input";
  const result = await first.api.skills.runtime.run("local.chat", { instruction }, async () => ({
    response, pack: { packVersion: "fixture-v1", packHash: hash("pack") }, sources: [],
  }), { chatReceipt: context, forbidRetention: true });
  assert.equal((await first.api.readReceipts()).length, 0); // simulate crash before projection append
  const second = await loadDesktop(home);
  await second.api.reconcileChatReceipts();
  const records = await second.api.readReceipts();
  assert.equal(records.length, 1);
  assert.equal(records[0].actionId, result.event.actionId);
  assert.equal(records[0].governanceActionHash, result.event.chainHash);
  assert.equal(records[0].resultHash, hash(response));
  assert.equal((await second.api.verifyReceipts()).valid, true);
  const original = await fs.readFile(second.api.paths().receipts, "utf8");
  await second.api.reconcileChatReceipts();
  assert.equal(await fs.readFile(second.api.paths().receipts, "utf8"), original);
  assert.ok(!original.includes(response) && !original.includes(instruction));
  const ledger = await fs.readFile(path.join(home, ".lsoa", "skill-governance", "ledger.jsonl"), "utf8");
  assert.ok(!ledger.includes(response) && !ledger.includes(instruction));
  assert.equal(second.api.getRecovery().status, "ready");
}));

test("real recovery preserves damaged receipt bytes and refuses to append", () => temporary(async home => {
  const { api } = await loadDesktop(home), original = '{"actionId":';
  await fs.writeFile(api.paths().receipts, original);
  await api.reconcileChatReceipts();
  assert.equal(api.getRecovery().status, "needs-review");
  assert.equal((await api.verifyReceipts()).valid, false);
  assert.equal(await fs.readFile(api.paths().receipts, "utf8"), original);
}));

test("valid JSON with invalid receipt fields is reported rather than crashing verification", () => temporary(async home => {
  const { api } = await loadDesktop(home), original = '{"actionId":"incomplete-schema"}\n';
  await fs.writeFile(api.paths().receipts, original);
  await api.reconcileChatReceipts();
  assert.equal(api.getRecovery().status, "needs-review");
  assert.equal((await api.verifyReceipts()).valid, false);
  assert.equal(await fs.readFile(api.paths().receipts, "utf8"), original);
}));

test("corrupt session state is not silently replaced with a new identity", () => temporary(async home => {
  const { api } = await loadDesktop(home), original = '{"sessionId":';
  await fs.writeFile(api.paths().state, original);
  await assert.rejects(api.readState());
  assert.equal(await fs.readFile(api.paths().state, "utf8"), original);
}));
