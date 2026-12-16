import { describe, expect, it, vi } from "vitest";
import { scoutPrintHtml, scoutSnapshotText, loadScoutSnapshot, type ScoutSnapshot } from "./scoutPresentation";
import * as api from "./api";
vi.mock("./api", () => ({
  getScout: vi.fn(), listAccomplishments: vi.fn(), listQualifications: vi.fn(), listQuestions: vi.fn(),
}));
const snapshot: ScoutSnapshot = {
  scout: { id: 7, name: "<script>bad()</script>", roleTitle: "Engineer", brief: "Saved brief",
    requirements: "License required", vertical: "nuclear", tagsJson: [], weightsJson: {}, status: "active",
    createdAt: "", updatedAt: "", performanceDescriptionJson: {
      workRelationships: { supervisors: "Team lead", subordinates: "", customers: "Client" },
      conditions: { careerPath: "", workNature: "", schedule: "Days", tools: "", environment: "", security: "", salary: "", benefits: "" },
    } },
  accomplishments: [{ id: 1, sequenceId: 7, name: "Deliver", criteriaCategoriesJson: ["quality"],
    criteriaText: "Meet standards", timePct: 80, orderIdx: 0, createdAt: "", updatedAt: "" }],
  qualifications: [{ id: 2, sequenceId: 7, kind: "must", outputNoun: "Licensed engineer", proficiency: "Advanced",
    bemCell: "K", signalPattern: "license", weight: 8, orderIdx: 0, accomplishmentId: 1, createdAt: "", updatedAt: "" }],
  questions: [{ qualificationId: 2, questions: [{ id: 3, qualificationId: 2, prompt: "Describe your work",
    ratingAnchorsJson: [{ score: 5, anchor: "Specific evidence" }], orderIdx: 0, createdAt: "" }] }],
  capturedAt: "2026-10-05T01:00:00Z",
};
describe("saved scout presentation", () => {
  it("includes saved data from every tab and keeps hiring authority bounded", () => {
    const text = scoutSnapshotText(snapshot);
    for (const part of ["Saved brief", "License required", "Team lead", "Days", "80%", "quality",
      "Meet standards", "MUST: Licensed engineer", "weight 8", "Describe your work",
      "Rating 5: Specific evidence", "not a hiring decision"]) expect(text).toContain(part);
  });
  it("escapes user-authored markup in the complete print document", () => {
    const html = scoutPrintHtml(snapshot);
    expect(html).not.toContain("<script>bad()");
    expect(html).toContain("&lt;script&gt;bad()");
    expect(html).toContain("white-space:pre-wrap");
    expect(html).toContain("window.print()");
  });
  it("does not silently turn missing sections into evidence", () => {
    const text = scoutSnapshotText({ ...snapshot, accomplishments: [], qualifications: [], questions: [],
      scout: { ...snapshot.scout, performanceDescriptionJson: null } });
    expect(text).toContain("PERFORMANCE DESCRIPTION\nNot recorded");
    expect(text).toContain("ACCOMPLISHMENTS\nNone recorded");
  });
  it("fetches all interview questions independently of the selected UI tab", async () => {
    vi.mocked(api.getScout).mockResolvedValue({ sequence: snapshot.scout });
    vi.mocked(api.listAccomplishments).mockResolvedValue({ accomplishments: snapshot.accomplishments });
    vi.mocked(api.listQualifications).mockResolvedValue({ qualifications: snapshot.qualifications });
    vi.mocked(api.listQuestions).mockResolvedValue({ questions: snapshot.questions[0].questions });
    expect((await loadScoutSnapshot(7)).questions).toEqual(snapshot.questions);
    expect(api.listQuestions).toHaveBeenCalledWith(2);
  });
  it("refuses a partial snapshot when a section cannot be read", async () => {
    vi.mocked(api.getScout).mockResolvedValue({ sequence: snapshot.scout });
    vi.mocked(api.listAccomplishments).mockResolvedValue({ accomplishments: snapshot.accomplishments });
    vi.mocked(api.listQualifications).mockResolvedValue({ qualifications: snapshot.qualifications });
    vi.mocked(api.listQuestions).mockRejectedValueOnce(new Error("unauthorized"));
    await expect(loadScoutSnapshot(7)).rejects.toThrow("unauthorized");
  });
});