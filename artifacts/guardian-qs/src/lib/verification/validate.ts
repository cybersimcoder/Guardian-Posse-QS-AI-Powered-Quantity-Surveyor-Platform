// Phase 2.2 — SHACL runner + report aggregator.
//
// Wraps rdf-validate-shacl behind a tight API so callers (UI, parity tests,
// exports) get back a JSON-friendly verification report instead of a raw RDF
// validation graph. Aggregates per-shape so the dashboard can render one
// row per check, mirroring the DCMA-14 layout.
import SHACLValidator from "rdf-validate-shacl";
// IMPORTANT: import the `/web` entry, not the default.
// `@zazuko/env` (default) pulls in `lib/DatasetFactoryExt.js` →
// `lib/serialize.js` → Node-only `stream` + `get-stream`. That works
// under Vite dev (silent externalization) but breaks `vite build` with
// `"Transform" is not exported by "__vite-browser-external"`.
// `@zazuko/env/web` uses the non-Ext dataset and skips the serialize
// path entirely. The Environment surface we touch (dataset(), quad(),
// namedNode(), literal(), blankNode(), termMap, clownface) is identical.
import rdf from "@zazuko/env/web";
import type { Store } from "n3";
import { parseTurtle } from "./store";
import dcmaShapesTtl from "./shapes/dcma.ttl?raw";
import { runSparqlSynthesizers } from "./synthesizers";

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
  /** True when the finding came from a JS-evaluated SPARQL synthesizer
   *  (see synthesizers.ts) rather than from the native SHACL engine.
   *  Surfaced in the UI as a provenance badge so reviewers can audit
   *  which checks went through which validation path. */
  synthesized?: boolean;
}

