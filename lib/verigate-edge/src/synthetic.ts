import {
  canonicalize,
  sha256hex,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";

/**
 * Synthetic decoded-telemetry generators. SYNTHETIC ONLY — these stand in for
 * real NeurPac-decoded payloads so the gate can be exercised end to end. The
 * four cases map to the demo scenarios.
 */
export type ScenarioKind =
  | "clean"
  | "drifted"
  | "corrupted"
  | "injected"
  | "incoherent";

function attachChecksum(data: Record<string, unknown>): Record<string, unknown> {
  const { checksum: _drop, ...rest } = data;
  return { ...rest, checksum: sha256hex(canonicalize(rest)) };
}

function baseTrack(seq: number): Record<string, unknown> {
  return {
    trackId: `TRK-${1000 + seq}`,
    lat: 34.05 + seq * 0.001,
    lon: -118.24 + seq * 0.001,
    altM: 9000 + seq,
    headingDeg: (seq * 7) % 360,
    speedMps: 240 + (seq % 50),
  };
}

let seq = 0;

/**
 * Build a synthetic Link 16-class track envelope for the given scenario.
 * - clean: fully valid ⇒ verified
 * - drifted: unknown codebook version ⇒ caveated (soft)
 * - corrupted: a field mutated after checksum ⇒ rejected (hard, checksum)
 * - injected: physically impossible value ⇒ rejected (hard, range)
 * - incoherent: in-range fields, impossible combination ⇒ caveated (soft, consistency)
 */
export function makeTrack(kind: ScenarioKind): PayloadEnvelope {
  const n = seq++;
  const data = baseTrack(n);

  let codebookVersion = "1.1.0";
  let withChecksum = attachChecksum(data);
  let decodedBytes = 96;

  if (kind === "drifted") {
    codebookVersion = "9.9.9"; // not in the accepted set
    withChecksum = attachChecksum(data);
  } else if (kind === "corrupted") {
    // Compute the checksum over the honest data, then tamper a field.
    withChecksum = attachChecksum(data);
    withChecksum = { ...withChecksum, altM: 9000 + n + 777 };
  } else if (kind === "injected") {
    // An injected codeword decodes to a structurally-valid but impossible value.
    const bad = { ...data, lat: 412.7 };
    withChecksum = attachChecksum(bad);
  } else if (kind === "incoherent") {
    // Each field is individually in-range, but the COMBINATION is impossible:
    // supersonic speed at very low altitude. Caught only by the cross-field
    // consistency rule, never by the per-field range checks.
    const bad = { ...data, speedMps: 900, altM: 200 };
    withChecksum = attachChecksum(bad);
  }

  return {
    payloadId: `pl-${Date.now().toString(36)}-${n}`,
    codebook: { id: "nrp-link16", version: codebookVersion, sourceNode: "node-A7" },
    schemaId: "link16.track",
    decodedAt: new Date().toISOString(),
    data: withChecksum,
    decodedBytes,
  };
}

export const SCENARIOS: ScenarioKind[] = [
  "clean",
  "drifted",
  "corrupted",
  "injected",
  "incoherent",
];
