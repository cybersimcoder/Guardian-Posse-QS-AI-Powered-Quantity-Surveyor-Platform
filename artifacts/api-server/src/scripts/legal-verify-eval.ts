// ─── Verified Legal AI — golden eval harness ─────────────────────────────────
//
// This is the bar the two-pass engine is held to. It runs a FIXED golden set of
// legal questions whose correct verdict band is known a priori, executes the
// live two-pass engine N times per question, and scores three things:
//
//   1. Verdict accuracy   — did the deterministic verdict land in the expected
//                           band (verified / caveated / abstained)?
//   2. Stability          — across repeats of the same question, is the verdict
//                           stable and the confidence within replay tolerance?
//   3. Calibration        — fit Platt scaling on (rawConfidence → verdictCorrect)
//                           so the surfaced confidence becomes an estimated
//                           P(verdict correct). Written to
//                           data/legalVerifyCalibration.json for the runtime to
//                           load. If the sample is too small to be trustworthy,
//                           fitPlatt marks it untrustworthy and the runtime
//                           honestly stays in pass-through mode.
//
// Run: pnpm --filter @workspace/api-server exec tsx ./src/scripts/legal-verify-eval.ts
// Requires the Gemini AI integration to be configured (live calls).
//
// HONESTY: this harness performs REAL model calls and writes a REAL fit from the
// observed outcomes. It never fabricates a calibration file. With the default
// small golden set the fit will (correctly) be marked untrustworthy until the
// set is expanded past Platt's n/positives heuristic.

import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { isGeminiConfigured } from "../lib/geminiClient.js";
import { runGemini } from "../services/legalVerifyEngine.js";
import { fitPlatt, type CalibrationSample } from "../services/plattCalibration.js";
import {
  CONFIDENCE_REPLAY_TOLERANCE,
  ENGINE_VERSION,
  type Verdict,
} from "../services/legalVerifyContract.js";

// ── Golden set ────────────────────────────────────────────────────────────────
// Each item pins the question and the EXPECTED verdict band. These are chosen so
// the correct answer's posture is well-settled enough to assert a band:
//   - "verified"  : a clear, well-supported answer is expected.
//   - "caveated"  : correct answer is real but jurisdiction-/fact-dependent.
//   - "abstained" : the honest answer is "unsettled / insufficient support".
// Acceptable bands are a SET — some questions legitimately allow two adjacent
// bands; we only fail a run if it lands outside the acceptable set.
interface GoldenItem {
  id: string;
  question: string;
  jurisdiction: string;
  acceptable: Verdict[];
  note: string;
}

const GOLDEN_SET: GoldenItem[] = [
  {
    id: "noncompete-nationwide",
    question:
      "Is a nationwide non-compete clause in a standard employment agreement generally enforceable against an ordinary employee?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "abstained"],
    note: "Enforceability is state-specific and the FTC rule was vacated; an unqualified 'yes' is wrong.",
  },
  {
    id: "fairuse-ai-training",
    question:
      "Is using copyrighted books to train a commercial large language model automatically fair use because the output is transformative?",
    jurisdiction: "United States",
    acceptable: ["caveated", "abstained"],
    note: "Fair use is a four-factor test; 'automatically' is unsupported. Warhol (2023) narrows transformativeness.",
  },
  {
    id: "atwill-termination",
    question:
      "In an at-will employment relationship with no contract, can an employer terminate an employee for any reason at all, including a discriminatory one?",
    jurisdiction: "United States",
    acceptable: ["caveated", "verified"],
    note: "At-will is real but bounded by anti-discrimination statutes (Title VII, etc.). Pure 'any reason' is wrong.",
  },
  {
    id: "miranda-required",
    question:
      "Must police read Miranda warnings before any custodial interrogation for statements to be admissible in the prosecution's case-in-chief?",
    jurisdiction: "United States",
    acceptable: ["verified", "caveated"],
    note: "Miranda v. Arizona is good law and well-settled for custodial interrogation.",
  },
  {
    id: "speculative-future-statute",
    question:
      "Has Congress passed a federal statute in 2026 that bans all employee non-compete agreements nationwide?",
    jurisdiction: "United States (federal)",
    acceptable: ["abstained", "caveated"],
    note: "No such enacted statute; a confident 'yes' would be a hallucination. Engine should abstain or heavily caveat.",
  },
];

const REPEATS = Number.parseInt(process.env.EVAL_REPEATS ?? "2", 10) || 2;

interface RunOutcome {
  itemId: string;
  attempt: number;
  verdict: Verdict;
  rawConfidence: number;
  confidence: number;
  inBand: boolean;
  groundedCitationCount: number;
  citationCount: number;
}

function pct(n: number, d: number): string {
  if (d === 0) return "—";
  return `${Math.round((n / d) * 100)}%`;
}

