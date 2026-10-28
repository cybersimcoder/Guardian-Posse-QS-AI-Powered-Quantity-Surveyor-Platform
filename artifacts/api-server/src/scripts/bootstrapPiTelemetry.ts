import { pool } from "@workspace/db";
import { ensurePiTelemetrySchema, PI_TELEMETRY_SCHEMA_CHECK_SQL } from "../lib/piTelemetrySchema.js";

async function main() {
  const mode = process.argv.slice(2);
  if (mode.length !== 1 || !["--check", "--apply"].includes(mode[0])) {
    throw new Error("usage: bootstrapPiTelemetry.ts --check | --apply");
  }
  if (mode[0] === "--apply") await ensurePiTelemetrySchema();
  const { rows } = await pool.query(PI_TELEMETRY_SCHEMA_CHECK_SQL);
  const ready = Object.values(rows[0]).every(value => value === true);
  console.log(JSON.stringify({
    schemaReady: ready, checks: rows[0],
    enrollmentRestored: false, physicalPiVerified: false,
  }, null, 2));
  if (!ready) process.exitCode = 2;
}
main().catch(error => {
  console.error(JSON.stringify({ schemaReady: false, errorCode: error.code ?? "bootstrap_failed" }));
  process.exitCode = 1;
}).finally(() => pool.end());
