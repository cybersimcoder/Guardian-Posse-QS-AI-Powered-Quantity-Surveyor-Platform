// Phase 5 — Snapshot history persisted in IndexedDB (browser-local, no server).
//
// Storage strategy:
//   • Database: `guardian-qs-verification` v1, object store `snapshots`
//     keyed by `key` (SHA-256 hex of canonical N-Quads from canonical.ts).
//   • Idempotent saves: re-uploading the same schedule produces the same
//     key → `saveSnapshot` upserts (no duplicate rows).
//   • FIFO eviction at MAX_SNAPSHOTS to bound storage growth. Browsers
//     give us ~100MB+ for IndexedDB; per-snapshot footprint is tiny
//     (~5-50KB JSON, no turtle stored in P5).
//   • Secondary index on `savedAt` for fast ordered listing.
//
// What we DON'T store (yet):
//   • The data turtle bytes — regenerable from raw activities. Phase 7
//     (audit PDF) will extend the schema with `reportTurtle` for
//     chain-of-custody. IndexedDB schema migrations are versioned.
import { openDB, type IDBPDatabase } from "idb";
import type { EngineDelta } from "./delta";
import type { RdfSnapshotMeta } from "./transform";

const DB_NAME = "guardian-qs-verification";
const DB_VERSION = 1;
const STORE = "snapshots";
const MAX_SNAPSHOTS = 50;

export interface SnapshotRecord {
  /** SHA-256 hex of canonical N-Quads — content-addressable. */
  key: string;
  /** Wall-clock save time. Updated on idempotent re-save so "most
   *  recently seen" ordering reflects when the user last touched it. */
  savedAt: number;
  meta: RdfSnapshotMeta;
  delta: EngineDelta;
  shaclTotalFindings: number;
  shaclConforms: boolean;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "key" });
          store.createIndex("savedAt", "savedAt");
        }
      },
    });
  }
  return dbPromise;
}

/** Test-only: close + drop the cached connection so deleteDatabase can
 *  proceed (it blocks while connections are open). */
export async function __resetHistoryForTests(): Promise<void> {
  if (dbPromise) {
    try { (await dbPromise).close(); } catch { /* no-op */ }
  }
  dbPromise = null;
}

/** Upsert a snapshot. `savedAt` is assigned by this function (Date.now)
 *  if not supplied — callers shouldn't be trusted to provide a stable
 *  wall clock. Returns the persisted record. After insert, evicts the
 *  oldest entries beyond MAX_SNAPSHOTS. */
export async function saveSnapshot(
  rec: Omit<SnapshotRecord, "savedAt"> & { savedAt?: number },
): Promise<SnapshotRecord> {
  const persisted: SnapshotRecord = { ...rec, savedAt: rec.savedAt ?? Date.now() };
  const db = await getDb();
  const tx = db.transaction(STORE, "readwrite");
  await tx.objectStore(STORE).put(persisted);
  await tx.done;
  await evictOldest();
  return persisted;
}

/** Return all snapshots ordered newest-first. */
export async function listSnapshots(): Promise<SnapshotRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex(STORE, "savedAt");
  return all.reverse();
}

export async function getSnapshot(key: string): Promise<SnapshotRecord | undefined> {
  const db = await getDb();
  return db.get(STORE, key);
}

export async function deleteSnapshot(key: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, key);
}

export async function clearHistory(): Promise<void> {
  const db = await getDb();
  await db.clear(STORE);
}

/** Internal — drop oldest entries beyond MAX_SNAPSHOTS. Stable
 *  tie-breaker: when savedAt is equal, the lexicographically smaller
 *  key is treated as "older" so eviction is deterministic. */
async function evictOldest(): Promise<void> {
  const db = await getDb();
  const count = await db.count(STORE);
  if (count <= MAX_SNAPSHOTS) return;
  const all = await db.getAllFromIndex(STORE, "savedAt");
  all.sort((a, b) => a.savedAt - b.savedAt || a.key.localeCompare(b.key));
  const toDelete = all.slice(0, count - MAX_SNAPSHOTS);
  const tx = db.transaction(STORE, "readwrite");
  for (const rec of toDelete) await tx.objectStore(STORE).delete(rec.key);
  await tx.done;
}

export const __MAX_SNAPSHOTS = MAX_SNAPSHOTS;
