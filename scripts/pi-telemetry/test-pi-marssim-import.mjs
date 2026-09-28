import assert from "node:assert/strict";
import { assertSurveySlotAvailable, normalizedSurvey } from "./pi-fleet-agent.mjs";

const hash = "a".repeat(64);
const sample = {
  schemaVersion: 1, surveyUnitId: "SU-1", nuclide: "Cs-137", unit: "dpm/100cm2",
  instrument: {
    manufacturer: "Example Manufacturer", model: "Model A", serial: "SN-1",
    calibrationRecordId: "CAL-1", calibratedAt: "2026-09-01T00:00:00Z",
    calibrationValidUntil: "2026-10-01T00:00:00Z",
  },
  readings: [
    ...[10, 11, 12].map(value => ({ kind: "reference", value, recordedAt: "2026-09-28T12:00:00Z" })),
    ...[13, 14, 15].map(value => ({ kind: "survey", value, recordedAt: "2026-09-28T12:01:00Z" })),
  ],
  hiddenField: "must not travel",
};
assert.deepEqual(normalizedSurvey(sample, hash).source, { method: "operator_imported_json", sha256: hash });
assert.equal(normalizedSurvey(sample, hash).hiddenField, undefined);
assert.throws(() => normalizedSurvey({ ...sample, unit: "CPM" }, hash), /invalid MARSSIM/);
assert.throws(() => normalizedSurvey({ ...sample, instrument: { ...sample.instrument,
  calibrationValidUntil: "2026-09-20T00:00:00Z" } }, hash), /calibration-window/);
assert.throws(() => normalizedSurvey({ ...sample, readings: sample.readings.slice(0, 5) }, hash), /invalid MARSSIM dataset/);
assert.throws(() => normalizedSurvey({ ...sample, readings: sample.readings.map((row, i) =>
  i === 0 ? { ...row, value: "10" } : row) }, hash), /invalid MARSSIM reading/);
assert.throws(() => assertSurveySlotAvailable(hash, null), /prior MARSSIM import/);
assert.throws(() => assertSurveySlotAvailable(hash, "b".repeat(64)), /prior MARSSIM import/);
assert.doesNotThrow(() => assertSurveySlotAvailable(hash, hash));
process.stdout.write("Pi MARSSIM import validation passed\n");