export interface ShaclShapeBucket {
  shape:        string;          // shape IRI (e.g. dcma:Leads)
  label:        string;          // short local name ("Leads")
  severity:     ShaclSeverity;   // most severe finding in the bucket
  findingCount: number;
  /** Capped sample for UI/print rendering (full list available in `findings`). */
  sample:       ShaclFinding[];
  findings:     ShaclFinding[];
  /** True iff every finding in this bucket was produced by a synthesizer. */
  synthesized:  boolean;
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

/** Build a map from any anonymous (blank-node) shape reachable from a named
 *  NodeShape to that NodeShape's IRI. SHACL violation reports point
 *  `sh:sourceShape` at whichever shape directly carried the failing
 *  constraint — which can be:
 *    • the inline `sh:property [...]` block,         (Phase 2 shapes)
 *    • a member of an `sh:and/or/xone` RDF list,     (Phase 4 shapes)
 *    • an inline `sh:sparql [...]` constraint,        (Phase 4C shapes)
 *    • or a nested combination of all of the above.
 *  We DFS from every named subject in the shapes graph, walking through
 *  every shape-carrier predicate AND through RDF list cons cells, recording
 *  every blank node we visit → the root named ancestor. A visited-set
 *  guards against malformed shape cycles. */
export function buildParentShapeMap(shapesGraph: Store): Map<string, string> {
  const SH = "http://www.w3.org/ns/shacl#";
  const RDF_FIRST = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
  const RDF_REST  = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";
  const RDF_NIL   = "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil";
  // Predicates whose object is itself a SHACL shape (or, for and/or/xone, an
  // RDF list of shapes). Following these from a named NodeShape transitively
  // enumerates every blank-node shape "owned" by that named shape.
  const SHAPE_CARRIERS = new Set([
    SH + "property", SH + "node", SH + "not",
    SH + "and", SH + "or", SH + "xone",
    SH + "qualifiedValueShape", SH + "sparql",
  ]);

  const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const SHAPE_TYPES = new Set([SH + "NodeShape", SH + "PropertyShape", SH + "Shape"]);
  // Predicates that, when present on a NamedNode subject, declare it a SHACL
  // shape (target-* predicates imply NodeShape per SHACL spec §2.1.3.3).
  const SHAPE_DECLARING_PREDS = new Set([
    SH + "targetClass", SH + "targetNode",
    SH + "targetSubjectsOf", SH + "targetObjectsOf",
  ]);

  const map = new Map<string, string>();
  // Roots = NamedNodes that are EITHER explicitly typed as a SHACL shape OR
  // carry a sh:target* predicate. Previously we used any subject of any
  // sh:* predicate — that fan-out would mis-attribute blank-node ownership
  // once shape libraries start sharing named helper components.
  const roots = new Set<string>();
  for (const q of shapesGraph) {
    if (q.subject.termType !== "NamedNode") continue;
    if (q.predicate.value === RDF_TYPE && q.object.termType === "NamedNode" && SHAPE_TYPES.has(q.object.value)) {
      roots.add(q.subject.value);
    } else if (SHAPE_DECLARING_PREDS.has(q.predicate.value)) {
      roots.add(q.subject.value);
    }
  }

  // Pre-build a subject-keyed adjacency list. We can't pass blank-node
  // `.value` strings to N3.Store.getQuads() — N3 indexes blank nodes by
  // their internal id (`_:` + value) which differs from the plain value,
  // and string-keyed lookup silently misses every blank-node subject.
  // Grouping all quads once is also strictly faster than per-node lookups.
  const bySubject = new Map<string, typeof shapesGraph extends Iterable<infer Q> ? Q[] : never>();
  for (const q of shapesGraph) {
    const k = q.subject.termType === "BlankNode" ? `_:${q.subject.value}` : q.subject.value;
    let bucket = bySubject.get(k);
    if (!bucket) { bucket = []; bySubject.set(k, bucket); }
    bucket.push(q as any);
  }
  const keyOf = (o: { termType: string; value: string }) =>
    o.termType === "BlankNode" ? `_:${o.value}` : o.value;

  for (const root of roots) {
    const stack: string[] = [root];
    const visited = new Set<string>([root]);
    while (stack.length) {
      const node = stack.pop()!;
      const quads = bySubject.get(node);
      if (!quads) continue;
      for (const q of quads) {
        const isCarrier = SHAPE_CARRIERS.has(q.predicate.value);
        const isListEdge = q.predicate.value === RDF_FIRST || q.predicate.value === RDF_REST;
        if (!isCarrier && !isListEdge) continue;
        const o = q.object;
        if (o.termType !== "BlankNode" && o.termType !== "NamedNode") continue;
        if (o.termType === "NamedNode" && o.value === RDF_NIL) continue;
        const oKey = keyOf(o);
        if (visited.has(oKey)) continue;
        visited.add(oKey);
        // Only blank nodes need bucketing — named shapes are already roots
        // and resolve to themselves. We index by the plain .value (no `_:`)
        // because that's what rdf-validate-shacl reports in sourceShape.
        if (o.termType === "BlankNode" && !map.has(o.value)) {
          map.set(o.value, root);
        }
        stack.push(oKey);
      }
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

  // Phase 4C — append SPARQL-equivalent findings evaluated in JS against the
  // n3.Store. rdf-validate-shacl@0.6.5 has no sh:SPARQLConstraintComponent
  // validator, so we evaluate the equivalent queries (see synthesizers.ts
  // and the SPARQL specs commented in shapes/dcma.ttl) here and feed the
  // results through the same bucket aggregator. sourceShape IRIs come from
  // the bare NodeShape stubs that dcma.ttl declares for these checks, so
  // bucketing/labelling is uniform with native findings.
  const synthesized = runSparqlSynthesizers(data);
  findings.push(...synthesized);

  // Aggregate by shape IRI, preserving TTL declaration order via the labels
  // we know live in shapes/dcma.ttl. Unknown shapes (from custom shape sets)
  // are appended at the end in the order first seen.
  const order = [
    "Logic-Predecessor", "Logic-Successor", "Leads", "Lags",
    "Relationship-Types",
    "Hard-Constraints", "High-Float", "Negative-Float", "High-Duration",
    "Invalid-Dates", "Missed-Tasks",
  ];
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
        // Optimistic init: starts true, flipped to false on the first
        // non-synthesized finding. A bucket with zero findings stays true
        // but is irrelevant (no findings to show provenance for anyway).
        synthesized:  true,
      };
      byShape.set(f.sourceShape, bucket);
    }
    bucket.findings.push(f);
    bucket.findingCount++;
    if (bucket.sample.length < 10) bucket.sample.push(f);
    // Escalate severity: violation > warning > info.
    if (rank(f.severity) > rank(bucket.severity)) bucket.severity = f.severity;
    // A bucket is "all synthesized" only if every finding is synthesized.
    if (!f.synthesized) bucket.synthesized = false;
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
