import { it, expect } from "vitest";
import { mkdtemp, readFile, rm, mkdir, writeFile, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { execFile as exec } from "node:child_process";
import { promisify } from "node:util";
import { Pool } from "pg";
import { postgresDocumentStore } from "./store.js";
import { documentService } from "./service.js";
import { initialState } from "./model.js";
import { owner, reader } from "./fixtures.test-support.js";
import type { DocumentObjects } from "./storage.js";
import { sha256 } from "../authority.js";
const execFile = promisify(exec);

it("persists across new connections, serializes writes, and restores metadata plus separate exact file bytes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "wl-documents-"));
  const data = path.join(root, "pg"), socket = path.join(root, "socket");
  const objects = path.join(root, "objects"), backup = path.join(root, "backup");
  await mkdir(socket); await mkdir(objects); await mkdir(backup);
  const pg = (bin: string, args: string[]) => execFile(bin, args, { timeout: 30000, maxBuffer: 100000 });
  const deploymentId = randomUUID(), workspace = "isolated-acceptance";
  const connection = (database: string) =>
    `postgresql://postgres@localhost/${database}?host=${encodeURIComponent(socket)}&port=55439`;
  let pool: InstanceType<typeof Pool> | undefined, restored: InstanceType<typeof Pool> | undefined;
  let started = false, objectRoot = objects;
  const fileObjects: DocumentObjects = {
    async upload(key) { return { uploadUrl: `https://fixture.invalid/${key}`, headers: {},
      expiresAt: new Date(Date.now() + 300000).toISOString() }; },
    async read(key, generation) {
      if (generation && generation !== "fixture-generation") throw new Error("generation_missing");
      return { bytes: await readFile(path.join(objectRoot, path.basename(key))), generation: "fixture-generation" };
    },
    async delete(key) { await rm(path.join(objectRoot, path.basename(key)), { force: true }); },
  };
  const service = (p: InstanceType<typeof Pool>) => documentService({
    store: postgresDocumentStore(p, deploymentId, workspace), objects: fileObjects,
    deploymentId, scan: async () => "clean", assertAuthority() {},
    expectedOwner: owner,
    notifications: { send: async () => ({ id: "disposable-provider-acceptance" }) },
  });
  try {
    await pg("initdb", ["-D", data, "--auth=trust", "--username=postgres", "--no-instructions"]);
    await pg("pg_ctl", ["-D", data, "-l", path.join(root, "pg.log"), "-o",
      `-k ${socket} -p 55439 -c listen_addresses=''`, "-w", "start"]); started = true;
    await pg("createdb", ["-h", socket, "-p", "55439", "-U", "postgres", "documents_test"]);
    pool = new Pool({ connectionString: connection("documents_test"), max: 4 });
    const ddl = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
    await pool.query(ddl);
    await pool.query("INSERT INTO wl_document_workspace(deployment_id,workspace,metadata) VALUES($1,$2,$3::jsonb)",
      [deploymentId, workspace, JSON.stringify(initialState("Persistent organization", owner))]);
    // An older parser would silently strip the outbox on every read/write.
    await expect(pool.query("UPDATE wl_document_workspace SET metadata=metadata-'notifications'"))
      .rejects.toMatchObject({ constraint: "wl_document_exchange_writer" });
    const s = service(pool), content = Buffer.from("Original persisted non-CUI bytes\n");
    const ticket = await s.upload(owner, { name: "persistent.txt", size: content.length,
      sha256: sha256(content), nonCuiAcknowledged: true });
    await writeFile(path.join(objects, ticket.id), content);
    await s.complete(owner, ticket.id);
    await s.change(owner, { action: "invite", email: reader.email, role: "reader", nonCuiAcknowledged: true });
    const invitation = (await s.snapshot(owner)).members.find(m => m.email === reader.email)!;
    await s.change(owner, { action: "notify", memberId: invitation.id, nonCuiAcknowledged: true });
    const memberId = (await s.snapshot(reader)).me.id;
    await s.change(owner, { action: "grant", id: ticket.id, memberId, nonCuiAcknowledged: true });
    await Promise.all(Array.from({ length: 6 }, (_, i) => s.change(owner, {
      action: "rename", id: ticket.id, name: `renamed-${i}.txt`, nonCuiAcknowledged: true,
    })));
    expect((await s.snapshot(owner)).activity.filter(a => a.action === "document_renamed")).toHaveLength(6);
    await pool.end();
    pool = new Pool({ connectionString: connection("documents_test") });
    expect((await service(pool).snapshot(owner)).notifications?.[0].status).toBe("provider_accepted");
    expect((await service(pool).download(reader, ticket.id)).bytes.equals(content)).toBe(true);
    const restarted = await execFile("pnpm", ["exec", "tsx",
      new URL("./restart-check.test-support.ts", import.meta.url).pathname,
      connection("documents_test"), deploymentId, workspace, objects, ticket.id], { timeout: 30000 });
    expect(JSON.parse(restarted.stdout)).toEqual({ sha256: sha256(content), size: content.length });
    await pg("pg_dump", ["--dbname", connection("documents_test"), "--format=custom", "--file", path.join(backup, "database.dump")]);
    await cp(objects, path.join(backup, "objects"), { recursive: true });
    await pg("createdb", ["-h", socket, "-p", "55439", "-U", "postgres", "documents_restore"]);
    await pg("pg_restore", ["--dbname", connection("documents_restore"), "--no-owner", path.join(backup, "database.dump")]);
    restored = new Pool({ connectionString: connection("documents_restore") });
    expect((await service(restored).snapshot(owner)).notifications?.[0].status).toBe("provider_accepted");
    objectRoot = path.join(backup, "objects");
    expect((await service(restored).download(reader, ticket.id)).bytes.equals(content)).toBe(true);
    await service(restored).change(owner, { action: "revokeGrant", id: ticket.id, memberId, nonCuiAcknowledged: true });
    await expect(service(restored).download(reader, ticket.id)).rejects.toMatchObject({ status: 404 });
    const isolated = postgresDocumentStore(restored, randomUUID(), workspace);
    await expect(isolated.transaction(() => true)).rejects.toThrow("document_database_binding_unavailable");
    // Runtime privileges are table-limited; preparation is a separate authority.
    await restored.query("CREATE ROLE document_runtime NOLOGIN");
    await restored.query("GRANT SELECT, UPDATE ON wl_document_workspace TO document_runtime");
    const c = await restored.connect();
    try {
      await c.query("SET ROLE document_runtime");
      await expect(c.query("DELETE FROM wl_document_workspace")).rejects.toThrow();
      await expect(c.query("CREATE TABLE forbidden(id int)")).rejects.toThrow();
    } finally { c.release(); }
  } finally {
    await pool?.end().catch(() => {}); await restored?.end().catch(() => {});
    if (started) await pg("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
    await rm(root, { recursive: true, force: true });
  }
}, 60000);
