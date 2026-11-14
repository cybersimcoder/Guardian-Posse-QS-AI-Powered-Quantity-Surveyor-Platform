import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createContext, runInContext } from "node:vm";
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn().mockResolvedValue({ rows: [] }) } }));
import { AGENT_JS } from "./desktop-agent.js";

const directories: string[] = [];
const record = (seq: number, text = "") => ({ nodeId: "fixture-node", type: "full", seq, text });
const ack = (body: any) => ({ status: 200, body: JSON.stringify({
  ok: true, ...(body.items ? { results: body.items.map((_: unknown, idx: number) => ({ idx, ok: true })) } : {}),
}) });
function fixture(transport: (url: string, body: any) => Promise<any>, queue: unknown[] = []) {
  const directory = mkdtempSync(join(tmpdir(), "desktop-sender-")); directories.push(directory);
  const queueFile = join(directory, "offline-queue.json");
  writeFileSync(queueFile, JSON.stringify(queue));
  writeFileSync(join(directory, "node-credential"), "fixture-credential", { mode: 0o600 });
  const context = createContext({
    require: createRequire(import.meta.url), Buffer,
    process: { env: { INSTALL_DIR: directory, GP_BASE: "https://hub.example.test", NODE_ID: "fixture-node" }, argv: [], pid: process.pid },
    console: { log: vi.fn(), error: vi.fn() }, __transport: transport,
  });
  const entrypoint = AGENT_JS.lastIndexOf("\nmain().catch(");
  if (entrypoint < 0) throw Error("Delivered agent entrypoint not found");
  // Exercise the delivered program, replacing only HTTP and passive collection.
  runInContext(AGENT_JS.slice(0, entrypoint) + `
    postJson = __transport;
    sysInfo = function() { return { fixture: true }; };
    this.api = { send, loadQ, runCycle, buildPayload, paused: function() { return transportBlocked; } };
  `, context);
  return { api: (context as any).api, queueFile, read: () => JSON.parse(readFileSync(queueFile, "utf8")) };
}
afterEach(() => { directories.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true })); });

describe("delivered desktop sender recovery", () => {
  it("drains UTF-8 byte-bounded ordered batches before current telemetry", async () => {
    const queued = [record(1, "é".repeat(450000)), record(2, "é".repeat(450000)), record(3, "é".repeat(450000))];
    const requests: { url: string; body: any }[] = [];
    const f = fixture(async (url, body) => { requests.push({ url, body }); return ack(body); }, queued);
    await f.api.send(record(4));
    const batches = requests.filter(r => r.url.endsWith("/offline-drain"));
    expect(batches.length).toBe(2);
    for (const request of batches) expect(Buffer.byteLength(JSON.stringify(request.body))).toBeLessThan(2 * 1024 * 1024);
    expect(batches.flatMap(r => r.body.items.map((item: any) => item.seq))).toEqual([1, 2, 3]);
    expect(requests.at(-1)?.url).toMatch(/\/telemetry$/);
    expect(f.read()).toEqual([]);
  });
  it.each([401, 403])("pauses on HTTP %s without re-enrolling or growing the queue", async status => {
    const send = vi.fn(async () => ({ status, body: "{}" }));
    const f = fixture(send);
    await f.api.send(record(1));
    await f.api.runCycle("full");
    expect(send).toHaveBeenCalledOnce();
    expect(f.api.paused()).toBe(true);
    expect(f.read()).toEqual([record(1)]);
  });
  it("halves 413 batches without modifying signed records or raising the receiver limit", async () => {
    const sizes: number[] = [];
    const f = fixture(async (_url, body) => {
      if (body.items) { sizes.push(body.items.length); if (body.items.length > 1) return { status: 413, body: "{}" }; }
      return ack(body);
    }, [record(1), record(2), record(3), record(4)]);
    await f.api.send(record(5));
    expect(sizes).toEqual([4, 2, 1, 1, 1, 1]);
    expect(f.read()).toEqual([]);
  });
  it("retains permanently rejected records and the current tail, removing only explicit accepts", async () => {
    const f = fixture(async () => ({ status: 200, body: JSON.stringify({
      ok: true, results: [{ idx: 0, ok: true }, { idx: 1, ok: false, retryable: false }],
    }) }), [record(1), record(2)]);
    await f.api.send(record(3));
    expect(f.read()).toEqual([record(2), record(3)]);
    expect(f.api.paused()).toBe(true);
  });
  it("does not delete anything on an incomplete acknowledgement", async () => {
    const f = fixture(async () => ({ status: 200, body: '{"ok":true,"results":[]}' }), [record(1)]);
    await f.api.send(record(2));
    expect(f.read()).toEqual([record(1), record(2)]);
  });
  it("stops after a bounded drain and retains the unsent ordered tail", async () => {
    const send = vi.fn(async (_url, body) => ack(body));
    const f = fixture(send, Array.from({ length: 1025 }, (_, i) => record(i + 1)));
    await f.api.send(record(1026));
    expect(send).toHaveBeenCalledTimes(8);
    expect(f.read()).toEqual([record(1025), record(1026)]);
  });
  it("retains an oversized single record without sending or rewriting it", async () => {
    const send = vi.fn(); const original = record(1, "x".repeat(2 * 1024 * 1024));
    const f = fixture(send, [original]);
    await f.api.send(record(2));
    expect(send).not.toHaveBeenCalled();
    expect(f.api.paused()).toBe(true);
    expect(f.read()).toEqual([original, record(2)]);
  });
  it("never treats a corrupt queue as empty", () => {
    const f = fixture(vi.fn());
    writeFileSync(f.queueFile, "{invalid");
    expect(() => f.api.loadQ()).toThrow();
    expect(readFileSync(f.queueFile, "utf8")).toBe("{invalid");
  });
  it("reports compression as unmeasured rather than generating synthetic savings", () => {
    const f = fixture(vi.fn());
    const payload = f.api.buildPayload("fixture");
    expect(payload.compression).toMatchObject({ ratio: null, compressedBytes: null, status: "not_measured", engine: "not_measured" });
    expect(payload.compression.origBytes).toBeGreaterThan(0);
  });
});
