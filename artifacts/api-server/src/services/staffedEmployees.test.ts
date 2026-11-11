import { describe, expect, it } from "vitest";
import { assignmentFields } from "./staffedEmployees.js";

const fields = { clientName: "", roleTitle: "", location: "", startDate: null, endDate: null, status: "needs_review", notes: "" };
describe("staffed assignment facts", () => {
  it("preserves unknown dates and unconfirmed status instead of inventing employment", () => {
    expect(assignmentFields(fields)).toEqual(fields);
  });
  it("requires an actual client and role for an active assignment", () => {
    expect(() => assignmentFields({ ...fields, status: "active" })).toThrow(/requires a client/);
    expect(assignmentFields({ ...fields, clientName: " Fixture ", roleTitle: " Engineer ", status: "active" }))
      .toMatchObject({ clientName: "Fixture", roleTitle: "Engineer", startDate: null });
  });
  it("rejects impossible and malformed calendar dates", () => {
    for (const date of ["2026-02-30", "2026-02-29", "2026-13-01", "10/01/2026", "", "2026-01-01T00:00:00Z"])
      expect(() => assignmentFields({ ...fields, startDate: date })).toThrow(/real YYYY/);
    expect(assignmentFields({ ...fields, startDate: "2024-02-29" }).startDate).toBe("2024-02-29");
  });
  it("rejects reversed dates and ended assignments labeled active", () => {
    expect(() => assignmentFields({ ...fields, startDate: "2026-10-02", endDate: "2026-10-01" })).toThrow(/precede/);
    expect(() => assignmentFields({ ...fields, clientName: "Client", roleTitle: "Role", status: "active", endDate: "2026-10-01" })).toThrow(/end date/);
  });
  it("does not present a future assignment as currently staffed", () => {
    expect(() => assignmentFields({ ...fields, clientName: "Client", roleTitle: "Role", status: "active", startDate: "2999-01-01" })).toThrow(/not currently active/);
  });
});
