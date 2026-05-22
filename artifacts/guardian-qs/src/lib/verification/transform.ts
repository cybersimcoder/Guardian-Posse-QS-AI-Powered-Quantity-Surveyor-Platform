// Phase 1.3 — XER / CSV / DB snapshot → RDF graph.
//
// Accepts the same SweepActivity[] shape the DCMA-14 engine consumes (via
// normalizeActivitiesForSweep) so a single normalization pass feeds both
// the TypeScript engine and the verification layer. Emits a self-contained
// N3.Store that can be (a) serialized to Turtle for export, (b) handed to
// rdf-validate-shacl for the parallel verification path, or (c) loaded
// into Oxigraph later for SPARQL.
import { DataFactory, Store, Writer } from "n3";
import type { Quad_Object } from "n3";
import {
  SCHED, RDF, XSD, PROV,
  snapshotIri, activityIri, relationshipIri,
} from "./namespaces";
import type { SweepActivity, SweepRelationship } from "../schedule-logic-sweep";

const { namedNode, literal, quad } = DataFactory;

// ── P6 → ontology constraint code map ────────────────────────────────────────
// Translates the raw P6 cstr_type codes that arrive on the SweepActivity into
// the constraint subclasses declared in schedule.ttl.
const CONSTRAINT_MAP: Record<string, string> = {
  CS_MSO:   "MSO",
  CS_MSOA:  "MSO",
  CS_MSOB:  "MSO",
  CS_MFO:   "MFO",
  CS_MFOA:  "MFO",
  CS_MFOB:  "MFO",
  CS_MEO:   "MEO",
  CS_MEOA:  "MEO",
  CS_MEOB:  "MEL",
  CS_ALAP:  "MEL",
  CS_SNET:  "SNET",
  CS_SNLT:  "SNLT",
  CS_FNET:  "FNET",
  CS_FNLT:  "FNLT",
};

// ── Task type code map ──────────────────────────────────────────────────────
// P6 sends "TT_Task", "TT_Mile", "TT_FinMile", "TT_LOE", "TT_Rsrc", "TT_WBS".
// The ontology declares them under the same local names so this is identity,
// but we whitelist to avoid emitting bogus IRIs from a malformed upload.
const TASK_TYPE_WHITELIST = new Set([
  "TT_Task", "TT_Rsrc", "TT_LOE", "TT_Mile", "TT_FinMile", "TT_WBS",
]);

// ── P6 → ontology relationship type map ──────────────────────────────────────
const REL_TYPE_MAP: Record<string, string> = {
  FS: "FinishToStart", PR_FS: "FinishToStart",
  SS: "StartToStart",  PR_SS: "StartToStart",
  FF: "FinishToFinish", PR_FF: "FinishToFinish",
  SF: "StartToFinish",  PR_SF: "StartToFinish",
};

export interface RdfSnapshotMeta {
  id:           string;               // unique snapshot ID (DB id or upload hash)
  filename?:    string | null;
  projectName?: string | null;
  planStart?:   string | null;
  planEnd?:     string | null;
  dataDate?:    string | null;        // P6 lastRecalcDate; falls back to uploadedAt
  uploadedAt?:  string | null;
  /** If this snapshot was created by re-uploading an updated version of a
   *  prior snapshot, record the PROV lineage. */
  derivedFromSnapshotId?: string | null;
}

export interface RdfTransformResult {
  store:        Store;
  snapshotIRI:  string;
  /** Diagnostic counts for the UI/tests — how much made it into the graph. */
  counts: {
    activities:    number;
    milestones:    number;
    relationships: number;
    constraints:   number;
    triples:       number;
  };
}

/**
 * Convert a normalized schedule snapshot into an RDF graph.
 *
 * Idempotent: re-running with the same inputs produces an isomorphic store
 * (same IRIs, same triples). Stable IRIs are derived from `snapshot.id` +
 * activity code so the same activity across two snapshots has predictably
 * different IRIs (one per snapshot — a snapshot is a PROV entity).
 */
