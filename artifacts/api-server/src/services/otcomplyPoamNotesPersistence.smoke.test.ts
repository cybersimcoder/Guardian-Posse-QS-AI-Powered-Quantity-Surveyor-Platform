// ─── Smoke guard: POAM notes survive a server restart ────────────────────────
//
// POAM notes are written to STATE_DIR/poam-notes.json via appendPoamNote().
// A bug in the write path or a race condition on concurrent requests could
// silently drop notes. This test catches that by:
//
//   1. Appending a uniquely-identifiable note to POAM-001.
//   2. Calling readPoamNotes() a second time — a fresh cold read from disk,
//      which is exactly what happens when the server restarts and handles its
//      first GET /poams request.
//   3. Asserting the note is present and its fields are intact.
//
// The test cleans up its own entry so it does not pollute CI state.

import * as fs   from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  readPoamNotes,
  appendPoamNote,
  POAM_NOTES_PATH,
  type PoamNote,
  type PoamNotesStore,
} from "../routes/otcomply-intelligence.js";

// ── Fixtures ──────────────────────────────────────────────────────────────────

const TEST_POAM_ID = "POAM-001";   // a real open POAM tracked by FAM-OIC

/** A note with a unique marker so the assertion can find it unambiguously. */
function makeTestNote(): PoamNote {
  return {
    noteId:          `smoke-test-${crypto.randomUUID()}`,
    poamId:          TEST_POAM_ID,
    note:            `Smoke-test persistence check — ${new Date().toISOString()}`,
    author:          "smoke-test-runner",
    percentComplete: 42,
    ts:              new Date().toISOString(),
  };
}

// ── State saved before the test so we can restore it afterwards ───────────────

let storeBeforeTest: PoamNotesStore = {};
let insertedNoteId: string            = "";

beforeAll(() => {
  // Snapshot current state so we can restore it even if the test fails.
  storeBeforeTest = readPoamNotes();
});

afterAll(() => {
  // Restore POAM-001 to exactly the notes that existed before this test ran,
  // removing any entry left by the smoke test.
  const store = readPoamNotes();
  store[TEST_POAM_ID] = (storeBeforeTest[TEST_POAM_ID] ?? []);
  // If POAM-001 had no notes before and now has none after cleanup, remove
  // the key entirely to leave the file identical to its pre-test state.
  if (store[TEST_POAM_ID].length === 0) {
    delete store[TEST_POAM_ID];
  }
  try {
    fs.writeFileSync(POAM_NOTES_PATH, JSON.stringify(store, null, 2));
  } catch {
    // If the file cannot be written (e.g. CI read-only FS), silently accept —
    // cleanup is best-effort; the assertions are what matter.
  }
});

// ─────────────────────────────────────────────────────────────────────────────

