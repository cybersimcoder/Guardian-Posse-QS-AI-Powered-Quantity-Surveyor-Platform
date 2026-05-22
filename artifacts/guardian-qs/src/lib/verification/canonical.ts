// Phase 5 — Content-addressable snapshot hashing.
//
// Two uploads that produce identical RDF must produce identical storage
// keys (idempotent saves, no duplicate history rows on re-upload). We
// achieve this by serializing the store's quads to N-Quad lines, sorting
// them alphabetically, joining with "\n", and SHA-256-ing the bytes.
//
// Why not just hash `storeToTurtle(store)` output? n3.Writer's output
// order is not guaranteed deterministic across runs (it depends on the
// Store's internal indexing order). Sorted N-Quads are the closest cheap
// approximation to URDNA2015 canonicalization — sufficient for our use
// case (same input activities array → same hash) without pulling in a
// heavyweight canonicalization library.
//
// Limitation: blank nodes get distinct labels per parse, so two
// semantically-equivalent stores with blank nodes can hash differently.
// `scheduleToRdf` (transform.ts) emits NO blank nodes — every activity,
// relationship and constraint gets a named IRI — so this limitation
// doesn't apply to our pipeline.
import type { Store, Quad } from "n3";

/** Stable N-Quad serialization for one quad. Includes the graph term for
 *  non-default graphs (true N-Quads format) — omitting it would cause
 *  triples in distinct named graphs to collide to the same line. */
function quadToNQuad(q: Quad, rewriteIri: (s: string) => string): string {
  const base = `${termToNT(q.subject, rewriteIri)} ${termToNT(q.predicate, rewriteIri)} ${termToNT(q.object, rewriteIri)}`;
  return q.graph.termType === "DefaultGraph"
    ? `${base} .`
    : `${base} ${termToNT(q.graph, rewriteIri)} .`;
}

function termToNT(t: any, rewriteIri: (s: string) => string): string {
  if (t.termType === "NamedNode") return `<${rewriteIri(t.value)}>`;
  if (t.termType === "BlankNode") return `_:${t.value}`;
  if (t.termType === "Literal") {
    const v = t.value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r");
    if (t.language) return `"${v}"@${t.language}`;
    if (t.datatype && t.datatype.value !== "http://www.w3.org/2001/XMLSchema#string") {
      return `"${v}"^^<${t.datatype.value}>`;
    }
    return `"${v}"`;
  }
  return `"${String(t.value)}"`;
}

export interface CanonicalHashOptions {
  /** Subject IRIs to exclude from the hash. Used for content-addressable
   *  snapshot keys: the snapshot node itself carries volatile metadata
   *  (uploadedAt, filename, generated id) that would change the hash on
   *  re-upload of identical activity content. Triples whose SUBJECT is
   *  in this list are dropped before hashing.
   *
   *  Note: this only filters triples that have the excluded IRI as
   *  subject — triples about activities/relationships that happen to
   *  *reference* the snapshot (e.g. `act sched:partOf snapshotIRI`) are
   *  retained, since their object value is content-derivable from the
   *  data and stays stable across uploads. */
  excludeSubjects?: string[];

  /** Substring rewrites applied to every IRI (subject/predicate/object/
   *  graph) before hashing. Needed because `scheduleToRdf` embeds the
   *  volatile snapshot id into ALL entity IRIs
   *  (`.../snapshot/<id>/activity/<code>` etc.) — so two re-uploads of
   *  identical schedule content produce entirely different graphs whose
   *  every triple has different subject/object IRIs. excludeSubjects
   *  alone can't normalize that. Passing
   *  `[{ search: "/snapshot/<id>/", replaceWith: "/snapshot/__/" }]`
   *  collapses the IRI space to a content-stable form.
   *
   *  Rewrites are applied in order, only to IRI string values. Literals
   *  are untouched — those carry the data, not the identity. */
  normalizeIris?: Array<{ search: string; replaceWith: string }>;
}

/** SHA-256 hex digest of the store's canonical N-Quad form. */
export async function canonicalHash(
  store: Store,
  options: CanonicalHashOptions = {},
): Promise<string> {
  const exclude = new Set(options.excludeSubjects ?? []);
  const rewrites = options.normalizeIris ?? [];
  const rewriteIri = rewrites.length === 0
    ? (s: string) => s
    : (s: string) => {
        let out = s;
        for (const r of rewrites) out = out.split(r.search).join(r.replaceWith);
        return out;
      };
  // Exclusion checks the ORIGINAL subject value (caller passes the real
  // IRI). Rewrites apply at serialization time only.
  const quads = store.getQuads(null, null, null, null);
  const lines: string[] = [];
  for (const q of quads) {
    if (exclude.has(q.subject.value)) continue;
    lines.push(quadToNQuad(q, rewriteIri));
  }
  lines.sort();
  const data = new TextEncoder().encode(lines.join("\n"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
