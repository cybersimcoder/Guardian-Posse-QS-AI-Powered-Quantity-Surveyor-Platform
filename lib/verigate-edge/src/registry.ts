import type { Severity } from "@workspace/verigate-contract";

/**
 * Edge verifier configuration. In a real deployment this is provisioned to the
 * decoder node (which codebooks/versions it should accept, the expected schema
 * of each decoded stream, physical bounds, and drift windows). Here it is a
 * synthetic but representative example for Link 16-class telemetry and UAS
 * mission streams.
 */

export interface FieldSpec {
  type: "number" | "string" | "boolean";
  min?: number;
  max?: number;
  /** Severity when a numeric value falls outside [min, max]. Default "hard". */
  rangeSeverity?: Severity;
}

export interface SchemaSpec {
  fields: Record<string, FieldSpec>;
  requiredFields: string[];
  /** Expected decoded size window; outside ⇒ soft drift flag. */
  expectedBytes?: { min: number; max: number };
}

export interface CodebookSpec {
  versions: string[];
}

export interface ConfidencePolicy {
  hardPenalty: number;
  softPenalty: number;
  infoPenalty: number;
  /** Trust confidence is capped at this value when the verdict is rejected. */
  rejectedCap: number;
  /** Trust confidence is capped at this value when the verdict is caveated. */
  caveatedCap: number;
  /** Trust confidence floor for a caveated verdict. */
  caveatedFloor: number;
}

export interface VerifierConfig {
  codebooks: Record<string, CodebookSpec>;
  schemas: Record<string, SchemaSpec>;
  confidence: ConfidencePolicy;
}

export const DEFAULT_CONFIDENCE: ConfidencePolicy = {
  hardPenalty: 45,
  softPenalty: 15,
  infoPenalty: 3,
  rejectedCap: 25,
  caveatedCap: 80,
  caveatedFloor: 40,
};

export const DEFAULT_CONFIG: VerifierConfig = {
  codebooks: {
    "nrp-link16": { versions: ["1.0.0", "1.1.0"] },
    "nrp-uas-isr": { versions: ["2.0.0"] },
  },
  schemas: {
    "link16.track": {
      requiredFields: ["trackId", "lat", "lon", "altM", "headingDeg", "speedMps"],
      fields: {
        trackId: { type: "string" },
        lat: { type: "number", min: -90, max: 90 },
        lon: { type: "number", min: -180, max: 180 },
        altM: { type: "number", min: -500, max: 30000 },
        headingDeg: { type: "number", min: 0, max: 360 },
        speedMps: { type: "number", min: 0, max: 1200 },
        checksum: { type: "string" },
      },
      expectedBytes: { min: 48, max: 512 },
    },
    "uas.mission": {
      requiredFields: ["missionId", "lat", "lon", "altM", "batteryPct"],
      fields: {
        missionId: { type: "string" },
        lat: { type: "number", min: -90, max: 90 },
        lon: { type: "number", min: -180, max: 180 },
        altM: { type: "number", min: 0, max: 18000 },
        batteryPct: { type: "number", min: 0, max: 100 },
        checksum: { type: "string" },
      },
      expectedBytes: { min: 40, max: 512 },
    },
  },
  confidence: DEFAULT_CONFIDENCE,
};
