import { pool } from "@workspace/db";
import { PCM4_AUTHORITY_DDL } from "../src/services/pcm4CodebookAuthority.js";
import { importPcm4LegacyHistory } from "../src/services/pcm4CodebookImport.js";

try {
  const actor = process.argv[2];
  if (!actor || process.argv.length !== 3) throw new Error("Usage: pnpm exec tsx scripts/import-pcm4-history.ts operator@example.com");
  await pool.query(PCM4_AUTHORITY_DDL);
  process.stdout.write(`${JSON.stringify(await importPcm4LegacyHistory(actor))}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "PCM4 import failed"}\n`);
  process.exitCode = 1;
} finally { await pool.end(); }
