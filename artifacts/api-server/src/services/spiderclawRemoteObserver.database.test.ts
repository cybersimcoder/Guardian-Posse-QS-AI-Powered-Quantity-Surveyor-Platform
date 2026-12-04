import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authorizeRemoteObserver, createRemoteObserverChallenge, redeemRemoteObserverChallenge,
  remoteObserverHash, revokeRemoteObserverOwner,
} from "./spiderclawRemoteObserver.js";

// Never connect to the application's DATABASE_URL or mutate its schema. Each
// run owns a fresh native PostgreSQL cluster with no TCP listener or real data.
const fixture = vi.hoisted(() => ({ pool: null as pg.Pool | null }));
vi.mock("@workspace/db", () => ({
  pool: { query: (...args: Parameters<pg.Pool["query"]>) => fixture.pool!.query(...args) },
}));

describe("remote observer conditional writes on disposable PostgreSQL", () => {
  let root: string, started = false;
  const port = 55438;
  const a = { owner: "clerk:user_synthetic_a", hubId: "synthetic-hub", api: "https://synthetic.invalid/api" };
  const b = { ...a, owner: "platform:synthetic_b" };
  const proof = "S".repeat(43);
  const childEnv = { PATH: process.env.PATH, HOME: os.tmpdir(), LC_ALL: "C.UTF-8" };
  const run = (command: string, args: string[]) => execFileSync(command, args, {
    env: childEnv, stdio: "pipe", timeout: 30000,
  });
  const pool = () => new pg.Pool({
    host: path.join(root, "socket"), port, user: "postgres", database: "postgres",
    password: "", max: 10, connectionTimeoutMillis: 3000,
  });
  beforeAll(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "sc-reader-db-"));
    mkdirSync(path.join(root, "socket"), { mode: 0o700 });
    run("initdb", ["-D", path.join(root, "data"), "--auth=trust", "--username=postgres"]);
    run("pg_ctl", ["-D", path.join(root, "data"), "-l", path.join(root, "server.log"),
      "-o", `-p ${port} -k ${path.join(root, "socket")} -c listen_addresses=''`, "-w", "-t", "20", "start"]);
    started = true;
    fixture.pool = pool();
  }, 60000);
  afterAll(async () => {
    await fixture.pool?.end();
    if (started) run("pg_ctl", ["-D", path.join(root, "data"), "-m", "immediate", "-w", "stop"]);
    if (root) rmSync(root, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await fixture.pool!.query("DROP TABLE IF EXISTS spiderclaw_remote_observer");
  });
  it("allows exactly one concurrent redeemer across database connections, and denies tenant and destination swaps", async () => {
    const challenge = await createRemoteObserverChallenge(a, remoteObserverHash(proof));
    expect(await redeemRemoteObserverChallenge(b, challenge.challenge, proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge({ ...a, hubId: "replacement" }, challenge.challenge, proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge({ ...a, api: "https://other.invalid/api" }, challenge.challenge, proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge(a, challenge.challenge, "W".repeat(43))).toBeNull();
    const results = await Promise.all(Array.from({ length: 16 }, () =>
      redeemRemoteObserverChallenge(a, challenge.challenge, proof)));
    expect(results.filter(Boolean)).toHaveLength(1);
    const reader = results.find(Boolean)!;
    expect(await authorizeRemoteObserver(a, reader.credential)).toBe(true);
    expect(await authorizeRemoteObserver(b, reader.credential)).toBe(false);
    expect(await authorizeRemoteObserver({ ...a, hubId: "replacement" }, reader.credential)).toBe(false);
    expect(await authorizeRemoteObserver({ ...a, api: "https://other.invalid/api" }, reader.credential)).toBe(false);
    const persisted = await fixture.pool!.query("SELECT * FROM spiderclaw_remote_observer");
    expect(JSON.stringify(persisted.rows)).not.toContain(reader.credential);
    expect(JSON.stringify(persisted.rows)).not.toContain(challenge.challenge);
    expect(JSON.stringify(persisted.rows)).not.toContain(proof);
  });
  it("preserves owner-wide revocation, pending-challenge cancellation and tenant isolation after reconnect", async () => {
    const pending = await createRemoteObserverChallenge(a, remoteObserverHash(proof));
    const active = await createRemoteObserverChallenge(a, remoteObserverHash(proof));
    const other = await createRemoteObserverChallenge(b, remoteObserverHash(proof));
    const reader = (await redeemRemoteObserverChallenge(a, active.challenge, proof))!;
    const otherReader = (await redeemRemoteObserverChallenge(b, other.challenge, proof))!;
    await revokeRemoteObserverOwner(a);
    await fixture.pool!.end();
    fixture.pool = pool();
    expect(await authorizeRemoteObserver(a, reader.credential)).toBe(false);
    expect(await redeemRemoteObserverChallenge(a, pending.challenge, proof)).toBeNull();
    expect(await authorizeRemoteObserver(b, otherReader.credential)).toBe(true);
    expect(await authorizeRemoteObserver(b, otherReader.credential, true)).toBe(true);
    expect(await authorizeRemoteObserver(b, otherReader.credential)).toBe(false);
    const retained = await fixture.pool!.query("SELECT COUNT(*)::int AS count FROM spiderclaw_remote_observer");
    expect(retained.rows[0].count).toBe(3);
  });
  it("denies expired challenges and readers without creating a replacement credential", async () => {
    const expired = await createRemoteObserverChallenge(a, remoteObserverHash(proof), Date.now() - 121000);
    expect(await redeemRemoteObserverChallenge(a, expired.challenge, proof)).toBeNull();
    const active = await createRemoteObserverChallenge(a, remoteObserverHash(proof));
    const reader = (await redeemRemoteObserverChallenge(a, active.challenge, proof))!;
    expect(await authorizeRemoteObserver(a, reader.credential, false, Date.now() + 3601000)).toBe(false);
  });
});
