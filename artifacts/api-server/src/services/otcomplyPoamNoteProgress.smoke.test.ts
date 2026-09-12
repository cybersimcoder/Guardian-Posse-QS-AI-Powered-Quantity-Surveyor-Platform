// ─── Smoke test: POAM note form updates progress bar without page reload ────────
//
// Validates the contract that the Dashboard's React Query pattern relies on:
//
//   1. POST /poams/:id/notes  { note, author, percentComplete: N }
//   2. Immediately GET /poams  (same in-process server, no restart)
//   3. The POAM's percentComplete in /poams equals N
//   4. The new note text appears in the POAM's notes array
//
// This is the server-side proof that calling
//   queryClient.invalidateQueries({ queryKey: ['otcomply-posture'] })
// in the Dashboard's onSaved callback is sufficient to update the progress bar
// once the live POAM payload is refetched — because /poams recomputes
// percentComplete from the notes store on every
// request.  No page reload is required.

import { describe, it, expect, afterAll } from "vitest";
import express from "express";
import * as http from "node:http";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";
import type { AddressInfo } from "node:net";
import otcomplyRouter, { OPEN_POAMS } from "../routes/otcomply-intelligence.js";
import { generateToken }              from "../middleware/security.js";

// ── Skip cleanly when SESSION_SECRET is absent (e.g. stripped CI env) ─────────

const HAS_SESSION_SECRET = Boolean(process.env.SESSION_SECRET);

// ── Paths / constants ─────────────────────────────────────────────────────────

const POAM_NOTES_PATH = path.join(
  os.homedir(), ".local", "state", "otcomply-intelligence", "poam-notes.json",
);
const TEST_POAM_ID   = OPEN_POAMS[0].id;          // "POAM-001"
const BASE_PCT       = 65;
const HIGHER_PCT     = Math.min(BASE_PCT + 10, 100);
const NOTE_MARKER    = `__smoke_progress_bar_${Date.now()}__`;
const TEST_AUTHOR    = "smoke-test@guardian-posse.example";

// ── Minimal Express harness ───────────────────────────────────────────────────

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/otcomply/intelligence", otcomplyRouter);
  return app;
}

