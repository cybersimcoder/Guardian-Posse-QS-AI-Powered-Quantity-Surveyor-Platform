// ─────────────────────────────────────────────────────────────────────────────
//  legalVerifyStabilityScheduler.ts — keep stability badges fresh automatically.
//
//  Task #12 added a one-click admin "Replay stale runs" action. This scheduler
//  removes the human click: on a cadence (default nightly) it calls the SAME
//  replayStaleRuns service the endpoint uses, so drifting runs surface on their
//  own with zero human action.
//
//  Design choices (deliberate, easy to audit):
//
//  • No second copy of the logic. The selection + performReplay loop lives in
//    services/legalVerifyReplay.ts; this file just drives it on a timer. The
//    human-clicked path and the cron path are byte-for-byte identical work.
//
//  • Configurable cadence + threshold + batch cap, all via env so an operator
//    can tune without a code change:
//      LEGAL_VERIFY_STABILITY_INTERVAL_HOURS  — how often the job ticks (cadence)
//      LEGAL_VERIFY_STABILITY_THRESHOLD_HOURS — a run is stale past this age
//      LEGAL_VERIFY_STABILITY_MAX_BATCH       — per-tick cap on live-model calls
//    The batch cap is clamped by replayStaleRuns to STALE_REPLAY_MAX_BATCH so the
//    job can never flood the live model regardless of env.
//
//  • Safe to run repeatedly. replayStaleRuns re-evaluates staleness each tick,
//    so a run just replayed drops out until it ages past the threshold again.
//    Curated rows and replay rows are never candidates (enforced upstream).
//
//  • Single-flight. An in-progress tick blocks a new one — a slow batch of live
//    replays must never overlap with the next scheduled tick.
//
//  • Off when the model is off. If Gemini isn't configured replayStaleRuns
//    throws; we catch, log, and try again next tick instead of crashing.

import { replayStaleRuns, STALE_REPLAY_DEFAULT_HOURS, STALE_REPLAY_MAX_BATCH } from "./legalVerifyReplay.js";

function envHours(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

function envBatch(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : fallback;
}

// Cadence: how often the job runs. Default daily.
const INTERVAL_HOURS = envHours("LEGAL_VERIFY_STABILITY_INTERVAL_HOURS", 24);
const TICK_INTERVAL_MS = INTERVAL_HOURS * 60 * 60 * 1000;
// Staleness threshold passed to replayStaleRuns.
const THRESHOLD_HOURS = envHours("LEGAL_VERIFY_STABILITY_THRESHOLD_HOURS", STALE_REPLAY_DEFAULT_HOURS);
// Per-tick cap (clamped again inside replayStaleRuns).
const MAX_BATCH = envBatch("LEGAL_VERIFY_STABILITY_MAX_BATCH", STALE_REPLAY_MAX_BATCH);
// First tick a few minutes after boot so a freshly-deployed server settles
// (Stripe/migrations/seeds finish) before we start spending live-model calls.
const FIRST_TICK_DELAY_MS = 5 * 60_000;

let tickTimer: NodeJS.Timeout | null = null;
let tickInflight = false;

export type StabilityTickResult =
  | { ran: true; replayed: number; newlyUnstable: number; staleFound: number; scanned: number; failed: number; skippedDueToCap: number }
  | { ran: false; reason: "inflight" | "error"; error?: string };

async function runOnce(): Promise<StabilityTickResult> {
  if (tickInflight) return { ran: false, reason: "inflight" };
  tickInflight = true;
  try {
    const outcome = await replayStaleRuns({ thresholdHours: THRESHOLD_HOURS, maxBatch: MAX_BATCH });
    // Log every tick (even idle) so an operator can tell "alive and idle" from
    // "dead." Surfaces exactly what the task asks: how many replayed + how many
    // newly flagged unstable.
    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "legal-verify.stability.tick",
      thresholdHours: outcome.thresholdHours, scanned: outcome.scanned,
      staleFound: outcome.staleFound, replayed: outcome.replayed,
      failed: outcome.failed, skippedDueToCap: outcome.skippedDueToCap,
      newlyUnstable: outcome.newlyUnstable,
    }));
    return {
      ran: true,
      replayed: outcome.replayed,
      newlyUnstable: outcome.newlyUnstable,
      staleFound: outcome.staleFound,
      scanned: outcome.scanned,
      failed: outcome.failed,
      skippedDueToCap: outcome.skippedDueToCap,
    };
  } catch (err: any) {
    // Most commonly: live model unavailable. Don't crash — retry next tick.
    console.warn("[legal-verify-stability] tick skipped:", err?.message ?? err);
    return { ran: false, reason: "error", error: err?.message ?? String(err) };
  } finally {
    tickInflight = false;
  }
}

/** Manual trigger (e.g. for a test or an admin debug hook). */
export async function triggerStabilityTick(): Promise<StabilityTickResult> {
  return runOnce();
}

import { backgroundInterval, backgroundTimeout } from "../lib/applicationLifecycle.js";
let firstTickTimer: ReturnType<typeof setTimeout> | null = null;
export function startLegalVerifyStabilityScheduler(): void {
  if (tickTimer) return;
  console.info(
    `[legal-verify-stability] started — every ${INTERVAL_HOURS}h, ` +
    `threshold=${THRESHOLD_HOURS}h, maxBatch=${MAX_BATCH} (cap ${STALE_REPLAY_MAX_BATCH})`,
  );
  firstTickTimer = backgroundTimeout(() => {
    return runOnce().catch((err) => console.warn("[legal-verify-stability] first tick failed:", err));
  }, FIRST_TICK_DELAY_MS);
  tickTimer = backgroundInterval(() => {
    return runOnce().catch((err) => console.warn("[legal-verify-stability] tick failed:", err));
  }, TICK_INTERVAL_MS);
}

export function stopLegalVerifyStabilityScheduler(): void {
  if (firstTickTimer) { clearTimeout(firstTickTimer); firstTickTimer = null; }
  if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
}
