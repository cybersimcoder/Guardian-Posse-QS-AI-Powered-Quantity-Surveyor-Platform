// Smoke test for Phase 1.1 — proves the RDF stack loads and the ontology
// parses without errors. If this passes we know n3 + Vite raw imports work
// end-to-end, so subsequent chunks (transformer, SHACL) have a foundation.
import { describe, it, expect } from "vitest";
import { loadOntology, storeStats, SCHED } from "..";

describe("verification stack — Phase 1.1 smoke", () => {
  it("loads the Guardian QS schedule ontology without parser errors", () => {
    const store = loadOntology();
    const stats = storeStats(store);
    expect(stats.triples).toBeGreaterThan(20);
    expect(stats.subjects).toBeGreaterThan(5);
  });

  it("declares the core sched: classes the rest of the layer depends on", () => {
    const store = loadOntology();
    const required = ["Schedule", "Activity", "Milestone", "Relationship",
                      "FinishToStart", "StartToStart", "FinishToFinish", "StartToFinish"];
    for (const cls of required) {
      const matches = store.getQuads(SCHED(cls), null, null, null);
      expect(matches.length, `expected sched:${cls} to be declared`).toBeGreaterThan(0);
    }
  });

  it("declares the namespace IRI we use everywhere else", () => {
    expect(SCHED.iri).toBe("https://guardianposse.qs/ns/schedule#");
    expect(SCHED("Activity").value).toBe("https://guardianposse.qs/ns/schedule#Activity");
  });
});
