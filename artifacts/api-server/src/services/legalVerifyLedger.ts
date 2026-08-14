// ─── Verified Legal AI — verification run ledger ─────────────────────────────
//
// Best-effort, immutable audit trail for every verification run. Writes here
// MUST NEVER break the user response — recordRun swallows its own errors and
// logs them. The ledger is what makes a stochastic engine measurable: it stores
// enough (pinned config, retrieved grounding snapshot, raw pass-1/pass-2 JSON,
// reconciled verdict, hashes) to replay a run and diff it for stability.

import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { legalVerifyRunsTable } from "@workspace/db/schema";
import { eq, desc, inArray, and, isNull, isNotNull, sql, ilike, or } from "drizzle-orm";
import type { RunManifest } from "./legalVerifyEngine.js";
import { chainHeadOf } from "./legalVerifyBundle.js";

// Postgres advisory-lock key that serializes the cross-run transparency chain
// head. Any fixed 64-bit int works; this one is an arbitrary stable constant
// derived from "legal-verify chain" so it cannot collide with unrelated locks.
// NOTE: stored as a plain number (not BigInt) so it is embedded as a SQL
// literal — drizzle-orm's parameterization can coerce BigInt to a quoted
// string, which Postgres rejects for pg_advisory_xact_lock, silently skipping
// the lock and allowing concurrent inserts to fork the chain.
const CHAIN_HEAD_LOCK_KEY = 517201825; // 0x1ed6e7a1 decimal

// ── Hashing helpers ───────────────────────────────────────────────────────────
export function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** Stable JSON: sort object keys so a hash is invariant to key order. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc: Record<string, any>, k) => {
        acc[k] = sortKeys(value[k]);
        return acc;
      }, {});
  }
  return value;
}

// ── Write ─────────────────────────────────────────────────────────────────────
export interface RecordRunInput {
  manifest: RunManifest;
  /** When this run is a replay of a stored run, the original run id. */
  replayOf?: string | null;
  createdBy?: string | null;
}

/**
 * Persist a run. Returns the run id on success, null on failure. Never throws —
 * a ledger outage must not degrade the product.
 *
 * CONCURRENCY: the cross-run transparency chain head is bound HERE, inside a
 * transaction guarded by a Postgres advisory lock, so the "read the prior root →
 * insert the new run" sequence is atomic. Two runs racing can no longer both
 * observe the same prevRoot and fork the chain — the second waiter sees the
 * first's committed row and chains onto it, yielding a single linear (globally
 * append-only) chain. The bundle's Merkle `root` does NOT depend on prevRoot, so
 * only `prevRoot` / `chainedHead` are (re)computed here; the manifest's bundle is
 * updated in place so the audit returned to the caller matches what is stored.
 */
export async function recordRun(input: RecordRunInput): Promise<string | null> {
  const m = input.manifest;
  try {
    await db.transaction(async (tx) => {
      // Serialize concurrent chain extensions. pg_advisory_xact_lock is released
      // automatically when this transaction commits or rolls back, so a crash
      // mid-insert cannot wedge the lock.
      // sql.raw() embeds the key as a literal integer — no $N parameter binding —
      // so Postgres receives the literal bigint value regardless of how drizzle-orm
      // serializes numeric JS values in parameterized queries.
      await tx.execute(sql.raw(`SELECT pg_advisory_xact_lock(${CHAIN_HEAD_LOCK_KEY})`));

      let bundleRoot = m.bundle?.root ?? null;
      let bundlePrevRoot = m.bundle?.prevRoot ?? null;
      let bundleChainedHead = m.bundle?.chainedHead ?? null;

      // Re-bind the bundle to the CURRENT committed chain head, observed inside
      // the lock. Order by the monotonic serial id so the latest committed run
      // is unambiguous even if two rows share a createdAt timestamp.
      if (m.bundle) {
        const [head] = await tx
          .select({ bundleRoot: legalVerifyRunsTable.bundleRoot })
          .from(legalVerifyRunsTable)
          .where(isNotNull(legalVerifyRunsTable.bundleRoot))
          .orderBy(desc(legalVerifyRunsTable.id))
          .limit(1);
        const prevRoot = head?.bundleRoot ?? null;
        bundleRoot = m.bundle.root;
        bundlePrevRoot = prevRoot;
        bundleChainedHead = chainHeadOf(prevRoot, m.bundle.root);
        // Keep the in-memory manifest consistent with what we persist so the
        // audit surfaced to the user reflects the authoritative chain link.
        m.bundle.prevRoot = prevRoot;
        m.bundle.chainedHead = bundleChainedHead;
      }

      await tx.insert(legalVerifyRunsTable).values({
        runId: m.runId,
        source: m.source,
        replayOf: input.replayOf ?? null,
        question: m.question,
        jurisdiction: m.jurisdiction || null,
        inputHash: m.inputHash,
        engineVersion: m.engineVersion,
        modelId: m.modelId,
        draftPromptVersion: m.draftPromptVersion,
        verifyPromptVersion: m.verifyPromptVersion,
        draftTemperature: m.draftTemperature,
        verifyTemperature: m.verifyTemperature,
        retrievedPassages: m.retrievedPassages,
        groundingHash: m.groundingHash,
        passageCount: m.passageCount,
        rawDraft: m.rawDraft ?? null,
        rawVerify: m.rawVerify ?? null,
        verdict: m.verdict,
        rawConfidence: m.rawConfidence,
        confidence: m.confidence,
        calibrationApplied: m.calibrationApplied,
        citationCount: m.citationCount,
        groundedCitationCount: m.groundedCitationCount,
        groundedCitations: m.groundedCitations,
        outputHash: m.outputHash,
        bundleRoot,
        bundlePrevRoot,
        bundleChainedHead,
        // Stored as JSON text (not jsonb): the bundle's domain-separation prefixes
        // embed a NUL byte ("VCB-LEAF-v1\u0000") that Postgres jsonb rejects; the
        // escaped form survives losslessly through text and is JSON.parse'd on read.
        // m.bundle was just mutated with the authoritative prevRoot/chainedHead,
        // so the serialized JSON matches the bundle*Root columns above.
        bundle: m.bundle ? JSON.stringify(m.bundle) : null,
        latencyMs: m.latencyMs,
        createdBy: input.createdBy ?? null,
      });
    });
    return m.runId;
  } catch (err: any) {
    console.warn("[legal-verify] ledger write failed (non-fatal):", err?.message ?? err);
    return null;
  }
}