export function scheduleToRdf(
  snapshot: RdfSnapshotMeta,
  activities: SweepActivity[],
  opts: { isBaseline?: boolean } = {},
): RdfTransformResult {
  const store = new Store();
  const sIri  = snapshotIri(snapshot.id);

  // ── Schedule node ────────────────────────────────────────────────────────
  store.addQuad(quad(sIri, RDF("type"), opts.isBaseline ? SCHED("Baseline") : SCHED("Schedule")));
  store.addQuad(quad(sIri, RDF("type"), PROV("Entity")));
  if (snapshot.filename)    addStr(store, sIri, SCHED("filename"),      snapshot.filename);
  if (snapshot.planStart)   addDate(store, sIri, SCHED("projectStart"), snapshot.planStart);
  if (snapshot.planEnd)     addDate(store, sIri, SCHED("projectFinish"), snapshot.planEnd);
  if (snapshot.uploadedAt)  addDate(store, sIri, SCHED("uploadedAt"),   snapshot.uploadedAt);
  const effectiveDataDate = snapshot.dataDate ?? snapshot.uploadedAt;
  if (effectiveDataDate)    addDate(store, sIri, SCHED("dataDate"),     effectiveDataDate);
  if (snapshot.derivedFromSnapshotId) {
    store.addQuad(quad(sIri, PROV("wasDerivedFrom"), snapshotIri(snapshot.derivedFromSnapshotId)));
  }

  // ── Activities ───────────────────────────────────────────────────────────
  let actCount = 0, mileCount = 0, relCount = 0, cstrCount = 0;
  for (const a of activities) {
    const code = (a.code ?? "").trim();
    if (!code) continue; // skip rows without a stable identifier
    const aIri = activityIri(snapshot.id, code);
    const isMilestone = (a.taskType ?? "").includes("Mile");

    // Always type as sched:Activity (milestones are a subclass) so SHACL
    // shapes targeting sched:Activity match every schedulable node without
    // requiring RDFS subclass inference. Milestones additionally carry the
    // sched:Milestone type for shape-level filtering.
    store.addQuad(quad(aIri, RDF("type"), SCHED("Activity")));
    if (isMilestone) store.addQuad(quad(aIri, RDF("type"), SCHED("Milestone")));
    store.addQuad(quad(sIri, SCHED("hasActivity"), aIri));
    isMilestone ? mileCount++ : actCount++;

    addStr(store, aIri, SCHED("taskCode"), code);
    if (a.name)                    addStr(store, aIri, SCHED("taskName"), a.name);
    if (a.status)                  addStr(store, aIri, SCHED("status"),   a.status);
    if (a.pct != null)             addDec(store, aIri, SCHED("percentComplete"), a.pct);
    if (a.floatHours != null)      addDec(store, aIri, SCHED("totalFloatHours"), a.floatHours);
    if (a.durationDays != null)    addDec(store, aIri, SCHED("durationHours"),   a.durationDays * 8);
    if (a.isCritical != null)      store.addQuad(quad(aIri, SCHED("isCritical"), literal(String(a.isCritical), XSD("boolean"))));

    if (a.start)         addDate(store, aIri, SCHED("plannedStart"),  a.start);
    if (a.end)           addDate(store, aIri, SCHED("plannedFinish"), a.end);
    if (a.actualStart)   addDate(store, aIri, SCHED("actualStart"),   a.actualStart);
    if (a.actualEnd)     addDate(store, aIri, SCHED("actualFinish"),  a.actualEnd);
    if (a.baselineStart) addDate(store, aIri, SCHED("baselineStart"), a.baselineStart);
    if (a.baselineEnd)   addDate(store, aIri, SCHED("baselineFinish"), a.baselineEnd);

    // Phase 4C derived properties — emitted alongside the canonical dates so
    // SHACL/SPARQL date-comparison shapes don't need to re-implement the TS
    // engine's fallback logic.
    //   • sched:effectiveFinish mirrors TS's `actualEnd ?? end` (used by
    //     #11 Missed Tasks — TS line 407).
    //   • sched:asOfDataDate stamps every activity with the snapshot's data
    //     date so per-activity property-pair constraints (sh:lessThan,
    //     sh:greaterThanOrEquals) can compare against it without a SPARQL
    //     cross-graph traversal. Tiny duplication, big shape simplicity.
    const effFinish = a.actualEnd ?? a.end;
    if (effFinish) addDate(store, aIri, SCHED("effectiveFinish"), effFinish);
    if (effectiveDataDate) addDate(store, aIri, SCHED("asOfDataDate"), effectiveDataDate);

    // Task type — typed instance of an enum individual.
    if (a.taskType && TASK_TYPE_WHITELIST.has(a.taskType)) {
      store.addQuad(quad(aIri, SCHED("taskType"), SCHED(a.taskType)));
    }

    // Constraint — instantiate an anonymous constraint of the right subclass.
    // We also emit the raw P6 code as a literal on the activity so Phase 4
    // shapes can use a single-line `sh:in (...)` check instead of having to
    // dereference the constraint sub-resource. Both representations are kept
    // (typed sub-resource + raw code literal) — the sub-resource is the
    // semantically meaningful one, the literal is the SHACL convenience.
    if (a.constraintType) {
      addStr(store, aIri, SCHED("constraintCode"), a.constraintType);
    }
    if (a.constraintType && CONSTRAINT_MAP[a.constraintType]) {
      const cIri = namedNode(`${aIri.value}/constraint`);
      store.addQuad(quad(cIri, RDF("type"), SCHED(CONSTRAINT_MAP[a.constraintType])));
      store.addQuad(quad(aIri, SCHED("constraint"), cIri));
      if (a.constraintDate) addDate(store, cIri, SCHED("constraintDate"), a.constraintDate);
      cstrCount++;
    }
  }

  // ── Relationships (only present on XER uploads; CSV path skips) ──────────
  // Real P6 exports declare each edge from both endpoints (A.successors lists
  // B, B.predecessors lists A). We harvest both directions and dedupe by
  // (pred, succ, type) so an upload that only populates ONE side still
  // produces a complete relationship graph — otherwise SHACL would mis-flag
  // half of the schedule as missing-successor purely from ingest asymmetry,
  // while the TS engine (which reads array lengths on each endpoint) would
  // not. Lag is taken from whichever side declares it first; if both sides
  // disagree the predecessor-side wins (P6 stores it once per relationship).
  const seenRels = new Set<string>();
  const recordRel = (predCode: string, sucCode: string, p: SweepRelationship) => {
    if (!predCode || !sucCode) return;
    const relType = REL_TYPE_MAP[p.type ?? "FS"] ?? "FinishToStart";
    const key = `${predCode}|${sucCode}|${relType}`;
    if (seenRels.has(key)) return;
    seenRels.add(key);
    const predIri = activityIri(snapshot.id, predCode);
    const sucIri  = activityIri(snapshot.id, sucCode);
    const rIri    = relationshipIri(snapshot.id, predCode, sucCode, relType);
    // Same reason as activities: explicit superclass type so SHACL shapes
    // targeting sched:Relationship find every link without subclass inference.
    store.addQuad(quad(rIri, RDF("type"), SCHED("Relationship")));
    store.addQuad(quad(rIri, RDF("type"), SCHED(relType)));
    store.addQuad(quad(rIri, SCHED("predecessor"), predIri));
    store.addQuad(quad(rIri, SCHED("successor"),   sucIri));
    if (p.lagHours != null) addDec(store, rIri, SCHED("lagHours"), p.lagHours);
    store.addQuad(quad(sIri, SCHED("hasRelationship"), rIri));
    relCount++;
  };
  for (const a of activities) {
    const code = (a.code ?? "").trim();
    if (!code) continue;
    if (Array.isArray(a.predecessors)) {
      for (const p of a.predecessors as SweepRelationship[]) {
        if (p?.taskCode) recordRel(p.taskCode, code, p);
      }
    }
    if (Array.isArray(a.successors)) {
      for (const s of a.successors as SweepRelationship[]) {
        if (s?.taskCode) recordRel(code, s.taskCode, s);
      }
    }
  }

  return {
    store,
    snapshotIRI: sIri.value,
    counts: {
      activities: actCount, milestones: mileCount,
      relationships: relCount, constraints: cstrCount,
      triples: store.size,
    },
  };
}

