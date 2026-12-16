import test from "node:test";
import assert from "node:assert/strict";
import { ApiController } from "./controller.mjs";
import { parseControlArgs } from "../api-component-control.mjs";
import { parseSupervisorArgs } from "../api-component-supervisor.mjs";

function fixture() {
  const events = [], active = new Set(), records = [];
  const original = { kind: "compiled", entry: "/original/artifacts/api-server/dist/index.mjs", sha256: "a".repeat(64) };
  let pid = 100, unhealthy = false, failedStop = false, failedLaunch = false, failedIntent = false, failedTerminal = false;
  const adapter = {
    verify: async descriptor => { events.push(`verify:${descriptor.entry}`); },
    launch: async descriptor => {
      events.push(`launch:${descriptor.entry}`);
      assert.equal(active.size, 0, "a second API must never start while the previous one remains");
      if (failedLaunch) throw Error("synthetic launch identity failure");
      const child = { identity: { pid: ++pid, birth: `epoch-${pid}`, uid: 1000 }, descriptor };
      active.add(child); return child;
    },
    healthy: async child => !(unhealthy && child.descriptor !== original),
    stop: async child => {
      events.push(`stop:${child.identity.pid}`);
      if (failedStop) throw Error("synthetic incomplete stop");
      active.delete(child);
    },
    record: async data => {
      if (failedIntent && data.phase === "INTENT" || failedTerminal && data.phase === "COMPLETED")
        throw Error("synthetic write failure");
      records.push(data.phase);
    },
  };
  const controller = new ApiController(adapter, original, "manager-one");
  const request = (extra = {}) => ({ action: "restart", planId: controller.status().planId,
    confirm: "API_ONLY_INTERRUPTION", confirmJobs: "NO_ACTIVE_WORK_ATTESTED", ...extra });
  return { controller, adapter, original, events, active, records, request,
    unhealthy: () => { unhealthy = true; }, failStop: () => { failedStop = true; },
    failLaunch: () => { failedLaunch = true; }, failIntent: () => { failedIntent = true; },
    failTerminal: () => { failedTerminal = true; } };
}