async function withServer<T>(
  fn: (base: string, token: string) => Promise<T>,
): Promise<T> {
  const server = http.createServer(makeApp());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const token = generateToken("admin@guardian-posse.example", true);
  try {
    return await fn(`http://127.0.0.1:${port}`, token);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ── Cleanup: prune any notes written by this test run ─────────────────────────

const addedNoteIds: string[] = [];

afterAll(() => {
  if (addedNoteIds.length === 0) return;
  try {
    const raw   = fs.readFileSync(POAM_NOTES_PATH, "utf8");
    const store = JSON.parse(raw) as Record<string, Array<{ noteId: string }>>;
    if (store[TEST_POAM_ID]) {
      store[TEST_POAM_ID] = store[TEST_POAM_ID].filter(
        (n) => !addedNoteIds.includes(n.noteId),
      );
      if (store[TEST_POAM_ID].length === 0) delete store[TEST_POAM_ID];
    }
    fs.writeFileSync(POAM_NOTES_PATH, JSON.stringify(store, null, 2));
  } catch {
    // best-effort; file may not exist if the test failed before the first write
  }
});

// ── Suite ─────────────────────────────────────────────────────────────────────

describe.skipIf(!HAS_SESSION_SECRET)(
  "POAM note form — progress bar updates without page reload",
  () => {
    // ── Test 1: single note ─────────────────────────────────────────────────

    it(
      "POST a note then GET /poams reflects the new percentComplete immediately",
      async () => {
        await withServer(async (base, token) => {
          // ── Step 1: submit a remediation note ──────────────────────────────
          const postRes = await fetch(
            `${base}/otcomply/intelligence/poams/${TEST_POAM_ID}/notes`,
            {
              method:  "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization:  `Bearer ${token}`,
              },
              body: JSON.stringify({
                note:            `${NOTE_MARKER}__first`,
                author:          TEST_AUTHOR,
                percentComplete: BASE_PCT,
              }),
            },
          );

          expect(postRes.status, "POST /notes should return 201").toBe(201);

          const postBody = await postRes.json() as {
            ok:   boolean;
            note: { noteId: string; percentComplete: number };
          };
          expect(postBody.ok).toBe(true);
          expect(postBody.note.percentComplete).toBe(BASE_PCT);
          addedNoteIds.push(postBody.note.noteId);

          // ── Step 2: fetch POAM posture on the same server — no navigation ──
          const postureRes = await fetch(
            `${base}/otcomply/intelligence/poams`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          expect(postureRes.status, "GET /poams should return 200").toBe(200);

          const posture = await postureRes.json() as {
            ok:   boolean;
            open: Array<{
              id:              string;
              percentComplete: number;
              staleDays:       number | null;
              notes:           Array<{ noteId: string; note: string }>;
            }>;
          };
          expect(posture.ok).toBe(true);

          // ── Step 3: progress bar value matches what was just submitted ──────
          const updatedPoam = posture.open.find(
            (p) => p.id === TEST_POAM_ID,
          );
          expect(
            updatedPoam,
            `POAM ${TEST_POAM_ID} must appear in the /posture open list`,
          ).toBeDefined();

          expect(
            updatedPoam!.percentComplete,
            "percentComplete in /posture must equal the just-submitted value " +
            "(confirms the progress bar updates without a page reload)",
          ).toBe(BASE_PCT);

          // ── Step 4: note text is visible in the notes list ──────────────────
          const matchingNote = updatedPoam!.notes.find(
            (n) => n.note === `${NOTE_MARKER}__first`,
          );
          expect(
            matchingNote,
            "The submitted note text must appear in the POAM's notes list " +
            "(new note visible without a page reload)",
          ).toBeDefined();

          // ── Step 5: stale badge disappears after a fresh note (#374) ─────────
          // staleDays is derived from the last note's timestamp.  A just-added
          // note yields staleDays=0, which is below the 30-day threshold, so
          // the "Stale — no update in 30d" badge on the Dashboard must not show.
          expect(
            updatedPoam!.staleDays,
            "staleDays must be 0 immediately after a fresh note is posted " +
            "(confirms the stale badge disappears without a page reload)",
          ).toBe(0);
        });
      },
    );

    // ── Test 2: second note overwrites the bar reading ──────────────────────

    it(
      "a second note with a higher percentComplete replaces the bar reading in /poams",
      async () => {
        await withServer(async (base, token) => {
          // Post the lower-percent note first
          const firstRes = await fetch(
            `${base}/otcomply/intelligence/poams/${TEST_POAM_ID}/notes`,
            {
              method:  "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization:  `Bearer ${token}`,
              },
              body: JSON.stringify({
                note:            `${NOTE_MARKER}__lower`,
                author:          TEST_AUTHOR,
                percentComplete: BASE_PCT,
              }),
            },
          );
          const firstBody = await firstRes.json() as {
            ok:   boolean;
            note: { noteId: string };
          };
          expect(firstBody.ok).toBe(true);
          addedNoteIds.push(firstBody.note.noteId);

          // Post the higher-percent note immediately after
          const secondRes = await fetch(
            `${base}/otcomply/intelligence/poams/${TEST_POAM_ID}/notes`,
            {
              method:  "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization:  `Bearer ${token}`,
              },
              body: JSON.stringify({
                note:            `${NOTE_MARKER}__higher`,
                author:          TEST_AUTHOR,
                percentComplete: HIGHER_PCT,
              }),
            },
          );
          const secondBody = await secondRes.json() as {
            ok:   boolean;
            note: { noteId: string };
          };
          expect(secondBody.ok).toBe(true);
          addedNoteIds.push(secondBody.note.noteId);

          // Posture must show the LATEST note's percentComplete
          const postureRes = await fetch(
            `${base}/otcomply/intelligence/poams`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          const posture = await postureRes.json() as {
            ok:   boolean;
            open: Array<{ id: string; percentComplete: number }>;
          };
          expect(posture.ok).toBe(true);

          const updatedPoam = posture.open.find(
            (p) => p.id === TEST_POAM_ID,
          );
          expect(
            updatedPoam!.percentComplete,
            "progress bar must reflect the most-recent note's percentComplete, not the earlier one",
          ).toBe(HIGHER_PCT);
        });
      },
    );
  },
);
