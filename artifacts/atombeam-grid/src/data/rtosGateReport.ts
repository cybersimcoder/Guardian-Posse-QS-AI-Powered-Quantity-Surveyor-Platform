// rtosGateReport.ts — types + accessors over the machine-generated gate report.
//
// SOURCE OF TRUTH: gate-report.generated.json, written automatically by `make gate`
// in native/atombeam-codec-harness (it copies build/gate-report.json here). The web
// surface imports that JSON directly, so this page CANNOT drift from what the harness
// actually emitted — there is no hand-copied table to fall out of sync.
//
// HONESTY: these checks prove the portability BOUNDARY (freestanding, no heap, no OS
// dependency) and codec correctness ON THE BUILD HOST only. They are NOT execution on,
// or certification for, any RTOS. The reference codec is not Guardian Posse's proprietary
// codec; the CRTA tag uses a demonstration key and non-FIPS software HMAC-SHA256.

import reportJson from "./gate-report.generated.json";

export type GateKind = "static" | "runtime" | "runtime-sim";

export interface GateCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface GateGroup {
  title: string;
  kind: GateKind;
  total: number;
  failed: number;
  checks: GateCheck[];
}

export interface GateReport {
  tool: string;
  schema: number;
  scope: string;
  disclaimer: string;
  generatedAt: string;
  host: { system: string; machine: string; compiler: string };
  gates: {
    correctness: GateGroup;
    portability_static: GateGroup;
    portability_runtime: GateGroup;
    freertos_sim: GateGroup;
    safertos_conformance: GateGroup;
    safertos_run: GateGroup;
  };
  overall: "pass" | "fail";
}

// Imported verbatim from the harness output. The cast narrows the JSON's `string`
// fields (kind/overall) to the literal unions above; the harness schema guarantees
// these values, and `make gate` is the authority that produced them.
export const GATE_REPORT: GateReport = reportJson as GateReport;

export function gateTotals(report: GateReport = GATE_REPORT): {
  total: number;
  passed: number;
  failed: number;
} {
  const groups = Object.values(report.gates);
  const total = groups.reduce((n, g) => n + g.total, 0);
  const failed = groups.reduce((n, g) => n + g.failed, 0);
  return { total, passed: total - failed, failed };
}
