import { describe, expect, it } from "vitest";
import { cmmcInventoryDraft } from "./cmmcInventoryDraft";

const artifact = { id: "a", projectId: 7, filename: "Host observation", sha256: "a".repeat(64),
  sourceType: "collector", collectedAt: "2026-11-06T00:00:00Z",
  links: [{ controlId: "CM.L2-3.4.1", state: "accepted", reviewedAt: "2026-11-06T00:00:00Z" }] };
describe("CMMC inventory drafts", () => {
  it("documents actual records and reviewed links without declaring compliance", () => {
    const draft = cmmcInventoryDraft("7", "Pilot", [artifact], "2026-11-06T00:00:00Z");
    expect(draft).toContain(artifact.sha256);
    expect(draft).toContain("CM.L2-3.4.1: mapping accepted");
    expect(draft).toContain("Assessment status: NOT ASSESSED");
    expect(draft).toContain("does not re-read artifact bytes");
    expect(draft).not.toContain("110 controls satisfied");
  });
  it("reports an empty inventory as missing evidence, not failed controls", () => {
    expect(cmmcInventoryDraft("7", "Pilot", [], "now")).toContain("No implementation or assessment conclusion");
  });
  it("blocks cross-project source data", () => {
    expect(() => cmmcInventoryDraft("8", "Other", [artifact], "now")).toThrow("Cross-project");
  });
  it("requires a valid project and neutralizes heading line injection", () => {
    expect(() => cmmcInventoryDraft("", "Pilot", [], "now")).toThrow("authorized project");
    expect(cmmcInventoryDraft("7", "Pilot\n# forged", [], "now")).not.toContain("\n# forged");
  });
});
