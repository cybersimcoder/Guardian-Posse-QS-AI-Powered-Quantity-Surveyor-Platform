import { describe, it, expect } from "vitest";
import { parseJourneyContext, journeyHref, relationshipError, dealStatus } from "./journey";

describe("journey URL context", () => {
  it("parses contactId and dealId", () => {
    expect(parseJourneyContext("?contactId=12&dealId=7")).toEqual({ contactId: 12, dealId: 7 });
  });
  it("rejects invalid ids and deal without contact", () => {
    expect(parseJourneyContext("contactId=abc&dealId=3")).toEqual({ contactId: null, dealId: null });
    expect(parseJourneyContext("dealId=3")).toEqual({ contactId: null, dealId: null });
    expect(parseJourneyContext("contactId=-1")).toEqual({ contactId: null, dealId: null });
    expect(parseJourneyContext("contactId=5&dealId=0")).toEqual({ contactId: 5, dealId: null });
  });
  it("builds handoff links preserving ids", () => {
    expect(journeyHref("/meetings", { contactId: 4, dealId: 9 })).toBe("/meetings?contactId=4&dealId=9");
    expect(journeyHref("/brief", { contactId: 4 })).toBe("/brief?contactId=4");
    expect(journeyHref("/sales-ai", { dealId: 9 })).toBe("/sales-ai");
  });
  it("round-trips", () => {
    expect(parseJourneyContext(journeyHref("/leads", { contactId: 3, dealId: 8 }).split("?")[1])).toEqual({ contactId: 3, dealId: 8 });
  });
});

describe("relationship validation", () => {
  const deals = [{ id: 1, contactId: 10 }, { id: 2, contactId: 11 }];
  it("accepts a matching pair or no deal", () => {
    expect(relationshipError(10, 1, deals)).toBeNull();
    expect(relationshipError(10, null, deals)).toBeNull();
  });
  it("rejects mismatched or unknown deals", () => {
    expect(relationshipError(10, 2, deals)).toMatch(/different contact/);
    expect(relationshipError(10, 99, deals)).toMatch(/not linked/);
    expect(relationshipError(null, 1, deals)).toMatch(/requires/);
  });
  it("won/lost are per-deal statuses", () => {
    expect(dealStatus("closed_won")).toBe("won");
    expect(dealStatus("closed_lost")).toBe("lost");
    expect(dealStatus("negotiation")).toBe("open");
  });
});
