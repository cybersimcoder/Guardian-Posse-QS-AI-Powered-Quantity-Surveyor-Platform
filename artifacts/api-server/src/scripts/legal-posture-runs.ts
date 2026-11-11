/**
 * One-off runner: executes the REAL Verified Legal AI engine (runGemini) on the
 * AtomBeam × Energration legal-posture questions and writes a snapshot of the
 * actual engine output + audit trail to the guardianposse-grid data file.
 *
 * This is the live engine (source "ai"), NOT the curated fallback. If Gemini is
 * unavailable runGemini throws and we abort — we never write a curated result
 * and present it as a live run.
 *
 *   tsx ./src/scripts/legal-posture-runs.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isGeminiConfigured } from "../lib/geminiClient.js";
import { runGemini } from "../services/legalVerifyEngine.js";

const JURISDICTION = "United States (federal)";

const QUESTIONS: { key: string; article: number; question: string }[] = [
  {
    key: "ip-standing",
    article: 1,
    question:
      "Is the existence, issuance, and assignment of a U.S. patent a publicly verifiable record, separate from any conclusion about its validity or infringement?",
  },
  {
    key: "affiliation",
    article: 2,
    question:
      "Does naming a government program in marketing materials, by itself, create a legal affiliation or endorsement by that agency?",
  },
  {
    key: "performance",
    article: 3,
    question:
      "Are disclosed performance estimates in marketing materials a binding legal warranty of fielded performance without a separate written agreement?",
  },
  {
    key: "certification",
    article: 4,
    question:
      "May a product be represented as certified when it holds no formal safety, RTOS, or FIPS certification?",
  },
];

async function runWithRetry(question: string, jurisdiction: string, attempts = 4) {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      // Mirror the offline eval harness: generous wall-clock budgets so the
      // full-quality verify pass (thinking enabled, routinely >17s) can finish.
      return await runGemini(question, jurisdiction, {
        draftTimeoutMs: 60_000,
        verifyTimeoutMs: 90_000,
      });
    } catch (err) {
      lastErr = err;
      process.stderr.write(`  attempt ${i}/${attempts} failed: ${(err as any)?.message ?? err}\n`);
    }
  }
  throw lastErr;
}

async function main() {
  if (!isGeminiConfigured()) {
    throw new Error("Gemini is not configured — cannot run the LIVE engine. Aborting (will not write curated output).");
  }

  const runs: any[] = [];
  for (const q of QUESTIONS) {
    process.stderr.write(`Running engine on §${q.article} (${q.key})…\n`);
    const { result, manifest } = await runWithRetry(q.question, JURISDICTION);
    if (result.source !== "ai") {
      throw new Error(`Expected live "ai" result for ${q.key}, got "${result.source}". Aborting.`);
    }
    runs.push({
      key: q.key,
      article: q.article,
      question: q.question,
      jurisdiction: JURISDICTION,
      verdict: result.verdict,
      confidence: result.confidence,
      confidenceLabel: result.confidenceLabel,
      rawConfidence: result.rawConfidence,
      calibration: result.calibration,
      draftThesis: result.draftThesis,
      verifiedAnswer: result.verifiedAnswer,
      agents: result.agents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        status: a.status,
        summary: a.summary,
        findings: a.findings,
      })),
      citations: result.citations,
      caveats: result.caveats,
      provenance: result.provenance,
      grounding: { used: result.grounding.used, passageCount: result.grounding.passageCount },
      audit: {
        runId: manifest.runId,
        engineVersion: manifest.engineVersion,
        model: manifest.modelId,
        draftPromptVersion: manifest.draftPromptVersion,
        verifyPromptVersion: manifest.verifyPromptVersion,
        inputHash: manifest.inputHash,
        outputHash: manifest.outputHash,
        groundingHash: manifest.groundingHash,
        passageCount: manifest.passageCount,
        citationCount: manifest.citationCount,
        groundedCitationCount: manifest.groundedCitationCount,
        latencyMs: manifest.latencyMs,
      },
    });
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    engineVersion: runs[0]?.audit.engineVersion ?? null,
    model: runs[0]?.audit.model ?? null,
    jurisdiction: JURISDICTION,
    note:
      "Real output from the Verified Legal AI engine (live Gemini path, source 'ai'). Each run is independently auditable via its runId / inputHash / outputHash. Methodology demonstration — not legal advice.",
    runs,
  };

  const outDir = resolve(process.cwd(), "../guardianposse-grid/src/data");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "legalPostureRuns.json");
  writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8");
  process.stderr.write(`\nWrote ${runs.length} live runs → ${outPath}\n`);
  for (const r of runs) {
    process.stderr.write(`  §${r.article} ${r.key}: ${r.verdict} @ ${r.confidence}% (run ${r.audit.runId.slice(0, 8)}…)\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    process.stderr.write(`\nFAILED: ${err?.message ?? err}\n`);
    process.exit(1);
  });
}
