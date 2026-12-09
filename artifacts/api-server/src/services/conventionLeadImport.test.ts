import { describe, it, expect } from "vitest";
import { conventionLeadMessage, CONVENTION_LEAD_SOURCE } from "./conventionLeadImport.js";

describe("Convention Tracker → Leads", () => {
  it("keeps the convention details a salesperson needs in the lead message", () => {
    const msg = conventionLeadMessage({
      tripName: "ETEBA 2026", attendeePhone: "555-0100", interestAreas: "compliance,water",
      demoPageShown: "/grid", governorClassification: "hot", governorScore: 82, notes: "Wants a follow-up call",
    } as any);
    expect(msg.split("\n")).toEqual([
      "Moved from Convention Tracker (ETEBA 2026).",
      "Phone: 555-0100",
      "Interests: compliance,water",
      "Demo shown: /grid",
      "Booth rating: hot (82/100)",
      "Notes:",
      "Wants a follow-up call",
    ]);
  });

  it("omits blank fields rather than inventing values", () => {
    expect(conventionLeadMessage({ tripName: null } as any)).toBe("Moved from Convention Tracker.");
    expect(CONVENTION_LEAD_SOURCE).toBe("convention");
  });
});
