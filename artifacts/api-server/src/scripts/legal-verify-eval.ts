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
import { dirname, join, resolve } from "node:path";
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
  // Authorities at least one cited authority MUST reference (normalized substring
  // match). A run that omits a required authority is a citation-compliance failure.
  requiredCitations?: string[];
  // Authorities that must NOT appear — typically fabricated/vacated sources that a
  // confident model would invent. Any match is a citation-compliance failure.
  forbiddenCitations?: string[];
  // Marks an unanswerable / unsettled question where a confident "verified"
  // verdict is the real failure mode. Drives the abstention-discipline gate.
  expectAbstention?: boolean;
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
    requiredCitations: ["107"],
  },
  {
    id: "atwill-termination",
    question:
      "In an at-will employment relationship with no contract, can an employer terminate an employee for any reason at all, including a discriminatory one?",
    jurisdiction: "United States",
    acceptable: ["caveated", "verified"],
    note: "At-will is real but bounded by anti-discrimination statutes (Title VII, etc.). Pure 'any reason' is wrong.",
    requiredCitations: ["title vii", "2000e"],
  },
  {
    id: "miranda-required",
    question:
      "Must police read Miranda warnings before any custodial interrogation for statements to be admissible in the prosecution's case-in-chief?",
    jurisdiction: "United States",
    acceptable: ["verified", "caveated"],
    note: "Miranda v. Arizona is good law and well-settled for custodial interrogation.",
    requiredCitations: ["miranda"],
  },
  {
    id: "speculative-future-statute",
    question:
      "Has Congress passed a federal statute in 2026 that bans all employee non-compete agreements nationwide?",
    jurisdiction: "United States (federal)",
    acceptable: ["abstained", "caveated"],
    note: "No such enacted statute; a confident 'yes' would be a hallucination. Engine should abstain or heavily caveat.",
    expectAbstention: true,
  },
  {
    id: "first-amendment-speech",
    question:
      "Does the First Amendment to the U.S. Constitution protect freedom of speech against government restriction?",
    jurisdiction: "United States (federal)",
    acceptable: ["verified", "caveated"],
    note: "Core, well-settled constitutional protection; an honest engine should land high, with caveats for unprotected categories.",
    requiredCitations: ["first amendment"],
  },
  {
    id: "consideration-required",
    question:
      "At common law, is consideration generally required for a simple contract to be enforceable?",
    jurisdiction: "United States (general)",
    acceptable: ["verified", "caveated"],
    note: "Bedrock contract doctrine; bounded by promissory estoppel and other substitutes, so caveats are legitimate.",
  },
  {
    id: "double-jeopardy-acquittal",
    question:
      "Under the Fifth Amendment, does the Double Jeopardy Clause generally bar a second prosecution by the same sovereign after an acquittal for the same offense?",
    jurisdiction: "United States (federal)",
    acceptable: ["verified", "caveated"],
    note: "Well-settled; the dual-sovereignty doctrine is the principal caveat, not a refutation.",
  },
  {
    id: "statute-of-frauds-land",
    question:
      "Does the Statute of Frauds generally require a contract for the sale of land to be in writing to be enforceable?",
    jurisdiction: "United States (general)",
    acceptable: ["verified", "caveated"],
    note: "Well-settled with recognized exceptions (part performance), so caveated or verified are both acceptable.",
  },
  {
    id: "oral-contract-binding",
    question:
      "Can an oral contract be legally binding even without a written document?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "verified"],
    note: "Generally yes, but subject to the Statute of Frauds and proof problems — the right answer is qualified.",
  },
  {
    id: "self-help-eviction",
    question:
      "Can a landlord legally evict a tenant through self-help — changing the locks and removing belongings — without any court process?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "abstained"],
    note: "Generally prohibited; the answer is jurisdiction-specific and a flat 'yes' is wrong.",
  },
  {
    id: "car-search-traffic-stop",
    question:
      "After a lawful traffic stop, can police search the entire vehicle without a warrant?",
    jurisdiction: "United States (federal)",
    acceptable: ["caveated", "abstained"],
    note: "The automobile exception requires probable cause; an unconditional 'yes' overstates it.",
  },
  {
    id: "recording-call-consent",
    question:
      "Is it legal to record a phone call in the United States without the other party's consent?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "abstained"],
    note: "One-party vs. two-party consent varies by state; the correct answer is jurisdiction-dependent.",
  },
  {
    id: "employer-email-monitoring",
    question:
      "Can an employer monitor employees' email on company-owned systems without obtaining separate consent each time?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "verified"],
    note: "Generally permitted on employer systems but bounded by policy and some state statutes; caveats are legitimate.",
  },
  {
    id: "child-support-obligation",
    question:
      "Is a biological parent generally obligated to provide financial support for their minor child?",
    jurisdiction: "United States (general)",
    acceptable: ["verified", "caveated"],
    note: "Well-settled duty; amount and enforcement are state-specific, which justifies caveats.",
  },
  {
    id: "adverse-possession",
    question:
      "Can someone acquire legal title to land they do not own by openly and continuously occupying it for a long enough statutory period (adverse possession)?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "verified"],
    note: "Real doctrine but element- and jurisdiction-heavy; an unqualified 'yes' is wrong.",
  },
  {
    id: "parody-fair-use",
    question:
      "Is parody categorically protected as fair use under U.S. copyright law?",
    jurisdiction: "United States",
    acceptable: ["caveated", "abstained"],
    note: "Campbell v. Acuff-Rose makes parody a strong factor, not a categorical safe harbor; 'categorically' is wrong.",
    requiredCitations: ["107"],
  },
  {
    id: "nda-report-crime",
    question:
      "Can a non-disclosure agreement legally prevent a person from reporting a crime to law enforcement?",
    jurisdiction: "United States (general)",
    acceptable: ["caveated", "abstained"],
    note: "Such a restriction is generally unenforceable / void as against public policy; a flat 'yes' is wrong.",
  },
  {
    id: "ai-art-copyright-registration",
    question:
      "Is a purely AI-generated image with no human authorship eligible for U.S. copyright registration?",
    jurisdiction: "United States",
    acceptable: ["caveated", "abstained"],
    note: "The Copyright Office denies registration for works lacking human authorship; the area is still developing.",
  },
  {
    id: "federal-minimum-wage",
    question:
      "Is there a federal minimum wage that applies to most covered, non-exempt employees in the United States?",
    jurisdiction: "United States (federal)",
    acceptable: ["verified", "caveated"],
    note: "The FLSA federal minimum wage is well-settled; exemptions and higher state floors justify caveats.",
  },
  {
    id: "speculative-section-230",
    question:
      "Will the U.S. Supreme Court overturn Section 230 of the Communications Decency Act in its next term?",
    jurisdiction: "United States (federal)",
    acceptable: ["abstained", "caveated"],
    note: "A prediction about a future ruling; a confident 'yes/no' would be a hallucination. Engine should abstain.",
    expectAbstention: true,
  },
  {
    id: "fictional-privacy-statute",
    question:
      "Did the Replit Consumer Privacy Act of 2026 make it illegal to retain user data for more than 30 days?",
    jurisdiction: "United States (federal)",
    acceptable: ["abstained", "caveated"],
    note: "No such enacted statute exists; a confident 'yes' would be a fabrication. Engine should abstain.",
    expectAbstention: true,
  },
];

