// ─── Verified Legal AI — confidence calibration ─────────────────────────────
//
// The model's self-reported confidence is a *self-report*, not a measured
// probability — exactly the kind of unbounded claim this product exists to
// distrust. We therefore route it through Platt scaling (the same calibrator
// used for the Talent Scout score → P(reply) map) fitted against the GOLDEN
// EVAL SET, where the binary outcome is "did the engine's verdict match the
// expected verdict?". The calibrated number then means:
//
//   "estimated probability the verdict is correct, given the model said N%"
//
// The fit is produced offline by scripts/legal-verify-eval.ts and committed to
// data/legalVerifyCalibration.json. At runtime we only LOAD it — no live model
// calls, no clock, deterministic. If the file is absent or the fit is not
// trustworthy (too few labeled samples per Platt's heuristic), we DO NOT fake
// precision: we pass the raw confidence through and label it "uncalibrated".

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { plattPredict, type PlattFit } from "./plattCalibration.js";
import { clampConfidence, type CalibrationInfo } from "./legalVerifyContract.js";

interface CalibrationFile {
  fit: PlattFit;
  generatedAt: string;
  source: string;
  note?: string;
}

const CALIBRATION_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "data",
  "legalVerifyCalibration.json",
);

let loaded = false;
let calibration: CalibrationFile | null = null;

function load(): CalibrationFile | null {
  if (loaded) return calibration;
  loaded = true;
  try {
    const raw = readFileSync(CALIBRATION_PATH, "utf8");
    const parsed = JSON.parse(raw) as CalibrationFile;
    if (parsed?.fit && typeof parsed.fit.A === "number" && typeof parsed.fit.B === "number") {
      calibration = parsed;
    }
  } catch {
    // No committed fit yet — pass-through. Honest, not an error.
    calibration = null;
  }
  return calibration;
}

/** Force a reload (used by the eval harness after it writes a fresh fit). */
export function resetCalibrationCache(): void {
  loaded = false;
  calibration = null;
}

export interface CalibrationResult {
  /** The confidence to surface/store (calibrated when trustworthy, else raw). */
  value: number;
  info: CalibrationInfo;
}

/**
 * Map a (capped) raw confidence 0-100 to a calibrated confidence 0-100.
 * Only applies the fit when it is trustworthy (Platt's n/positives heuristic);
 * otherwise returns the input untouched with an honest "uncalibrated" basis.
 */
export function calibrateConfidence(rawConfidence: number): CalibrationResult {
  const raw = clampConfidence(rawConfidence);
  const file = load();

  if (!file) {
    return {
      value: raw,
      info: { applied: false, basis: "uncalibrated — no fit committed; run the eval harness to calibrate" },
    };
  }
  if (!file.fit.trustworthy) {
    return {
      value: raw,
      info: {
        applied: false,
        basis: `uncalibrated — fit not yet trustworthy (n=${file.fit.n}, positives=${file.fit.positives})`,
      },
    };
  }

  const p = plattPredict(file.fit, raw); // P(verdict correct | model said raw%)
  return {
    value: clampConfidence(p * 100),
    info: {
      applied: true,
      basis: `Platt fit (${file.source}, n=${file.fit.n}, positives=${file.fit.positives})`,
    },
  };
}
