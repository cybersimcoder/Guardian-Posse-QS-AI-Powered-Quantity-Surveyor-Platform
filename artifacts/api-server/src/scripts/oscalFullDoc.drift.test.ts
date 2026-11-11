/**
 * Drift test: full OSCAL document must not ship stale (#148)
 *
 * The gen:oscal script (guardianposse-grid/scripts/gen-oscal.ts) generates
 * public/oscal/atombeam-cmmc-oscal.json. This test catches the full document
 * falling out of sync with the readiness.ts source — e.g. a new control
 * family added but gen:oscal not re-run.
 *
 * Actual OSCAL structure:
 *   component-definition.components[0]
 *     .control-implementations[0]
 *       .implemented-requirements[]   ← 14 entries
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKSPACE = resolve(__dirname, "../../../..");

const FULL_OSCAL_PATH = resolve(
  WORKSPACE,
  "artifacts/guardianposse-grid/public/oscal/atombeam-cmmc-oscal.json"
);
const SUMMARY_PATH = resolve(
  WORKSPACE,
  "artifacts/guardianposse-grid/src/data/oscalExport.generated.json"
);
const READINESS_PATH = resolve(
  WORKSPACE,
  "artifacts/guardianposse-grid/src/data/readiness.ts"
);

describe("OSCAL full document — drift (#148)", () => {
  it("full OSCAL document exists", () => {
    expect(existsSync(FULL_OSCAL_PATH), `Missing: ${FULL_OSCAL_PATH}`).toBe(true);
  });

  it("summary export exists", () => {
    expect(existsSync(SUMMARY_PATH), `Missing: ${SUMMARY_PATH}`).toBe(true);
  });

  it("full OSCAL is valid JSON with component-definition root", () => {
    const raw = readFileSync(FULL_OSCAL_PATH, "utf8");
    const doc = JSON.parse(raw);
    expect(doc["component-definition"]).toBeTruthy();
  });

  it("metadata.last-modified is a valid ISO timestamp", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const ts: string = doc["component-definition"].metadata["last-modified"];
    expect(typeof ts).toBe("string");
    expect(isNaN(new Date(ts).getTime())).toBe(false);
  });

  it("metadata.oscal-version is present", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const v: string = doc["component-definition"].metadata["oscal-version"];
    expect(typeof v).toBe("string");
    expect(v.trim().length).toBeGreaterThan(0);
  });

  it("component-definition has exactly 1 component", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const comps: unknown[] = doc["component-definition"].components;
    expect(Array.isArray(comps)).toBe(true);
    expect(comps.length).toBe(1);
  });

  it("component has control-implementations with implemented-requirements", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const comp = doc["component-definition"].components[0] as Record<string, unknown>;
    const impls = comp["control-implementations"] as Array<Record<string, unknown>>;
    expect(Array.isArray(impls)).toBe(true);
    expect(impls.length).toBeGreaterThan(0);
    const reqs = impls[0]["implemented-requirements"] as unknown[];
    expect(Array.isArray(reqs)).toBe(true);
    expect(reqs.length).toBeGreaterThan(0);
  });

  it("implemented-requirements count matches summary familyCount", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const summary = JSON.parse(readFileSync(SUMMARY_PATH, "utf8")) as { familyCount: number };
    const comp = doc["component-definition"].components[0] as Record<string, unknown>;
    const impls = comp["control-implementations"] as Array<Record<string, unknown>>;
    const reqs = impls[0]["implemented-requirements"] as unknown[];
    expect(
      reqs.length,
      "full-doc implemented-requirements count disagrees with summary familyCount — run gen:oscal"
    ).toBe(summary.familyCount);
  });

  it("every implemented-requirement has uuid and control-id", () => {
    const doc = JSON.parse(readFileSync(FULL_OSCAL_PATH, "utf8"));
    const comp = doc["component-definition"].components[0] as Record<string, unknown>;
    const impls = comp["control-implementations"] as Array<Record<string, unknown>>;
    const reqs = impls[0]["implemented-requirements"] as Array<Record<string, string>>;
    for (const req of reqs) {
      expect(typeof req.uuid, `requirement missing uuid`).toBe("string");
      expect(typeof req["control-id"], `requirement missing control-id`).toBe("string");
    }
  });

  it("full OSCAL document is not older than the readiness.ts source", () => {
    const oscalMtime = statSync(FULL_OSCAL_PATH).mtimeMs;
    const readinessMtime = statSync(READINESS_PATH).mtimeMs;
    const TOLERANCE_MS = 60_000;
    expect(
      oscalMtime + TOLERANCE_MS >= readinessMtime,
      `Full OSCAL doc is stale: readiness.ts was modified ${new Date(readinessMtime).toISOString()} ` +
      `but OSCAL was last generated ${new Date(oscalMtime).toISOString()}. Run gen:oscal.`
    ).toBe(true);
  });
});
