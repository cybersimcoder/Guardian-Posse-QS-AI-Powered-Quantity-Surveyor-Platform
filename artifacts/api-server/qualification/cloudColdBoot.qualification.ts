import { test, expect } from "vitest";
import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const execute = promisify(execFile);
const scrypt = promisify(crypto.scrypt);
const root = path.resolve(import.meta.dirname, "../../..");

test("exact built API cold-boots and restarts with local fixture auth, restricted DB role and no external route", async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1" || !process.env.GUARDIAN_GOVERNOR_TEST_ROOT)
    throw new Error("Use the maintained disposable-database runner; no ambient DB fallback.");
  const marker = JSON.parse(fs.readFileSync(
    path.join(process.env.GUARDIAN_GOVERNOR_TEST_ROOT, ".guardian-governor-test.json"), "utf8"));
  const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const identity = (await admin.query(`SELECT current_database() AS database,
      current_setting('data_directory') AS data, current_setting('listen_addresses') AS listen`)).rows[0];
    expect(identity).toEqual({ database: marker.database, data: marker.dataDirectory, listen: "" });
    const candidateName = process.env.GP_CLOUD_FIXTURE_CANDIDATE;
    if (!candidateName || path.dirname(path.resolve(candidateName)) !== path.join(root, "generated-artifacts"))
      throw new Error("Explicit owned build candidate required.");
    const candidate = path.resolve(candidateName);
    const manifest = fs.readFileSync(path.join(candidate, "release-manifest.json"));
    const digest = crypto.createHash("sha256").update(manifest).digest("hex");
    await admin.query(`CREATE ROLE cloud_fixture_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO cloud_fixture_runtime;
      GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO cloud_fixture_runtime;
      GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO cloud_fixture_runtime;`);
    expect((await admin.query("SELECT count(*)::int AS n FROM platform_users")).rows[0].n).toBe(0);
    const salt = "00112233445566778899aabbccddeeff";
    const derived = await scrypt("Fixture-pass-123!", salt, 64) as Buffer;
    const passwordHash = salt + ":" + derived.toString("hex");
    for (const role of ["viewer", "superAdmin", "inactive"]) {
      await admin.query(`INSERT INTO platform_users(email,name,password_hash,role,active)
        VALUES($1,$2,$3,$4,$5)`, [
        role.toLowerCase() + "@example.test", "Synthetic qualification fixture", passwordHash,
        role === "inactive" ? "operator" : role, role !== "inactive",
      ]);
    }
    const snapshot = async () => (await admin.query(`SELECT md5(string_agg(
      c.oid::text || ':' || c.relname || ':' || a.attnum::text || ':' || a.attname || ':' ||
      a.atttypid::text || ':' || a.attnotnull::text,'|' ORDER BY c.oid,a.attnum)) AS value
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped`)).rows[0].value;
    const before = await snapshot();
    const seedCounts = async () => {
      const counts: Record<string, number | null> = {};
      for (const table of ["fpe_projects", "eia_reg_alerts"]) {
        const exists = (await admin.query("SELECT to_regclass($1) AS name", ["public." + table])).rows[0].name;
        counts[table] = exists ? (await admin.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n : null;
      }
      return counts;
    };
    const initialSeeds = await seedCounts();
    const url = new URL(process.env.DATABASE_URL!);
    url.username = "cloud_fixture_runtime";
    const restricted = new pg.Pool({ connectionString: url.toString() });
    try {
      await expect(restricted.query("CREATE TABLE cloud_fixture_forbidden(id integer)")).rejects.toMatchObject({ code: "42501" });
    } finally { await restricted.end(); }
    const { stdout } = await execute("python3", [path.join(root, "scripts/cloud/qualify-cold-api.py"),
      candidate, digest], { cwd: root, timeout: 250_000, maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH!, HOME: marker.dataDirectory, LANG: "C.UTF-8",
        GP_CLOUD_DISPOSABLE_FIXTURE: "1", GP_CLOUD_FIXTURE_DATABASE_URL: url.toString(),
        GP_CLOUD_FIXTURE_NODE: process.execPath } });
    const report = JSON.parse(stdout);
    expect(report.status).toBe("ISOLATED_CLOUD_API_COLD_BOOT_AND_RESTART_PASSED");
    expect(report.cycles).toHaveLength(2);
    expect(await snapshot()).toBe(before);
    expect(await seedCounts()).toEqual(initialSeeds);
    expect((await admin.query("SELECT count(*)::int AS n FROM platform_users")).rows[0].n).toBe(3);
    report.publicSchemaRelationAndColumnSnapshotUnchanged = true;
    report.knownSeedTableCountsUnchanged = true;
    report.postgresVersion = (await admin.query("SHOW server_version")).rows[0].server_version;
    report.targetPostgresExactVersionQualified = false;
    report.nativeDeliveryAcceptance = "NOT_CHECKED_CLOUD_ONLY";
    report.nodeVersion = process.version;
    const output = path.join(root, "generated-artifacts/cloud-api-cold-boot-report.json");
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
    console.log("CLOUD_API_COLD_BOOT_REPORT", JSON.stringify(report));
  } finally {
    await admin.end();
  }
});