// ── Read ──────────────────────────────────────────────────────────────────────
export async function getRun(runId: string) {
  const [row] = await db
    .select()
    .from(legalVerifyRunsTable)
    .where(eq(legalVerifyRunsTable.runId, runId))
    .limit(1);
  return row ?? null;
}

/**
 * Most recent bundle root in the ledger (the cross-run transparency chain head).
 * The next run chains to this. Returns null when no prior run carries a root
 * (genesis run, or a fresh DB). Best-effort: a read failure returns null so the
 * chain degrades to genesis rather than breaking the user response.
 *
 * CONCURRENCY: this standalone read is only a TENTATIVE seed for building the
 * bundle object (the Merkle `root` does not depend on prevRoot). The AUTHORITATIVE
 * chain link is (re)bound atomically inside recordRun under a Postgres advisory
 * lock, so the persisted chain is globally serialized append-only and cannot fork
 * even when two runs race. The chain remains tamper-EVIDENT, not tamper-proof —
 * it detects history rewrites by a store owner with write access, it does not
 * prevent them.
 */
export async function getLatestBundleRoot(): Promise<string | null> {
  try {
    const [row] = await db
      .select({ bundleRoot: legalVerifyRunsTable.bundleRoot })
      .from(legalVerifyRunsTable)
      .where(isNotNull(legalVerifyRunsTable.bundleRoot))
      // Order by the serial id, NOT createdAt: recordRun binds the authoritative
      // chain link under the advisory lock using id DESC, so this tentative read
      // must use the same key to avoid timestamp-tie ambiguity (equal createdAt
      // values across a race could otherwise seed off a different "head").
      .orderBy(desc(legalVerifyRunsTable.id))
      .limit(1);
    return row?.bundleRoot ?? null;
  } catch (err: any) {
    console.warn("[legal-verify] bundle-root read failed (non-fatal):", err?.message ?? err);
    return null;
  }
}

/**
 * Fetch runs that carry a full persisted bundle, in CHRONOLOGICAL (oldest-first)
 * order — the order the cross-run transparency chain was written. This is the
 * source for the multi-run "audit pack": each row's bundle re-verifies offline
 * leaf-by-leaf, and consecutive roots are walked for contiguity. Returns at most
 * `limit` of the MOST RECENT runs, but ordered ascending so the chain reads
 * genesis→head. Rows written before full-bundle persistence (bundle is null) are
 * excluded — an audit pack only contains independently re-verifiable runs.
 */
export async function listRunsWithBundles(limit = 100) {
  const lim = Math.max(1, Math.min(limit, 500));
  // Take the newest `lim` rows that have a bundle, then reverse to ascending so
  // the exported pack reads in chain order (genesis first).
  const rows = await db
    .select({
      runId: legalVerifyRunsTable.runId,
      source: legalVerifyRunsTable.source,
      question: legalVerifyRunsTable.question,
      jurisdiction: legalVerifyRunsTable.jurisdiction,
      verdict: legalVerifyRunsTable.verdict,
      createdAt: legalVerifyRunsTable.createdAt,
      bundle: legalVerifyRunsTable.bundle,
    })
    .from(legalVerifyRunsTable)
    .where(isNotNull(legalVerifyRunsTable.bundle))
    // Serial id, NOT createdAt — id ascending IS the chain write order, so the
    // reversed pack reads genesis→head deterministically even when two runs share
    // a timestamp (aligns with recordRun's id-keyed authoritative chain bind).
    .orderBy(desc(legalVerifyRunsTable.id))
    .limit(lim);
  // bundle is stored as JSON text (see recordRun) — parse back to the object the
  // audit pack re-emits. A row whose stored bundle is unparseable is dropped
  // rather than poisoning the whole pack.
  return rows
    .reverse()
    .map((r) => {
      try {
        return { ...r, bundle: r.bundle ? JSON.parse(r.bundle) : null };
      } catch {
        return { ...r, bundle: null };
      }
    })
    .filter((r) => r.bundle !== null);
}

