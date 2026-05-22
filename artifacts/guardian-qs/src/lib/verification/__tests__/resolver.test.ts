// Phase 4A — Recursive parent-shape resolver test.
//
// Phase 2 shapes only nest one hop deep (NodeShape → sh:property [...]).
// Phase 4 will introduce shapes that violate from deeper structures:
//   • sh:and / sh:or list members
//   • sh:sparql blocks
//   • sh:qualifiedValueShape
// SHACL reports sourceShape as the *innermost* blank node that owned the
// failed constraint — if we don't walk up to the named root, the UI
// buckets findings under a blank id (`_:n3-7`) instead of the human name.
//
// This test builds a synthetic shape that forces a violation to originate
// inside a sh:and RDF list and asserts the runner labels the bucket with
// the outer named NodeShape.
import { describe, it, expect } from "vitest";
import { parseTurtle } from "../store";
import { verifySchedule, buildParentShapeMap } from "../validate";

const SHAPES = `
@prefix sh:    <http://www.w3.org/ns/shacl#> .
@prefix xsd:   <http://www.w3.org/2001/XMLSchema#> .
@prefix sched: <https://guardianposse.qs/ns/schedule#> .
@prefix dcma:  <https://guardianposse.qs/ns/dcma-shapes#> .

# Outer NodeShape with sh:and of TWO inline property shapes — the failing
# constraint will live two hops deep (NodeShape → sh:and list cons cell →
# list member NodeShape → sh:property [...]).
dcma:Test-Nested a sh:NodeShape ;
    sh:targetClass sched:Activity ;
    sh:and (
        [ sh:property [ sh:path sched:taskCode ; sh:minCount 1 ] ]
        [ sh:property [ sh:path sched:percentComplete ; sh:minCount 1 ; sh:maxInclusive 100 ] ]
    ) .
`;

const DATA = `
@prefix sched: <https://guardianposse.qs/ns/schedule#> .
@prefix xsd:   <http://www.w3.org/2001/XMLSchema#> .

# Activity violates both branches of the sh:and: missing taskCode AND
# percentComplete is 150 (> 100). Both violations sit deep inside the and-list.
<https://x.test/activity/BAD> a sched:Activity ;
    sched:percentComplete "150"^^xsd:decimal .
`;

describe("Phase 4A — recursive parent-shape resolver", () => {
  it("buckets violations from inside sh:and lists under the outer NodeShape", async () => {
    const shapes = parseTurtle(SHAPES);
    const data   = parseTurtle(DATA);
    const report = await verifySchedule(data, shapes);

    expect(report.conforms).toBe(false);
    // Every finding should be bucketed under the named outer shape, not
    // an opaque blank-node id.
    for (const b of report.buckets) {
      expect(b.label).toBe("Test-Nested");
      expect(b.shape).toBe("https://guardianposse.qs/ns/dcma-shapes#Test-Nested");
    }
  });

  // ── Direct map tests ─────────────────────────────────────────────────────
  // We exercise buildParentShapeMap directly so we can cover sh:sparql and
  // sh:qualifiedValueShape ancestry without needing rdf-validate-shacl to
  // execute SPARQL constraints (which has its own setup requirements).
  it("maps inline sh:sparql blank nodes to the outer NodeShape", () => {
    const shapes = parseTurtle(`
@prefix sh:    <http://www.w3.org/ns/shacl#> .
@prefix sched: <https://guardianposse.qs/ns/schedule#> .
@prefix dcma:  <https://guardianposse.qs/ns/dcma-shapes#> .
dcma:Test-Sparql a sh:NodeShape ;
    sh:targetClass sched:Activity ;
    sh:sparql [
        sh:message "test sparql" ;
        sh:select "SELECT $this WHERE { $this ?p ?o }" ;
    ] .
`);
    const map = buildParentShapeMap(shapes);
    const target = "https://guardianposse.qs/ns/dcma-shapes#Test-Sparql";
    // Every blank node in the graph should resolve to the named outer shape.
    const blanks = new Set<string>();
    for (const q of shapes) {
      if (q.subject.termType === "BlankNode") blanks.add(q.subject.value);
    }
    expect(blanks.size).toBeGreaterThan(0);
    for (const b of blanks) expect(map.get(b)).toBe(target);
  });

  it("maps sh:qualifiedValueShape descendants to the outer NodeShape", () => {
    const shapes = parseTurtle(`
@prefix sh:    <http://www.w3.org/ns/shacl#> .
@prefix sched: <https://guardianposse.qs/ns/schedule#> .
@prefix dcma:  <https://guardianposse.qs/ns/dcma-shapes#> .
dcma:Test-QVS a sh:NodeShape ;
    sh:targetClass sched:Activity ;
    sh:property [
        sh:path sched:status ;
        sh:qualifiedMinCount 1 ;
        sh:qualifiedValueShape [ sh:hasValue "TK_Complete" ] ;
    ] .
`);
    const map = buildParentShapeMap(shapes);
    const target = "https://guardianposse.qs/ns/dcma-shapes#Test-QVS";
    const blanks = new Set<string>();
    for (const q of shapes) {
      if (q.subject.termType === "BlankNode") blanks.add(q.subject.value);
    }
    // The sh:property block, the inner sh:qualifiedValueShape blank node
    // and anything nested inside it all bucket under Test-QVS.
    expect(blanks.size).toBeGreaterThanOrEqual(2);
    for (const b of blanks) expect(map.get(b)).toBe(target);
  });

  it("does not promote arbitrary NamedNode subjects to roots", () => {
    // A NamedNode that is the subject of an sh:* predicate but is NOT a
    // SHACL shape (no rdf:type sh:NodeShape, no sh:target*) must not be
    // treated as a root — otherwise its descendants could steal ownership
    // of blank nodes from real shapes that share helper components.
    const shapes = parseTurtle(`
@prefix sh:    <http://www.w3.org/ns/shacl#> .
@prefix sched: <https://guardianposse.qs/ns/schedule#> .
@prefix dcma:  <https://guardianposse.qs/ns/dcma-shapes#> .
@prefix ex:    <https://example.org/> .

# Real NodeShape — must be a root.
dcma:Real a sh:NodeShape ;
    sh:targetClass sched:Activity ;
    sh:property [ sh:path sched:status ; sh:minCount 1 ] .

# Decoy: NamedNode with sh:* predicates but no shape typing/target — must
# NOT be treated as a root. (Synthetic — wouldn't appear in well-formed
# shapes, but we want the resolver defensive against config noise.)
ex:NotAShape sh:message "stray annotation" .
`);
    const map = buildParentShapeMap(shapes);
    // Anything we did map must be owned by the real shape only.
    for (const owner of map.values()) {
      expect(owner).toBe("https://guardianposse.qs/ns/dcma-shapes#Real");
    }
  });
});
