// Phase 2.2 — SHACL runner + report aggregator.
//
// Wraps rdf-validate-shacl behind a tight API so callers (UI, parity tests,
// exports) get back a JSON-friendly verification report instead of a raw RDF
// validation graph. Aggregates per-shape so the dashboard can render one
// row per check, mirroring the DCMA-14 layout.
import SHACLValidator from "rdf-validate-shacl";
import rdf from "@zazuko/env";
import type { Store } from "n3";
import { parseTurtle } from "./store";
import dcmaShapesTtl from "./shapes/dcma.ttl?raw";

/** Convert an n3.Store into a Zazuko-env Dataset.
 *
 *  rdf-validate-shacl 0.6.x internally calls `factory.clownface(...)` and
 *  `factory.termMap(...)`, which only exist on the @zazuko/env "environment"
 *  factory (rdf-ext alone is insufficient). Critically, we must *re-mint*
 *  every term through the env factory — n3's Term instances have a
 *  different prototype chain, so SHACL's `term.equals()` checks against
 *  shape declarations like `sh:targetClass sched:Activity` silently miss
 *  if we just shove n3 quads into an env dataset. Re-minting via
 *  factory.namedNode / .literal / .blankNode aligns everything. */
function toRdfExtDataset(store: Store) {
  const env = rdf as any;
  const ds  = env.dataset();
  for (const q of store) {
    ds.add(env.quad(
      mintTerm(env, q.subject),
      mintTerm(env, q.predicate),
      mintTerm(env, q.object),
      q.graph?.termType === "DefaultGraph" ? undefined : mintTerm(env, q.graph),
    ));
  }
  return ds;
}

function mintTerm(env: any, t: any): any {
  switch (t.termType) {
    case "NamedNode":   return env.namedNode(t.value);
    case "BlankNode":   return env.blankNode(t.value);
    case "Literal":     return env.literal(t.value, t.language || (t.datatype ? env.namedNode(t.datatype.value) : undefined));
    case "DefaultGraph":return env.defaultGraph();
    default:            return env.namedNode(t.value);
  }
}

export type ShaclSeverity = "violation" | "warning" | "info";

export interface ShaclFinding {
  focusNode:   string;   // IRI of the offending activity/relationship
  path?:       string;   // property path, if applicable
  message:     string;
  severity:    ShaclSeverity;
  sourceShape: string;   // shape IRI — used as the bucket key
}

export interface ShaclShapeBucket {
  shape:        string;          // shape IRI (e.g. dcma:Leads)
  label:        string;          // short local name ("Leads")
  severity:     ShaclSeverity;   // most severe finding in the bucket
  findingCount: number;
  /** Capped sample for UI/print rendering (full list available in `findings`). */
  sample:       ShaclFinding[];
  findings:     ShaclFinding[];
}

export interface ShaclReport {
  conforms:        boolean;
  totalFindings:   number;
  /** Aggregated per shape, ordered by the order shapes appear in the TTL. */
  buckets:         ShaclShapeBucket[];
  /** Flat list for power users and the parity test. */
  findings:        ShaclFinding[];
  /** Mostly for diagnostics in the verification panel. */
  shapesGraphSize: number;
  dataGraphSize:   number;
  durationMs:      number;
}

/** Lazily-parsed default shapes graph (DCMA #1, #2, #3). */
let _dcmaShapes: Store | null = null;
function dcmaShapes(): Store {
  if (!_dcmaShapes) _dcmaShapes = parseTurtle(dcmaShapesTtl);
  return _dcmaShapes;
}

/** Build a map from inline anonymous PropertyShape (blank-node id) to its
 *  parent NodeShape IRI. SHACL violation reports point `sh:sourceShape` at
 *  whichever shape directly carried the failing constraint — for our shape
 *  design that's usually the inline `sh:property [...]`, whose IRI is a
 *  blank node like `_:n3-2`. We resolve up to the named NodeShape so the
 *  UI can bucket findings by human-meaningful check names. */
