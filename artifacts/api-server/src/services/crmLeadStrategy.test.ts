import { describe, expect, it } from "vitest";
import { crmLeadStrategyInput, reviewStrategyEntries, type CrmStrategySourceEntry } from "./crmLeadStrategy.js";

const entry: CrmStrategySourceEntry = {
  id: "test-1", rank: 1, name: "Test Person", company: "Company", title: "Role", email: " test@example.test ",
  disposition: "included", exclusionReason: "",
  proposedStrategy: {
    priority: "A", priorityRationale: "Conversation rationale", relationshipType: "unclassified",
    engagementStrategy: "Proposed pilot", followUpPlan: "After actual email", companyCoordinationNotes: "Lead contact first",
    verificationFlags: [], source: "Fixture",
  },
};
describe("strategy boundary and match review", () => {
  it("matches case/whitespace-normalized email, never company alone", () => {
    const contacts = [{ id: 1, firstName: "Other", lastName: "Name", email: "TEST@example.test" }];
    expect(reviewStrategyEntries([entry], contacts)[0]).toMatchObject({ matchStatus: "matched", candidates: contacts });
    expect(reviewStrategyEntries([{ ...entry, email: "different@example.test" }], contacts)[0].matchStatus).toBe("unmatched");
  });
  it("labels name-only results as suggestions and retains all ambiguous email identities", () => {
    const contacts = [
      { id: 1, firstName: "Test", lastName: "Person", email: "test@example.test" },
      { id: 2, firstName: "Other", lastName: "Person", email: "TEST@example.test" },
    ];
    expect(reviewStrategyEntries([{ ...entry, email: null }], contacts)[0].matchStatus).toBe("suggested");
    const result = reviewStrategyEntries([entry], contacts)[0];
    expect(result.matchStatus).toBe("ambiguous"); expect(result.candidates).toHaveLength(2);
  });
  it("keeps campaign exclusions separate from match identity and never mutates inputs", () => {
    const source = [{ ...entry, disposition: "excluded" as const, exclusionReason: "Campaign only" }];
    const before = JSON.stringify(source);
    expect(reviewStrategyEntries(source, [])[0]).toMatchObject({ disposition: "excluded", matchStatus: "unmatched" });
    expect(JSON.stringify(source)).toBe(before);
  });
  it("separates draft metadata from stage, sending and authority claims", () => {
    expect(crmLeadStrategyInput.safeParse(entry.proposedStrategy).success).toBe(true);
    for (const claimed of ["stage", "sentAt", "isQualified", "isAdmin", "verifiedClerkUserId"]) {
      expect(crmLeadStrategyInput.safeParse({ ...entry.proposedStrategy, [claimed]: "forged" }).success).toBe(false);
    }
  });
});