/** Serialize a store as Turtle. Async because n3.Writer is callback-based. */
export function storeToTurtle(store: Store, prefixes?: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new Writer({
      prefixes: {
        sched: "https://guardianposse.qs/ns/schedule#",
        prov:  "http://www.w3.org/ns/prov#",
        xsd:   "http://www.w3.org/2001/XMLSchema#",
        rdf:   "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
        ...prefixes,
      },
    });
    writer.addQuads(store.getQuads(null, null, null, null));
    writer.end((err: Error | null, result: string) => err ? reject(err) : resolve(result));
  });
}

// ── tiny helpers ────────────────────────────────────────────────────────────
function addStr(store: Store, s: any, p: any, v: string) {
  store.addQuad(quad(s, p, literal(v)));
}
function addDec(store: Store, s: any, p: any, v: number | string) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return;
  store.addQuad(quad(s, p, literal(String(n), XSD("decimal"))));
}
function addDate(store: Store, s: any, p: any, v: string) {
  // Normalize to ISO-8601 xsd:dateTime; leave the literal alone if it can't be parsed.
  const d = new Date(v);
  const iso = Number.isFinite(d.getTime()) ? d.toISOString() : v;
  store.addQuad(quad(s, p, literal(iso, XSD("dateTime"))));
}

// Suppress unused-warning on Quad_Object so future helpers can extend without rewiring.
void (null as unknown as Quad_Object);