function buildParentShapeMap(shapesGraph: Store): Map<string, string> {
  const map = new Map<string, string>();
  const SH_PROPERTY = "http://www.w3.org/ns/shacl#property";
  for (const q of shapesGraph) {
    if (q.predicate.value === SH_PROPERTY) {
      map.set(q.object.value, q.subject.value);
    }
  }
  return map;
}

/**
 * Run SHACL validation against `data`. If `shapes` is omitted, the bundled
 * DCMA Phase-2.1 shapes are used. The report buckets are aggregated and
 * ready for direct UI rendering.
 */
export async function verifySchedule(data: Store, shapes?: Store): Promise<ShaclReport> {
  const t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
  const shapesGraph = shapes ?? dcmaShapes();
  const shapesDs    = toRdfExtDataset(shapesGraph);
  const dataDs      = toRdfExtDataset(data);
  // rdf-validate-shacl is dual-typed for ES + CJS; coerce defensively.
  const ValidatorCtor: any = (SHACLValidator as any).default ?? SHACLValidator;
  const validator = new ValidatorCtor(shapesDs, { factory: rdf as any });
  // validate() is async in rdf-validate-shacl 0.6.x — returns a Promise<ValidationReport>.
  // Treating it synchronously silently yields a "report" with all-undefined getters.
  const report = await validator.validate(dataDs);

  const parentShape = buildParentShapeMap(shapesGraph);
  const findings: ShaclFinding[] = [];
  const results: any[] = Array.isArray(report.results) ? report.results : [...(report.results ?? [])];
  for (const r of results) {
    const raw = r.sourceShape?.value ?? "";
    // If sourceShape is an anonymous inline PropertyShape, walk up to the
    // named NodeShape that declared it so buckets are keyed by check name.
    const sourceShape = parentShape.get(raw) ?? raw;
    findings.push({
      focusNode:   r.focusNode?.value ?? "",
      path:        r.path?.value,
      message:     (r.message && r.message[0]?.value) || "SHACL constraint violation",
      severity:    severityFromIri(r.severity?.value),
      sourceShape,
    });
  }

  // Aggregate by shape IRI, preserving TTL declaration order via the labels
  // we know live in shapes/dcma.ttl. Unknown shapes (from custom shape sets)
  // are appended at the end in the order first seen.
  const order = ["Logic-Predecessor", "Logic-Successor", "Leads", "Lags"];
  const byShape = new Map<string, ShaclShapeBucket>();
  for (const f of findings) {
    let bucket = byShape.get(f.sourceShape);
    if (!bucket) {
      bucket = {
        shape:        f.sourceShape,
        label:        localName(f.sourceShape),
        severity:     f.severity,
        findingCount: 0,
        sample:       [],
        findings:     [],
      };
      byShape.set(f.sourceShape, bucket);
    }
    bucket.findings.push(f);
    bucket.findingCount++;
    if (bucket.sample.length < 10) bucket.sample.push(f);
    // Escalate severity: violation > warning > info.
    if (rank(f.severity) > rank(bucket.severity)) bucket.severity = f.severity;
  }

  const buckets = [...byShape.values()].sort((a, b) => {
    const ai = order.indexOf(a.label); const bi = order.indexOf(b.label);
    if (ai === -1 && bi === -1) return a.label.localeCompare(b.label);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return {
    conforms:        report.conforms,
    totalFindings:   findings.length,
    buckets,
    findings,
    shapesGraphSize: shapesGraph.size,
    dataGraphSize:   data.size,
    durationMs:      Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0),
  };
}

// ── helpers ────────────────────────────────────────────────────────────────
function severityFromIri(iri?: string): ShaclSeverity {
  if (!iri) return "violation";
  if (iri.endsWith("Warning")) return "warning";
  if (iri.endsWith("Info"))    return "info";
  return "violation";
}
function rank(s: ShaclSeverity) { return s === "violation" ? 3 : s === "warning" ? 2 : 1; }
function localName(iri: string): string {
  const hashIdx = iri.lastIndexOf("#");
  const slashIdx = iri.lastIndexOf("/");
  return iri.slice(Math.max(hashIdx, slashIdx) + 1) || iri;
}
