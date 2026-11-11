import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pool } from "@workspace/db";

export type Pcm4Document = { schema: string; updatedAt: string; records: unknown[] };
export type Pcm4AuthorityState = { registry: Pcm4Document; acceptance: Pcm4Document };
type Context = { state: Pcm4AuthorityState; importReceipt: unknown };
const transactions = new AsyncLocalStorage<Context>();

export const PCM4_AUTHORITY_DDL = `
CREATE TABLE IF NOT EXISTS pcm4_codebook_authorities (
 scope_key TEXT PRIMARY KEY, revision BIGINT NOT NULL DEFAULT 0,
 state JSONB NOT NULL, state_preimage TEXT NOT NULL,
 legacy_import JSONB, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pcm4_codebook_authority_events (
 scope_key TEXT NOT NULL REFERENCES pcm4_codebook_authorities(scope_key),
 revision BIGINT NOT NULL, action TEXT NOT NULL,
 before_hash TEXT NOT NULL, after_hash TEXT NOT NULL,
 snapshot JSONB NOT NULL, snapshot_preimage TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(scope_key, revision)
);`;

export function pcm4AuthorityScope(): string {
  const scope = process.env.PCM4_AUTHORITY_SCOPE?.trim() || "installation";
  if (!/^[a-zA-Z0-9._:-]{1,160}$/.test(scope)) throw new Error("Invalid PCM4 authority scope");
  return scope;
}

export function legacyPcm4Paths(): { registry: string; acceptance: string } {
  const root = path.resolve(process.cwd(), "../..", ".nucleus");
  return {
    registry: path.resolve(process.env.PCM4_CODEBOOK_REGISTRY_PATH ?? path.join(root, "pcm4-codebook-registry.json")),
    acceptance: path.resolve(process.env.PCM4_CODEBOOK_ACCEPTANCE_PATH ?? path.join(root, "pcm4-codebook-acceptance.json")),
  };
}

export function emptyPcm4Authority(): Pcm4AuthorityState {
  return {
    registry: { schema: "pcm4-codebook-registry-v1", updatedAt: new Date(0).toISOString(), records: [] },
    acceptance: { schema: "pcm4-codebook-acceptance-registry-v1", updatedAt: new Date(0).toISOString(), records: [] },
  };
}

export function authorityDocument<T>(kind: keyof Pcm4AuthorityState): T {
  const context = transactions.getStore();
  if (!context) throw new Error("PCM4 lifecycle requires a shared authority transaction");
  return context.state[kind] as T;
}

export function setAuthorityDocument(kind: keyof Pcm4AuthorityState, value: Pcm4Document): void {
  const context = transactions.getStore();
  if (!context) throw new Error("PCM4 lifecycle requires a shared authority transaction");
  context.state[kind] = structuredClone(value);
}

export function setPcm4ImportReceipt(receipt: unknown): void {
  const context = transactions.getStore();
  if (!context) throw new Error("PCM4 import requires a shared authority transaction");
  if (context.importReceipt) throw new Error("PCM4 legacy history has already been imported");
  context.importReceipt = receipt;
}

function hash(value: unknown): string {
  const sorted = (input: unknown): unknown => Array.isArray(input) ? input.map(sorted)
    : input && typeof input === "object" ? Object.fromEntries(
      Object.entries(input).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => [key, sorted(entry)]),
    ) : input;
  return crypto.createHash("sha256").update(JSON.stringify(sorted(value))).digest("hex");
}

/** All readers and writers share this boundary; there is no file/DB fallback. */
export async function withPcm4Authority<T>(
  action: string, operation: () => T | Promise<T>, importing = false,
): Promise<T> {
  if (transactions.getStore()) return operation();
  const scope = pcm4AuthorityScope();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '15s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`pcm4:${scope}`]);
    const found = await client.query(
      "SELECT state, state_preimage, revision, legacy_import FROM pcm4_codebook_authorities WHERE scope_key=$1 FOR UPDATE", [scope],
    );
    const row = found.rows[0];
    if (!importing && !row?.legacy_import) {
      for (const file of Object.values(legacyPcm4Paths())) {
        if (fs.existsSync(file)) {
          const document = JSON.parse(fs.readFileSync(file, "utf8"));
          if (!Array.isArray(document.records) || document.records.length) {
            throw new Error("Existing PCM4 file history requires explicit validated import; files remain unchanged");
          }
        }
      }
    }
    const retainedState = row ? JSON.parse(row.state_preimage) : emptyPcm4Authority();
    if (row && hash(retainedState) !== hash(row.state)) throw new Error("PCM4 retained preimage differs from queryable state");
    const context: Context = { state: retainedState, importReceipt: row?.legacy_import ?? null };
    if (context.state.registry?.schema !== "pcm4-codebook-registry-v1" ||
        context.state.acceptance?.schema !== "pcm4-codebook-acceptance-registry-v1" ||
        !Array.isArray(context.state.registry.records) || !Array.isArray(context.state.acceptance.records)) {
      throw new Error("PCM4 shared authority has an invalid schema");
    }
    const before = structuredClone(context.state);
    const beforeHash = hash(before);
    const result = await transactions.run(context, operation);
    const afterHash = hash(context.state);
    if (!row) {
      await client.query("INSERT INTO pcm4_codebook_authorities(scope_key,state,state_preimage) VALUES($1,$2::text::jsonb,$2::text)",
        [scope, JSON.stringify(before)]);
    }
    if (afterHash !== beforeHash || importing) {
      const revision = BigInt(row?.revision ?? 0) + 1n;
      await client.query(
        "UPDATE pcm4_codebook_authorities SET state=$2::text::jsonb, state_preimage=$2::text, revision=$3, legacy_import=$4::jsonb, updated_at=now() WHERE scope_key=$1",
        [scope, JSON.stringify(context.state), revision.toString(), JSON.stringify(context.importReceipt)],
      );
      await client.query(
        "INSERT INTO pcm4_codebook_authority_events(scope_key,revision,action,before_hash,after_hash,snapshot,snapshot_preimage) VALUES($1,$2,$3,$4,$5,$6::text::jsonb,$6::text)",
        [scope, revision.toString(), action, beforeHash, afterHash, JSON.stringify(context.state)],
      );
    }
    await client.query("COMMIT");
    return structuredClone(result);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
