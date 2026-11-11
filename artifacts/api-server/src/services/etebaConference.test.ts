import { describe, expect, it } from "vitest";
import { ETEBA_TRIP, etebaCorrection } from "./etebaConference.js";

describe("ETEBA conference correction", () => {
  it("uses the requested dates and Knoxville without inventing a venue", () => {
    expect(ETEBA_TRIP).toMatchObject({ name: "ETEBA 2026", city: "Knoxville, TN", startDate: "2026-10-27", endDate: "2026-10-29", venue: "Venue to be confirmed" });
  });
  it("corrects the identified event while preserving custody and operator fields", () => {
    const original = Object.freeze({ ...ETEBA_TRIP, name: "DOE National Laboratory / Energy Convention 2026",
      city: "Washington, D.C.", venue: "Walter E. Washington Convention Center",
      boothNumber: "B17", status: "active", crtaReceiptHash: "existing-genesis",
      description: "Operator's retained notes" });
    const corrected = { ...original, ...etebaCorrection(original) };
    expect(corrected).toMatchObject({ name: "ETEBA 2026", city: "Knoxville, TN", venue: "Venue to be confirmed",
      boothNumber: "B17", status: "active", crtaReceiptHash: "existing-genesis", description: "Operator's retained notes", id: original.id });
    expect(original.city).toBe("Washington, D.C.");
    expect(etebaCorrection(corrected)).toEqual({});
  });
  it("preserves an operator-supplied venue and does not touch unrelated conferences", () => {
    expect(etebaCorrection({ ...ETEBA_TRIP, venue: "Operator confirmed location" })).toEqual({});
    expect(etebaCorrection({ ...ETEBA_TRIP, id: "separate-conference", city: "Other city" })).toEqual({});
  });
});