/** Batch-fetch full run rows by their opaque run ids (order not guaranteed). */
export async function getRunsByIds(runIds: string[]) {
  if (runIds.length === 0) return [];
  return db.select().from(legalVerifyRunsTable).where(inArray(legalVerifyRunsTable.runId, runIds));
}

/**
 * For each of the given original run ids, find its most recent replay run (a row
 * whose `replayOf` points at that original). Returns a Map keyed by the original
 * run id. This is the persisted replay linkage the run-ledger list reads to show
 * last-known stability without re-replaying.
 */
export async function getLatestReplaysByOriginal(runIds: string[]) {
  type ReplayRow = Awaited<ReturnType<typeof getRunsByIds>>[number];
  const map = new Map<string, ReplayRow>();
  if (runIds.length === 0) return map;
  const rows = await db
    .select()
    .from(legalVerifyRunsTable)
    .where(inArray(legalVerifyRunsTable.replayOf, runIds))
    .orderBy(desc(legalVerifyRunsTable.createdAt));
  for (const row of rows) {
    if (row.replayOf && !map.has(row.replayOf)) map.set(row.replayOf, row);
  }
  return map;
}

/**
 * List live (source="ai") ORIGINAL runs — i.e. runs that are not themselves a
 * replay (replayOf is null). These are the only runs eligible for automatic
 * re-replay: curated runs are deterministic by construction and replay rows are
 * not re-replayed (they descend from an original). Most recent first.
 */
export async function listReplayableOriginals(limit = 200) {
  const lim = Math.max(1, Math.min(limit, 500));
  return db
    .select({
      runId: legalVerifyRunsTable.runId,
      createdAt: legalVerifyRunsTable.createdAt,
    })
    .from(legalVerifyRunsTable)
    .where(and(eq(legalVerifyRunsTable.source, "ai"), isNull(legalVerifyRunsTable.replayOf)))
    .orderBy(desc(legalVerifyRunsTable.createdAt))
    .limit(lim);
}

export interface ListRunsFilter {
  limit?: number;
  /** Full-text search across question + jurisdiction (ILIKE) */
  q?: string;
  /** Filter by exact verdict value, e.g. "stable" | "unstable" | "conflict" */
  verdict?: string;
  /** Filter by exact source value, e.g. "live" | "curated" */
  source?: string;
}

export async function listRuns(opts: ListRunsFilter | number = 50) {
  const filter: ListRunsFilter = typeof opts === "number" ? { limit: opts } : opts;
  const lim = Math.max(1, Math.min(filter.limit ?? 50, 200));

  const conditions: ReturnType<typeof eq>[] = [];
  if (filter.q) {
    const pattern = `%${filter.q.replace(/[%_]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(legalVerifyRunsTable.question, pattern),
        ilike(legalVerifyRunsTable.jurisdiction, pattern),
      ) as ReturnType<typeof eq>,
    );
  }
  if (filter.verdict) conditions.push(eq(legalVerifyRunsTable.verdict, filter.verdict) as ReturnType<typeof eq>);
  if (filter.source)  conditions.push(eq(legalVerifyRunsTable.source, filter.source) as ReturnType<typeof eq>);

  const query = db
    .select({
      runId: legalVerifyRunsTable.runId,
      source: legalVerifyRunsTable.source,
      replayOf: legalVerifyRunsTable.replayOf,
      question: legalVerifyRunsTable.question,
      jurisdiction: legalVerifyRunsTable.jurisdiction,
      engineVersion: legalVerifyRunsTable.engineVersion,
      verdict: legalVerifyRunsTable.verdict,
      confidence: legalVerifyRunsTable.confidence,
      rawConfidence: legalVerifyRunsTable.rawConfidence,
      calibrationApplied: legalVerifyRunsTable.calibrationApplied,
      passageCount: legalVerifyRunsTable.passageCount,
      groundedCitationCount: legalVerifyRunsTable.groundedCitationCount,
      latencyMs: legalVerifyRunsTable.latencyMs,
      createdAt: legalVerifyRunsTable.createdAt,
    })
    .from(legalVerifyRunsTable);

  const withWhere = conditions.length
    ? query.where(conditions.length === 1 ? conditions[0] : and(...conditions))
    : query;

  return withWhere.orderBy(desc(legalVerifyRunsTable.createdAt)).limit(lim);
}