test("restart preserves controller identity and exact descriptor, replaces only its one API", async () => {
  const f = fixture(); await f.controller.initialize();
  const before = f.controller.status();
  const result = await f.controller.operate(f.request());
  assert.equal(result.outcome, "COMPLETED"); assert.equal(result.busy, false);
  assert.notEqual(result.identity.pid, before.identity.pid);
  assert.equal(f.controller.epoch, "manager-one");
  assert.equal(f.controller.current, f.original);
  assert.deepEqual(f.records, ["INTENT", "COMPLETED"]);
  assert.equal(f.active.size, 1);
});
test("compiled activation checks candidate and retains previous configuration for rollback", async () => {
  const f = fixture(); await f.controller.initialize();
  const candidate = { ...f.original, entry: "/new/artifacts/api-server/dist/index.mjs" };
  const result = await f.controller.operate(f.request({ action: "activate", candidate }));
  assert.equal(result.outcome, "COMPLETED"); assert.equal(f.controller.current, candidate);
  assert.equal(f.active.size, 1);
});
test("failed candidate health restores the untouched previous launch", async () => {
  const f = fixture(); await f.controller.initialize(); f.unhealthy();
  const result = await f.controller.operate(f.request({ action: "activate", candidate: { ...f.original } }));
  assert.equal(result.outcome, "ROLLED_BACK");
  assert.equal(f.controller.current, f.original);
  assert.deepEqual(f.records, ["INTENT", "ROLLED_BACK"]);
  assert.equal(f.active.size, 1);
});
test("stale plans and missing interruption/no-work attestations produce no signals", async () => {
  const f = fixture(); await f.controller.initialize(); const before = [...f.events];
  for (const extra of [{ planId: "stale" }, { confirm: "" }, { confirmJobs: "" }, { action: "shell" }])
    await assert.rejects(f.controller.operate(f.request(extra)));
  assert.deepEqual(f.events, before);
});
test("a stale plan cannot be replayed after a successful restart", async () => {
  const f = fixture(); await f.controller.initialize(); const request = f.request();
  await f.controller.operate(request);
  await assert.rejects(f.controller.operate(request), /STALE_API_PLAN/);
});
test("source-to-compiled transitions are not silently treated as qualified restarts", async () => {
  const f = fixture(); f.controller.current = { kind: "source", digest: "b".repeat(64) };
  await f.controller.initialize();
  await assert.rejects(f.controller.operate(f.request({ action: "activate", candidate: f.original })),
    /API_LAUNCH_LANE_CHANGE_NOT_QUALIFIED/);
  assert.equal(f.active.size, 1);
});
test("failed intent persistence leaves the responding API unchanged", async () => {
  const f = fixture(); await f.controller.initialize(); f.failIntent();
  const identity = f.controller.status().identity;
  await assert.rejects(f.controller.operate(f.request()));
  assert.equal(f.controller.status().identity, identity);
  assert(!f.events.some(event => event.startsWith("stop:")));
});
test("changed candidate bytes fail before interrupting the old API", async () => {
  const f = fixture(); await f.controller.initialize();
  f.adapter.verify = async descriptor => { if (descriptor !== f.original) throw Error("COMPILED_API_BYTES_CHANGED"); };
  await assert.rejects(f.controller.operate(f.request({ action: "activate", candidate: { ...f.original } })),
    /COMPILED_API_BYTES_CHANGED/);
  assert(!f.events.some(event => event.startsWith("stop:")));
});
test("incomplete group stop prevents replacement and automatic rollback duplication", async () => {
  const f = fixture(); await f.controller.initialize(); f.failStop();
  await assert.rejects(f.controller.operate(f.request()));
  assert.equal(f.events.filter(event => event.startsWith("launch:")).length, 1);
  assert.equal(f.active.size, 1);
  assert.deepEqual(f.records, ["INTENT", "FAILED_BEFORE_REPLACEMENT"]);
});
test("a launch with unknown identity cannot trigger a second unverified launch", async () => {
  const f = fixture(); await f.controller.initialize(); f.failLaunch();
  await assert.rejects(f.controller.operate(f.request()), /API_ROLLBACK_NOT_VERIFIED/);
  assert.equal(f.events.filter(event => event.startsWith("launch:")).length, 2);
  assert.equal(f.controller.state, "ROLLBACK_NOT_VERIFIED");
});
test("terminal record failure reports uncertainty without killing a healthy replacement", async () => {
  const f = fixture(); await f.controller.initialize(); f.failTerminal();
  await assert.rejects(f.controller.operate(f.request()), /TERMINAL_RECORD_FAILED_API_LEFT_RUNNING/);
  assert.equal(f.active.size, 1);
  assert.equal(f.controller.state, "READY_EVIDENCE_WRITE_FAILED");
  assert.equal(f.events.filter(event => event.startsWith("stop:")).length, 1);
});
test("overlapping operations are rejected while status remains available", async () => {
  const f = fixture(); await f.controller.initialize();
  let release;
  f.adapter.stop = async child => { await new Promise(resolve => { release = resolve; }); f.active.delete(child); };
  const pending = f.controller.operate(f.request());
  while (!release) await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.controller.status().busy, true);
  await assert.rejects(f.controller.operate(f.request()), /API_OPERATION_IN_PROGRESS/);
  release(); await pending;
});
test("shutdown during candidate health cannot start rollback or another API", async () => {
  const f = fixture(); await f.controller.initialize();
  let release;
  f.adapter.healthy = () => new Promise(resolve => { release = resolve; });
  const pending = f.controller.operate(f.request());
  while (!release) await new Promise(resolve => setImmediate(resolve));
  const shutdown = f.controller.shutdown();
  release(true);
  await assert.rejects(pending, /API_ROLLBACK_NOT_VERIFIED/);
  await shutdown;
  assert.equal(f.active.size, 0);
  assert.equal(f.controller.state, "STOPPED");
  assert.equal(f.events.filter(event => event.startsWith("launch:")).length, 2);
});
test("CLI requires exact root, plan and both explicit acknowledgements", () => {
  assert.throws(() => parseControlArgs(["restart", "--root", "/selected"]));
  assert.throws(() => parseControlArgs(["restart", "--root", "/selected", "--plan-id", "a".repeat(64),
    "--confirm-api-interruption"]));
  assert.throws(() => parseControlArgs(["status", "--root", "/selected", "--confirm-no-active-work"]));
  const parsed = parseControlArgs(["restart", "--root", "/selected", "--plan-id", "a".repeat(64),
    "--confirm-api-interruption", "--confirm-no-active-work"]);
  assert.equal(parsed.confirmJobs, "NO_ACTIVE_WORK_ATTESTED");
  assert.throws(() => parseControlArgs(["restart", "--root", "/a", "--root", "/b"]));
  assert.throws(() => parseControlArgs(["activate", "--root", "/a", "--shell", "anything"]));
});
test("supervisor arguments do not admit arbitrary executable or environment overrides", () => {
  assert.throws(() => parseSupervisorArgs(["--root", "/a", "--port", "18080", "--command", "sh"]));
  assert.throws(() => parseSupervisorArgs(["--root", "/a", "--port", "18080", "--root", "/b"]));
  assert.deepEqual(parseSupervisorArgs(["--root", "/a", "--port", "18080", "--pnpm", "/selected/pnpm"]),
    { root: "/a", port: "18080", pnpm: "/selected/pnpm" });
});
