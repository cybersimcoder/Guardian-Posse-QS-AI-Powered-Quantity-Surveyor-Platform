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
    const required = [
      // Top-level
      "Project", "Schedule", "Baseline",
      // Activities
      "Activity", "Milestone",
      // Relationship subtypes
      "Relationship", "FinishToStart", "StartToStart", "FinishToFinish", "StartToFinish",
      // Constraint hierarchy
      "Constraint", "HardConstraint", "SoftConstraint",
      "MFO", "MSO", "SNLT", "FNLT", "SNET", "FNET", "MEO", "MEL",
      // Task type enum
      "TaskType", "TT_Task", "TT_Rsrc", "TT_LOE", "TT_Mile", "TT_FinMile", "TT_WBS",
      // Resources / calendars / WBS
      "Resource", "ResourceAssignment", "Calendar", "WBSNode",
    ];
    for (const cls of required) {
      const matches = store.getQuads(SCHED(cls), null, null, null);
      expect(matches.length, `expected sched:${cls} to be declared`).toBeGreaterThan(0);
    }
  });

  it("declares the datatype + object properties needed by the XER transformer", () => {
    const store = loadOntology();
    const required = [
      "hasActivity", "hasRelationship", "predecessor", "successor",
      "taskType", "constraint", "wbsNode", "calendar",
      "lagHours", "totalFloatHours", "percentComplete", "durationHours",
      "plannedStart", "plannedFinish", "actualStart", "actualFinish",
      "baselineStart", "baselineFinish", "constraintDate",
      "isCritical", "taskCode", "taskName", "status",
      "dataDate", "projectStart", "projectFinish", "uploadedAt", "filename",
    ];
    for (const prop of required) {
      const matches = store.getQuads(SCHED(prop), null, null, null);
      expect(matches.length, `expected sched:${prop} to be declared`).toBeGreaterThan(0);
    }
  });

  it("declares the namespace IRI we use everywhere else", () => {
    expect(SCHED.iri).toBe("https://guardianposse.qs/ns/schedule#");
    expect(SCHED("Activity").value).toBe("https://guardianposse.qs/ns/schedule#Activity");
  });
});
