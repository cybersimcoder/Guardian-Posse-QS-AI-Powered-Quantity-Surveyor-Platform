// ─── Verified Legal AI — replay service ──────────────────────────────────────
//
// Shared replay logic used by BOTH the admin endpoints (single-run +
// batch "replay stale") and the background stability scheduler. Centralising
// this here means the human-clicked path and the automatic cron path run the
// EXACT same code — there is no second copy of the stale-selection or the
// performReplay diff logic to drift out of sync.
//
//   • performReplay   — re-run one stored live run under its OWN pinned config,
//                       persist the replay linked to the original, and compute
//                       the structured stability diff via the pure contract
//                       functions.
//   • replayStaleRuns — select every STALE live original (never replayed, or
//                       whose latest replay is older than the threshold), then
//                       performReplay each one up to a per-invocation batch cap.
//                       Curated runs and replay rows are never candidates.

import { isGeminiConfigured } from "../lib/geminiClient.js";
import { runGemini, computeInputHash } from "./legalVerifyEngine.js";
import {
  recordRun,
  getRun,
  getRunsByIds,
  getLatestReplaysByOriginal,
  listReplayableOriginals,
} from "./legalVerifyLedger.js";
import { computeReplayDiff, isReplayStable, explainReplayDiff } from "./legalVerifyContract.js";

// Defaults shared by the endpoint and the scheduler so both honour the same
// guardrails. The batch cap exists so a single invocation never floods the
// live model with replays.
export const STALE_REPLAY_DEFAULT_HOURS = 24;
export const STALE_REPLAY_MAX_BATCH = 10; // cap model calls per invocation

// Re-run a stored live run under its OWN pinned config (model id + pass
// temperatures), persist the replay linked to the original, and compute the
// structured stability diff using the same pure contract functions everywhere.
// Shared by the single-run replay endpoint and the batch "replay stale" action.
export async function performReplay(
  original: NonNullable<Awaited<ReturnType<typeof getRun>>>,
  userId: string | null,
) {
  const { result, manifest } = await runGemini(original.question, original.jurisdiction ?? "", {
    modelId: original.modelId,
    draftTemperature: original.draftTemperature,
    verifyTemperature: original.verifyTemperature,
  });
  const replayRunId = await recordRun({
    manifest,
    replayOf: original.runId,
    createdBy: userId,
  });

  // Recompute the identity hash from the ORIGINAL's STORED config — never from
  // the current module defaults — so the match reflects the run as recorded and
  // is immune to default drift between the original run and this replay.
  const inputHashMatch =
    original.inputHash ===
    computeInputHash(original.question, original.jurisdiction ?? "", {
      engineVersion: original.engineVersion,
      modelId: original.modelId,
      draftPromptVersion: original.draftPromptVersion,
      verifyPromptVersion: original.verifyPromptVersion,
      draftTemperature: original.draftTemperature,
      verifyTemperature: original.verifyTemperature,
    });
  const diff = computeReplayDiff(
    {
      verdict: original.verdict,
      confidence: Number(original.confidence),
      groundedCitations: original.groundedCitations,
      groundedCitationCount: Number(original.groundedCitationCount ?? 0),
      engineVersion: original.engineVersion,
      modelId: original.modelId,
      draftTemperature: original.draftTemperature,
      verifyTemperature: original.verifyTemperature,
      draftPromptVersion: original.draftPromptVersion,
      verifyPromptVersion: original.verifyPromptVersion,
      groundingHash: original.groundingHash ?? null,
      outputHash: original.outputHash,
    },
    {
      verdict: result.verdict,
      confidence: manifest.confidence,
      groundedCitations: manifest.groundedCitations,
      groundedCitationCount: manifest.groundedCitationCount,
      engineVersion: manifest.engineVersion,
      modelId: manifest.modelId,
      draftTemperature: manifest.draftTemperature,
      verifyTemperature: manifest.verifyTemperature,
      groundingHash: manifest.groundingHash ?? null,
      outputHash: manifest.outputHash,
    },
    inputHashMatch,
  );
  const stable = isReplayStable(diff);
  const explanation = explainReplayDiff(diff);
  return { result, manifest, replayRunId, diff, stable, explanation };
}

export interface StaleReplayItemResult {
  runId: string;
  question: string;
  stable: boolean | null;
  primaryReason: string | null;
  replayRunId: string | null;
  persisted: boolean;
  error: string | null;
}