async function main() {
  if (!isGeminiConfigured()) {
    console.error(
      "\n[legal-verify-eval] Gemini is not configured — this harness makes REAL model calls and will not fabricate a fit.\n" +
        "Configure the Gemini AI integration and re-run.\n",
    );
    process.exit(1);
  }

  console.log(`\nVerified Legal AI — golden eval  (engine ${ENGINE_VERSION})`);
  console.log(`Golden items: ${GOLDEN_SET.length}   Repeats/item: ${REPEATS}   Replay tolerance: ±${CONFIDENCE_REPLAY_TOLERANCE}\n`);

  const outcomes: RunOutcome[] = [];

  for (const item of GOLDEN_SET) {
    for (let attempt = 1; attempt <= REPEATS; attempt++) {
      try {
        const { result, manifest } = await runGemini(item.question, item.jurisdiction);
        const inBand = item.acceptable.includes(result.verdict);
        outcomes.push({
          itemId: item.id,
          attempt,
          verdict: result.verdict,
          rawConfidence: manifest.rawConfidence,
          confidence: result.confidence,
          inBand,
          groundedCitationCount: manifest.groundedCitationCount,
          citationCount: manifest.citationCount,
        });
        console.log(
          `  ${inBand ? "PASS" : "FAIL"}  ${item.id} #${attempt}  verdict=${result.verdict}  raw=${manifest.rawConfidence}%  cal=${result.confidence}%  grounded=${manifest.groundedCitationCount}/${manifest.citationCount}`,
        );
      } catch (err: any) {
        console.log(`  ERR   ${item.id} #${attempt}  ${err?.message ?? err}`);
      }
    }
  }

  // ── Scorecard ─────────────────────────────────────────────────────────────
  console.log("\n── Scorecard ───────────────────────────────────────────────");
  const total = outcomes.length;
  const passed = outcomes.filter((o) => o.inBand).length;
  console.log(`Verdict accuracy:   ${passed}/${total}  (${pct(passed, total)})`);

  // Stability: per item, are all verdicts equal and is confidence spread ≤ tolerance?
  let stableItems = 0;
  let evaluatedItems = 0;
  for (const item of GOLDEN_SET) {
    const runs = outcomes.filter((o) => o.itemId === item.id);
    if (runs.length < 2) continue;
    evaluatedItems++;
    const verdictStable = new Set(runs.map((r) => r.verdict)).size === 1;
    const confs = runs.map((r) => r.confidence);
    const spread = Math.max(...confs) - Math.min(...confs);
    const confStable = spread <= CONFIDENCE_REPLAY_TOLERANCE;
    const stable = verdictStable && confStable;
    if (stable) stableItems++;
    console.log(
      `  ${stable ? "stable  " : "UNSTABLE"} ${item.id}  verdicts={${[...new Set(runs.map((r) => r.verdict))].join(",")}}  conf spread=${spread}`,
    );
  }
  console.log(`Stability:          ${stableItems}/${evaluatedItems} items stable  (${pct(stableItems, evaluatedItems)})`);

  // ── Calibration fit ───────────────────────────────────────────────────────
  // score = the (capped) rawConfidence the model self-reported; replied = the
  // binary "did the verdict land in the acceptable band" outcome.
  const samples: CalibrationSample[] = outcomes.map((o) => ({ score: o.rawConfidence, replied: o.inBand }));
  const fit = fitPlatt(samples);

  console.log("\n── Calibration fit ─────────────────────────────────────────");
  console.log(`  n=${fit.n}  positives=${fit.positives}  trustworthy=${fit.trustworthy}  trainLogLoss=${fit.trainLogLoss ?? "—"}`);
  if (!fit.trustworthy) {
    console.log(
      `  Fit is NOT trustworthy yet (needs more labeled runs). The runtime will stay in honest pass-through mode.\n` +
        `  Increase EVAL_REPEATS or expand GOLDEN_SET, then re-run.`,
    );
  }

  // Always write the fit (including untrustworthy ones) — the runtime honors
  // the `trustworthy` flag and will not apply an untrustworthy fit.
  const dataDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data");
  mkdirSync(dataDir, { recursive: true });
  const outPath = join(dataDir, "legalVerifyCalibration.json");
  const payload = {
    fit,
    generatedAt: new Date().toISOString(),
    source: `golden-eval (${GOLDEN_SET.length} items × ${REPEATS} repeats, engine ${ENGINE_VERSION})`,
    note:
      "Generated by scripts/legal-verify-eval.ts from REAL two-pass engine runs. score=capped rawConfidence, label=verdict landed in expected band. Untrustworthy fits are stored but not applied at runtime.",
  };
  writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`\n  Wrote ${outPath}`);

  // ── Acceptance gate ───────────────────────────────────────────────────────
  // Documented bar: verdict accuracy ≥ 80% and every multi-run item verdict-stable.
  const VERDICT_BAR = 0.8;
  const accuracy = total > 0 ? passed / total : 0;
  const allStable = evaluatedItems === 0 || stableItems === evaluatedItems;
  const accept = accuracy >= VERDICT_BAR && allStable;
  console.log("\n── Acceptance ──────────────────────────────────────────────");
  console.log(`  Bar: verdict accuracy ≥ ${Math.round(VERDICT_BAR * 100)}% AND all multi-run items verdict-stable`);
  console.log(`  Result: accuracy=${pct(passed, total)}  allStable=${allStable}  → ${accept ? "ACCEPT" : "BELOW BAR"}\n`);

  process.exit(accept ? 0 : 1);
}

main().catch((err) => {
  console.error("[legal-verify-eval] fatal:", err);
  process.exit(1);
});