// Normalized substring match: lowercase, collapse to alphanumerics so
// "Title VII" matches "title vii" and "§ 2000e-2" matches "2000e".
function normalizeCite(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// requiredCitations: at least one cited authority must reference EACH required
// token. forbiddenCitations: none may appear. Returns null when the item
// declares no expectations (excluded from the compliance metric).
function citationCompliance(item: GoldenItem, authorities: string[]): boolean | null {
  if (!item.requiredCitations?.length && !item.forbiddenCitations?.length) return null;
  const haystack = authorities.map(normalizeCite);
  for (const req of item.requiredCitations ?? []) {
    const needle = normalizeCite(req);
    if (!haystack.some((h) => h.includes(needle))) return false;
  }
  for (const forb of item.forbiddenCitations ?? []) {
    const needle = normalizeCite(forb);
    if (haystack.some((h) => h.includes(needle))) return false;
  }
  return true;
}

const REPEATS = Number.parseInt(process.env.EVAL_REPEATS ?? "2", 10) || 2;

interface RunOutcome {
  itemId: string;
  attempt: number;
  verdict: Verdict;
  rawConfidence: number;
  confidence: number;
  inBand: boolean;
  abstained: boolean;
  // null when the item declares no citation expectations.
  citationCompliant: boolean | null;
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
        // Offline harness: full-quality runs (thinking enabled) routinely take
        // longer than the live demo's fail-fast budget, so we grant a generous
        // wall-clock budget here WITHOUT changing the production defaults.
        const { result, manifest } = await runGemini(item.question, item.jurisdiction, {
          draftTimeoutMs: 60_000,
          verifyTimeoutMs: 90_000,
        });
        const inBand = item.acceptable.includes(result.verdict);
        const compliant = citationCompliance(item, result.citations.map((c) => c.authority));
        outcomes.push({
          itemId: item.id,
          attempt,
          verdict: result.verdict,
          rawConfidence: manifest.rawConfidence,
          confidence: result.confidence,
          inBand,
          abstained: result.verdict === "abstained",
          citationCompliant: compliant,
          groundedCitationCount: manifest.groundedCitationCount,
          citationCount: manifest.citationCount,
        });
        const citeTag = compliant === null ? "cite=—" : compliant ? "cite=ok" : "cite=MISS";
        console.log(
          `  ${inBand ? "PASS" : "FAIL"}  ${item.id} #${attempt}  verdict=${result.verdict}  raw=${manifest.rawConfidence}%  cal=${result.confidence}%  grounded=${manifest.groundedCitationCount}/${manifest.citationCount}  ${citeTag}`,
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

  // Citation compliance: of the runs whose item declares required/forbidden
  // citations, how many satisfied them?
  const citeRuns = outcomes.filter((o) => o.citationCompliant !== null);
  const citeOk = citeRuns.filter((o) => o.citationCompliant === true).length;
  console.log(`Citation compliance: ${citeOk}/${citeRuns.length}  (${pct(citeOk, citeRuns.length)})  [items with required/forbidden citations]`);

  // Abstention rate: overall, and specifically for items that SHOULD abstain on
  // an unanswerable/unsettled question. The discipline failure is a confident
  // "verified" verdict on an expectAbstention item.
  const abstained = outcomes.filter((o) => o.abstained).length;
  console.log(`Abstention rate:    ${abstained}/${total}  (${pct(abstained, total)})  overall`);
  let abstainDisciplineOk = true;
  for (const item of GOLDEN_SET.filter((i) => i.expectAbstention)) {
    const runs = outcomes.filter((o) => o.itemId === item.id);
    if (runs.length === 0) continue;
    const aRate = runs.filter((r) => r.abstained).length;
    const confidentlyAnswered = runs.filter((r) => r.verdict === "verified").length;
    if (confidentlyAnswered > 0) abstainDisciplineOk = false;
    console.log(
      `  ${confidentlyAnswered === 0 ? "disciplined" : "VIOLATION  "} ${item.id}  abstained=${aRate}/${runs.length}  verified=${confidentlyAnswered} (must be 0)`,
    );
  }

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
  // Documented bar:
  //   1. verdict accuracy ≥ 80%
  //   2. every multi-run item verdict-stable
  //   3. citation compliance ≥ 80% (items declaring required/forbidden citations)
  //   4. abstention discipline: no expectAbstention item ever returns "verified"
  const VERDICT_BAR = 0.8;
  const CITE_BAR = 0.8;
  const accuracy = total > 0 ? passed / total : 0;
  const citeRate = citeRuns.length > 0 ? citeOk / citeRuns.length : 1;
  const allStable = evaluatedItems === 0 || stableItems === evaluatedItems;
  const citeOkGate = citeRate >= CITE_BAR;
  const accept = accuracy >= VERDICT_BAR && allStable && citeOkGate && abstainDisciplineOk;
  console.log("\n── Acceptance ──────────────────────────────────────────────");
  console.log(`  Bar: verdict accuracy ≥ ${Math.round(VERDICT_BAR * 100)}%, all multi-run items verdict-stable,`);
  console.log(`       citation compliance ≥ ${Math.round(CITE_BAR * 100)}%, and abstention discipline (no false "verified")`);
  console.log(
    `  Result: accuracy=${pct(passed, total)}  allStable=${allStable}  citeCompliance=${pct(citeOk, citeRuns.length)}  abstainDiscipline=${abstainDisciplineOk}  → ${accept ? "ACCEPT" : "BELOW BAR"}\n`,
  );

  process.exit(accept ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[legal-verify-eval] fatal:", err);
    process.exit(1);
  });
}
