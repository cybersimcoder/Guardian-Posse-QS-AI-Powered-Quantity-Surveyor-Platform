import { describe, expect, it } from "vitest";
import { captureCmmcInventory, renderCmmcInventory } from "./cmmcInventorySnapshot.js";
import { hash } from "./cmmcCollaborativeDocuments.js";
const date = new Date("2026-11-06T12:00:00Z");
const artifact = { id: "fixture", ownerEmail: "operator@example.test", projectId: 7,
  originalFilename: "<script>untrusted</script>", sha256: "a".repeat(64), sizeBytes: 20,
  sourceType: "collector", createdAt: date, updatedAt: date };
const mapping = { artifactId: "fixture", controlId: "CM.L2-3.4.1", framework: "cmmc-l2",
  state: "suggested", reviewedBy: null, reviewedAt: null };
const capture = (artifacts = [artifact], mappings = [mapping]) =>
  captureCmmcInventory(7, artifact.ownerEmail, artifacts, mappings, date.toISOString());
describe("retained CMMC evidence inventory", () => {
  it("retains exact source preimages and review state without claiming compliance", () => {
    const snapshot = capture();
    expect(hash(snapshot.inventoryJson)).toBe(snapshot.sourceSnapshotSha256);
    expect(JSON.parse(snapshot.inventoryJson).artifacts[0].mappings[0].state).toBe("suggested");
    expect(snapshot.assessmentStatus).toBe("NOT_ASSESSED");
    const html = renderCmmcInventory(snapshot);
    expect(html).toContain("DRAFT — NOT ASSESSED");
    expect(html).not.toContain("<script>");
    expect(renderCmmcInventory(JSON.parse(JSON.stringify(snapshot)))).toBe(html);
  });
  it("preserves the historical snapshot after source metadata changes", () => {
    const before = capture();
    const after = capture([artifact], [{ ...mapping, state: "accepted", reviewedAt: date }]);
    expect(after.sourceSnapshotSha256).not.toBe(before.sourceSnapshotSha256);
    expect(before.inventoryJson).toContain('"state":"suggested"');
    expect(() => renderCmmcInventory({ ...before, inventoryJson: after.inventoryJson })).toThrow(/checksum/);
  });
  it("rejects another owner, another project and foreign mappings", () => {
    expect(() => capture([{ ...artifact, ownerEmail: "other@example.test" }])).toThrow(/out-of-scope/);
    expect(() => capture([{ ...artifact, projectId: 8 }])).toThrow(/out-of-scope/);
    expect(() => capture([artifact], [{ ...mapping, artifactId: "foreign" }])).toThrow(/out-of-scope/);
  });
  it("documents a genuinely empty source without inventing a control failure", () => {
    expect(JSON.parse(capture([], []).inventoryJson).artifacts).toEqual([]);
    expect(capture([], []).limitations.join(" ")).toContain("not a failed-control");
  });
});
