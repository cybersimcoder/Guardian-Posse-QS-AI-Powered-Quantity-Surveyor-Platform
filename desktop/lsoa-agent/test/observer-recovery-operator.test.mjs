import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Exercise the actual CLI orchestration with a synthetic OS/terminal/database
// authority. Real SQL and request parsing are covered by the disposable-PG suite.
const source = readFileSync(new URL("../../../artifacts/api-server/src/cli/approveObserverRecovery.ts", import.meta.url), "utf8");
const executable = ts.transpileModule(source.slice(0, source.indexOf("\nmain().catch"))
  .replace(/^import .*;\n/gm, ""), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const api = "http://127.0.0.1:8080/api", hubId = "original-hub";
const record = { hubId, api, oldHash: "a".repeat(64), issuanceId: "b".repeat(32) };
const request = { ...record, requestId: "c".repeat(32), newHash: "d".repeat(64) };
const encoded = Buffer.from(JSON.stringify(request)).toString("base64url");

function fixture(options = {}) {
  const approvals = [], inspections = [], prompts = [], output = [];
  const context = vm.createContext({
    Buffer,
    process: { argv: ["node", "approveObserverRecovery.mjs", ...(options.args ?? [encoded])],
      env: { GP_LOCAL_HUB_ID: options.hubId ?? hubId, ...(options.managed ? { SPIDERCLAW_OBSERVATION_READ_TOKEN: "managed" } : {}) },
      stdin: { isTTY: options.tty ?? true }, stdout: { write: s => output.push(s) } },
    localObservationHost: () => options.native ?? true,
    parseRecoveryRequest: input => input,
    inspectInitialObserverIssuance: async (...args) => { inspections.push(args); return options.record ?? record; },
    approveObserverRecovery: async (...args) => { approvals.push(args); },
    userInfo: () => ({ uid: 1234, username: "synthetic-operator" }),
    createInterface: () => ({
      question: async prompt => { prompts.push(prompt); return options.answer ?? `approve ${hubId} ${api}`; },
      close() {},
    }),
  });
  vm.runInContext(executable, context);
  return { run: () => context.main(), approvals, inspections, prompts, output };
}

test("original-Hub CLI inspection is independent and never approves or issues a reader", async () => {
  const f = fixture({ args: ["--inspect-initial", api] });
  await f.run();
  assert.deepEqual(f.inspections, [[hubId, api]]);
  assert.deepEqual(f.approvals, []);
  assert.deepEqual(f.prompts, []);
  assert.match(f.output.join(""), /not proof of desktop delivery/);
  assert.match(f.output.join(""), new RegExp(record.issuanceId));
});

test("initial recovery requires an exact retained issuance and an explicit original-Hub attestation", async () => {
  const f = fixture();
  await f.run();
  assert.equal(f.approvals.length, 1);
  assert.equal(JSON.stringify(f.approvals[0][0]), JSON.stringify(request));
  assert.equal(f.approvals[0][1], "os:1234:synthetic-operator");
  assert.match(f.output.join(""), /NO retained old reader/);
  assert.match(f.output.join(""), /different desktop account/);
  const denied = fixture({ answer: "" });
  await assert.rejects(denied.run(), /Denied; nothing changed/);
  assert.deepEqual(denied.approvals, []);
  for (const changed of [{ issuanceId: "e".repeat(32) }, { oldHash: "f".repeat(64) }]) {
    const mismatch = fixture({ record: { ...record, ...changed } });
    await assert.rejects(mismatch.run(), /Not this retained initial issuance/);
    assert.deepEqual(mismatch.prompts, []);
    assert.deepEqual(mismatch.approvals, []);
  }
});

test("noninteractive, nonnative, managed and different-Hub operators cannot approve initial recovery", async () => {
  for (const options of [{ tty: false }, { native: false }, { managed: true }, { hubId: "other-hub" }]) {
    const f = fixture(options);
    await assert.rejects(f.run());
    assert.deepEqual(f.approvals, []);
    assert.deepEqual(f.inspections, []);
  }
});
