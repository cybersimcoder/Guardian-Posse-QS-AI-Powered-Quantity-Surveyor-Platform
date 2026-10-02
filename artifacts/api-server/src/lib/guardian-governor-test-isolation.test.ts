import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../scripts/guardian-governor-test-isolation.js";

let root: string;
let data: string;
let socket: string;
let env: NodeJS.ProcessEnv;
async function marker(changes: Record<string, unknown> = {}) {
  await writeFile(join(root, ".guardian-governor-test.json"), JSON.stringify({
    dataDirectory: data, socketDirectory: socket,
    database: "guardian_governor_test", port: 5432, ...changes,
  }), { mode: 0o600 });
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "gov_pg_"));
  data = join(root, "data");
  socket = join(root, "socket");
  await mkdir(data, { mode: 0o700 });
  await mkdir(socket, { mode: 0o700 });
  await writeFile(join(data, "PG_VERSION"), "16\n");
  await marker();
  env = {
    EPHEMERAL_DATABASE_TESTS: "1", GUARDIAN_GOVERNOR_TEST_ROOT: root,
    DATABASE_URL: `postgresql://postgres@localhost/guardian_governor_test?host=${socket}&port=5432`,
  };
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("Governor disposable database admission", () => {
  it("accepts private socket metadata without connecting during preflight", async () => {
    await expect(governorTestPreflight(env)).resolves.toMatchObject({
      dataDirectory: data, socketDirectory: socket, database: "guardian_governor_test",
    });
  });
  it("refuses an environment flag without runner custody", async () => {
    await expect(governorTestPreflight({ EPHEMERAL_DATABASE_TESTS: "1" })).rejects.toThrow("use the disposable");
  });
  it("refuses a normal or remote database URI without disclosing it", async () => {
    env.DATABASE_URL = "postgresql://private-user:do-not-display@remote.invalid/normal";
    try {
      await governorTestPreflight(env);
      expect.fail("foreign URI was admitted");
    } catch (error) {
      expect(String(error)).toContain("connection URI is not");
      expect(String(error)).not.toContain("do-not-display");
    }
  });
  it("rejects an injected query host override", async () => {
    env.DATABASE_URL += "&host=remote.invalid";
    await expect(governorTestPreflight(env)).rejects.toThrow("connection URI is not");
  });
  it("rejects a shared-readable marker", async () => {
    await chmod(join(root, ".guardian-governor-test.json"), 0o644);
    await expect(governorTestPreflight(env)).rejects.toThrow("invalid private runner marker");
  });
  it("rejects cluster data outside the pinned temporary root", async () => {
    await marker({ dataDirectory: tmpdir() });
    await expect(governorTestPreflight(env)).rejects.toThrow();
  });
  it("refuses a connected server with a different data directory before any writes", async () => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const query = vi.fn().mockResolvedValue({ rows: [{
      database: "guardian_governor_test", data_directory: "/other/server",
    }] });
    await expect(assertGovernorTestDatabase({ query })).rejects.toThrow("connected server identity");
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toMatch(/^SELECT /);
  });
  it("accepts only matching actual server identity", async () => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const query = vi.fn().mockResolvedValue({ rows: [{
      database: "guardian_governor_test", data_directory: data,
    }] });
    await expect(assertGovernorTestDatabase({ query })).resolves.toMatchObject({ dataDirectory: data });
  });
});