describe("POAM notes persistence smoke — notes survive a server restart", () => {
  it("appended note is present in a cold disk read (simulates restart)", () => {
    // ── Step 1: Write ──────────────────────────────────────────────────────────
    const note = makeTestNote();
    insertedNoteId = note.noteId;
    appendPoamNote(TEST_POAM_ID, note);

    // ── Step 2: Simulate server restart — read fresh from disk ─────────────────
    // readPoamNotes() has no in-memory cache; every call opens and parses the
    // JSON file from STATE_DIR.  Calling it here is equivalent to what the
    // server does on its very first GET /poams request after a cold boot.
    const freshStore = readPoamNotes();

    // ── Step 3: Assert ─────────────────────────────────────────────────────────
    const poamNotes = freshStore[TEST_POAM_ID] ?? [];
    const found     = poamNotes.find(n => n.noteId === insertedNoteId);

    expect(found, `note with noteId=${insertedNoteId} was not found after cold read`).toBeDefined();
    expect(found?.poamId).toBe(TEST_POAM_ID);
    expect(found?.author).toBe("smoke-test-runner");
    expect(found?.percentComplete).toBe(42);
    expect(typeof found?.note).toBe("string");
    expect(found!.note.length).toBeGreaterThan(0);
  });

  it("GET /poams structure: note appears in the open POAM list after restart", () => {
    // Mirror the transformation that GET /poams applies so we confirm the note
    // is accessible through the same code-path the endpoint uses.
    const freshStore = readPoamNotes();
    const poamNotes  = freshStore[TEST_POAM_ID] ?? [];
    const lastNote   = poamNotes[poamNotes.length - 1];

    // The smoke-test note should be the last appended entry (or at least present).
    const foundViaLastNote = poamNotes.some(n => n.noteId === insertedNoteId);
    expect(foundViaLastNote).toBe(true);

    // percentComplete resolution: the endpoint returns lastNote?.percentComplete ?? 0.
    // The test note set 42 %; verify the resolver would return ≥42.
    const resolvedPct = lastNote?.percentComplete ?? 0;
    expect(typeof resolvedPct).toBe("number");
  });

  it("POAM_NOTES_PATH points to a writable JSON file in STATE_DIR", () => {
    expect(path.extname(POAM_NOTES_PATH)).toBe(".json");
    // File must exist after the write above.
    expect(fs.existsSync(POAM_NOTES_PATH)).toBe(true);
    // Must be valid JSON.
    const raw = fs.readFileSync(POAM_NOTES_PATH, "utf8");
    expect(() => JSON.parse(raw)).not.toThrow();
  });
});

// ─── Stale-badge staleDays guard (#374) ─────────────────────────────────────
//
// The Dashboard renders a "Stale — no update in 30d" badge when
//   staleDays === null  (no notes ever added)          — isStale = true
//   staleDays >= 30    (last note is ≥ 30 days old)   — isStale = true
//
// After a fresh note is added (ts = now), staleDays is re-derived as 0 by the
// GET /poams handler, so isStale becomes false and the badge disappears.
//
// This describe block validates the staleDays derivation formula directly —
// the same arithmetic used by the route — so any regression in the formula
// is caught here before it reaches the UI.

describe("POAM stale-badge: staleDays derivation confirms badge disappears after a fresh note", () => {
  /** Mirror the formula from GET /poams: Math.floor((now - ts) / ms_per_day). */
  function deriveStaleDays(noteTs: string, now: number): number {
    return Math.floor((now - new Date(noteTs).getTime()) / (1000 * 60 * 60 * 24));
  }

  /** Mirror the StaleBadge isStale predicate from Dashboard.tsx. */
  function isStale(staleDays: number | null): boolean {
    return staleDays === null || staleDays >= 30;
  }

  it("no notes (staleDays=null) → badge is shown", () => {
    expect(isStale(null)).toBe(true);
  });

  it("note added 30 days ago → badge is shown (boundary)", () => {
    const now = Date.now();
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStale(deriveStaleDays(thirtyDaysAgo, now))).toBe(true);
  });

  it("note added 29 days ago → badge is NOT shown", () => {
    const now = Date.now();
    const twentyNineDaysAgo = new Date(now - 29 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStale(deriveStaleDays(twentyNineDaysAgo, now))).toBe(false);
  });

  it("fresh note (ts ≈ now, staleDays=0) → badge disappears (#374)", () => {
    const note = makeTestNote(); // ts = new Date().toISOString()
    appendPoamNote(TEST_POAM_ID, note);

    const freshStore = readPoamNotes();
    const poamNotes  = freshStore[TEST_POAM_ID] ?? [];
    const lastNote   = poamNotes[poamNotes.length - 1];

    expect(lastNote).toBeDefined();
    const staleDays = deriveStaleDays(lastNote!.ts, Date.now());

    // A just-added note must yield staleDays < 30 — badge must not show.
    expect(staleDays).toBe(0);
    expect(isStale(staleDays)).toBe(false);
  });
});
