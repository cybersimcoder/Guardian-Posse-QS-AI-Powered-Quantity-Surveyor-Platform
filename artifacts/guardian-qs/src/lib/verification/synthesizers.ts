// Phase 4C — JS-evaluated SPARQL-equivalent shapes.
//
// rdf-validate-shacl@0.6.5 does not ship a sh:SPARQLConstraintComponent
// validator, so SHACL-SPARQL queries that we want as part of the unified
// verification report are evaluated in JavaScript against the n3.Store
// instead. The corresponding shape declarations in dcma.ttl remain bare
// NodeShape stubs so the bucket aggregator's parent-shape map still finds
// them; the SPARQL "spec" lives as a turtle comment next to each stub
// (single source of truth for the semantics).
//
// Each synthesizer here mirrors that spec exactly. Synthesized findings
// share the same ShaclFinding contract as native SHACL findings so the
// downstream aggregator (validate.ts) treats them identically — the
// bucket keyed by `sourceShape` IRI groups native + synthesized findings
// alongside each other without special-casing.

import type { Store } from "n3";
import type { ShaclFinding, ShaclSeverity } from "./validate";
import { SCHED, RDF } from "./namespaces";

// ─── Shape IRIs — must match the named NodeShape declarations in dcma.ttl ──
// Keep this base in lockstep with the `@prefix dcma:` declaration at the top
// of shapes/dcma.ttl. The guardrail test in parity.test.ts walks every
// synthesized finding and asserts its sourceShape is a declared sh:NodeShape
// in the shapes graph — that's the runtime check that catches drift here.
const DCMA_NS = "https://guardianposse.qs/ns/dcma-shapes#";
export const SHAPE_INVALID_DATES = DCMA_NS + "Invalid-Dates";
export const SHAPE_MISSED_TASKS  = DCMA_NS + "Missed-Tasks";

// Pull a typed object from the store for one (subject, predicate) pair.
// We always treat values as plain strings — xsd:dateTime literals are ISO
// 8601 with a Z suffix (see transform.ts `addDate`), so lex compare is
// equivalent to chronological compare.
function objVal(store: Store, subject: any, predicate: any): string | undefined {
  for (const q of store.match(subject, predicate, null, null)) {
    return q.object.value;
  }
  return undefined;
}

function objVals(store: Store, subject: any, predicate: any): string[] {
  const out: string[] = [];
  for (const q of store.match(subject, predicate, null, null)) out.push(q.object.value);
  return out;
}

function activitySubjects(store: Store): any[] {
  const out: any[] = [];
  for (const q of store.match(null, RDF("type"), SCHED("Activity"), null)) out.push(q.subject);
  return out;
}

/** DCMA #9 — Invalid Dates. Returns one finding per offending date. */
export function synthesizeInvalidDates(store: Store): ShaclFinding[] {
  const findings: ShaclFinding[] = [];
  for (const subj of activitySubjects(store)) {
    const dd = objVal(store, subj, SCHED("asOfDataDate"));
    if (!dd) continue;                                   // can't evaluate without data date
    const plannedStart  = objVal(store, subj, SCHED("plannedStart"));
    const plannedFinish = objVal(store, subj, SCHED("plannedFinish"));
    const actualStart   = objVal(store, subj, SCHED("actualStart"));
    const status        = objVals(store, subj, SCHED("status"));
    const pctStr        = objVal(store, subj, SCHED("percentComplete"));
    const pct           = pctStr != null ? Number(pctStr) : 0;
    const isStartedByPct    = pct > 0;
    const isCompleteByPct   = pct >= 100;
    const isActive          = status.includes("TK_Active");
    const isCompleteByStatus = status.includes("TK_Complete");
    const isStarted   = isActive || isStartedByPct || actualStart != null;
    const isComplete  = isCompleteByStatus || isCompleteByPct;

    // 9a: unstarted + plannedStart < dataDate
    if (!isStarted && plannedStart && plannedStart < dd) {
      findings.push({
        focusNode:   subj.value,
        path:        SCHED("plannedStart").value,
        message:     `Forecast start ${plannedStart.slice(0, 10)} is before data date (DCMA #9)`,
        severity:    "violation" as ShaclSeverity,
        sourceShape: SHAPE_INVALID_DATES,
        synthesized: true,
      });
    }
    // 9b: started + not complete + plannedFinish < dataDate
    if (isStarted && !isComplete && plannedFinish && plannedFinish < dd) {
      findings.push({
        focusNode:   subj.value,
        path:        SCHED("plannedFinish").value,
        message:     `Forecast finish ${plannedFinish.slice(0, 10)} is in the past but activity is not complete (DCMA #9)`,
        severity:    "violation" as ShaclSeverity,
        sourceShape: SHAPE_INVALID_DATES,
        synthesized: true,
      });
    }
    // 9c: actualStart > dataDate
    if (actualStart && actualStart > dd) {
      findings.push({
        focusNode:   subj.value,
        path:        SCHED("actualStart").value,
        message:     `Actual start ${actualStart.slice(0, 10)} is in the future relative to data date (DCMA #9)`,
        severity:    "violation" as ShaclSeverity,
        sourceShape: SHAPE_INVALID_DATES,
        synthesized: true,
      });
    }
  }
  return findings;
}

/** DCMA #11 — Missed Tasks. Returns one finding per completed task whose
 *  effective finish exceeds its baseline finish. */
export function synthesizeMissedTasks(store: Store): ShaclFinding[] {
  const findings: ShaclFinding[] = [];
  for (const subj of activitySubjects(store)) {
    const effFinish = objVal(store, subj, SCHED("effectiveFinish"));
    const bFinish   = objVal(store, subj, SCHED("baselineFinish"));
    if (!effFinish || !bFinish) continue;                // vacuously conformant — matches TS short-circuit
    const status = objVals(store, subj, SCHED("status"));
    const pct    = Number(objVal(store, subj, SCHED("percentComplete")) ?? "0");
    const isComplete = status.includes("TK_Complete") || pct >= 100;
    if (!isComplete) continue;
    if (effFinish > bFinish) {
      findings.push({
        focusNode:   subj.value,
        path:        SCHED("effectiveFinish").value,
        message:     `Baseline ${bFinish.slice(0, 10)} → Actual ${effFinish.slice(0, 10)} — finished late (DCMA #11)`,
        severity:    "warning" as ShaclSeverity,
        sourceShape: SHAPE_MISSED_TASKS,
        synthesized: true,
      });
    }
  }
  return findings;
}

/** Run every JS-evaluated shape and return the combined findings list. */
export function runSparqlSynthesizers(store: Store): ShaclFinding[] {
  return [
    ...synthesizeInvalidDates(store),
    ...synthesizeMissedTasks(store),
  ];
}