export interface StaleReplayOutcome {
  thresholdHours: number;
  scanned: number;
  staleFound: number;
  replayed: number;
  failed: number;
  skippedDueToCap: number;
  newlyUnstable: number;
  results: StaleReplayItemResult[];
}

export interface ReplayStaleOptions {
  /** Runs whose latest replay is older than this are stale. Default 24h. */
  thresholdHours?: number;
  /** Per-invocation cap on live-model replays. Clamped to STALE_REPLAY_MAX_BATCH. */
  maxBatch?: number;
  /** Recorded as the replay's creator (admin id for the endpoint, null for cron). */
  userId?: string | null;
}

/**
 * Select every STALE live original run and replay up to a batch cap. A run is
 * stale when it has never been replayed, or when its most recent replay is
 * older than the threshold. Curated runs and replay rows are skipped (only
 * original source="ai" runs are candidates — enforced by listReplayableOriginals).
 * The replays are persisted, so the next /runs list reflects updated stability.
 *
 * Safe to call repeatedly: each invocation re-evaluates staleness, so a run
 * just replayed drops out of the candidate set until it ages past the
 * threshold again. Throws only if the live model is unavailable; a single
 * failing replay never aborts the batch.
 */
export async function replayStaleRuns(opts: ReplayStaleOptions = {}): Promise<StaleReplayOutcome> {
  if (!isGeminiConfigured()) {
    throw new Error("Live model unavailable; cannot replay.");
  }

  const rawHours = Number(opts.thresholdHours);
  const thresholdHours = Number.isFinite(rawHours) && rawHours >= 0 ? rawHours : STALE_REPLAY_DEFAULT_HOURS;
  const thresholdMs = thresholdHours * 60 * 60 * 1000;

  const rawMax = Number(opts.maxBatch);
  const maxBatch =
    Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(Math.floor(rawMax), STALE_REPLAY_MAX_BATCH) : STALE_REPLAY_MAX_BATCH;

  const userId = opts.userId ?? null;

  // Candidate set: all live original runs. Then keep only the stale ones.
  const originals = await listReplayableOriginals();
  const latestReplays = await getLatestReplaysByOriginal(originals.map((o) => o.runId));
  const now = Date.now();
  const stale = originals.filter((o) => {
    const latest = latestReplays.get(o.runId);
    if (!latest) return true; // never replayed
    const replayedAt = latest.createdAt ? new Date(latest.createdAt).getTime() : 0;
    return now - replayedAt > thresholdMs;
  });

  const batch = stale.slice(0, maxBatch);
  const fullRows = await getRunsByIds(batch.map((b) => b.runId));
  const rowById = new Map(fullRows.map((r) => [r.runId, r]));

  const results: StaleReplayItemResult[] = [];

  // Replay sequentially: each replay is a live model call, and the engine's
  // grounding retrieval is shared state we don't want to hammer concurrently.
  for (const candidate of batch) {
    const original = rowById.get(candidate.runId);
    if (!original) {
      results.push({
        runId: candidate.runId,
        question: "",
        stable: null,
        primaryReason: null,
        replayRunId: null,
        persisted: false,
        error: "Run row not found.",
      });
      continue;
    }
    try {
      const { replayRunId, stable, explanation } = await performReplay(original, userId);
      results.push({
        runId: original.runId,
        question: original.question,
        stable,
        primaryReason: stable ? null : explanation.primaryReason,
        replayRunId: replayRunId ?? null,
        persisted: replayRunId !== null,
        error: null,
      });
    } catch (err: any) {
      // One failing replay must not abort the whole batch.
      console.warn("[legal-verify] batch replay failed for", original.runId, err?.message ?? err);
      results.push({
        runId: original.runId,
        question: original.question,
        stable: null,
        primaryReason: null,
        replayRunId: null,
        persisted: false,
        error: err?.message ?? String(err),
      });
    }
  }

  const replayed = results.filter((r) => r.error === null).length;
  return {
    thresholdHours,
    scanned: originals.length,
    staleFound: stale.length,
    replayed,
    failed: results.length - replayed,
    skippedDueToCap: Math.max(0, stale.length - batch.length),
    newlyUnstable: results.filter((r) => r.stable === false).length,
    results,
  };
}
