// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

let sess: any = { token: "tok", email: "a@x.test" };
vi.mock("./api", () => ({ API_BASE: "/api/" }));
vi.mock("./auth", () => ({ getSession: () => sess, authHeaders: () => (sess ? { Authorization: `Bearer ${sess.token}` } : {}) }));
vi.mock("./recruitingApi", () => ({ getRecruitingSessionId: () => "sid-1" }));
let owner = "o1";
vi.mock("./recruiting-forward-plan", () => ({ ownerKey: () => owner }));
import * as a from "./staffedEmployeesApi";

const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const f = vi.fn();
const emp = (o: Partial<a.Employee> = {}): a.Employee => ({ id: 1, contactId: 2, fullName: "Rae Ortiz", email: null, clientName: "Brightline", roleTitle: "Welder", location: "", startDate: null, endDate: null, status: "active", notes: "", preferredResumeId: null, version: 1, archivedAt: null, createdAt: "", updatedAt: "", ...o });
beforeEach(() => { sess = { token: "tok", email: "a@x.test" }; owner = "o1"; f.mockReset(); vi.stubGlobal("fetch", f); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("staffedEmployeesApi transport", () => {
  it("lists with headers and omit credentials", async () => {
    f.mockResolvedValue(ok({ employees: [] }));
    expect(await a.listEmployees(a.currentEmployeeScope())).toEqual([]);
    const [u, i] = f.mock.calls[0];
    expect(u).toBe("/api/recruiting/employees");
    expect(i.credentials).toBe("omit");
    expect(i.headers["X-Recruiting-Session"]).toBe("sid-1");
    expect(i.headers.Authorization).toBe("Bearer tok");
  });
  it("PATCHes and archives with versions", async () => {
    f.mockResolvedValue(ok({ employee: emp() }));
    const s = a.currentEmployeeScope();
    await a.archiveEmployee(s, 4, 3, true);
    expect(f.mock.calls[0][0]).toBe("/api/recruiting/employees/4/archive");
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ version: 3, archived: true });
  });
  it("surfaces backend detail and duplicate choices", async () => {
    f.mockResolvedValue(ok({ error: "candidate_confirmation_required", detail: "Same email", candidates: [{ id: 5, fullName: "Rae", email: null }] }, 409));
    const e = await a.createEmployee(a.currentEmployeeScope(), { clientName: "c", roleTitle: "r", location: "", startDate: null, endDate: null, status: "needs_review", notes: "", confirmed: true }).catch((x) => x);
    expect(e.message).toContain("Same email (409)");
    expect(a.duplicateCandidates(e)?.[0].id).toBe(5);
    expect(a.isVersionConflict(e)).toBe(false);
  });
  it("detects existing assignment and version conflict", async () => {
    f.mockResolvedValueOnce(ok({ error: "employee_assignment_exists", employeeId: 8 }, 409));
    const e = await a.createEmployee(a.currentEmployeeScope(), {} as any).catch((x) => x);
    expect(a.existingAssignmentId(e)).toBe(8);
    f.mockResolvedValueOnce(ok({ error: "version_conflict" }, 409));
    const v = await a.updateEmployee(a.currentEmployeeScope(), 1, {} as any).catch((x) => x);
    expect(a.isVersionConflict(v)).toBe(true);
  });
  it("discards results when owner changes", async () => {
    f.mockImplementation(async () => { owner = "o2"; return ok({ employees: [emp()] }); });
    await expect(a.listEmployees(a.currentEmployeeScope())).rejects.toBeInstanceOf(a.EmployeeStaleError);
  });
  it("rejects stale scope before fetching", async () => {
    const s = a.currentEmployeeScope(); owner = "o2";
    await expect(a.listEmployees(s)).rejects.toBeInstanceOf(a.EmployeeStaleError);
    expect(f).not.toHaveBeenCalled();
  });
  it("times out with write warning", async () => {
    vi.useFakeTimers();
    f.mockImplementation(() => new Promise(() => {}));
    const p = a.archiveEmployee(a.currentEmployeeScope(), 1, 1, true).catch((x) => x);
    await vi.advanceTimersByTimeAsync(35_001);
    expect((await p).message).toContain("refresh before retrying");
  });
});

describe("staffedEmployeesApi helpers", () => {
  it("only active, unarchived counts as staffed", () => {
    expect(a.isCurrentlyStaffed(emp())).toBe(true);
    expect(a.isCurrentlyStaffed(emp({ status: "needs_review" }))).toBe(false);
    expect(a.isCurrentlyStaffed(emp({ archivedAt: "2024-01-01T00:00:00Z" }))).toBe(false);
  });
  it("splits views and searches", () => {
    const l = [emp(), emp({ id: 2, status: "ended", clientName: "Osprey" }), emp({ id: 3, archivedAt: "x" })];
    expect(a.filterEmployees(l, "active", "", "all").map((e) => e.id)).toEqual([1]);
    expect(a.filterEmployees(l, "past", "osprey", "all").map((e) => e.id)).toEqual([2]);
    expect(a.filterEmployees(l, "archived", "", "all").map((e) => e.id)).toEqual([3]);
    expect(a.filterEmployees(l, "active", "weld", "ended")).toEqual([]);
  });
  it("formats dates without timezone shift", () => {
    expect(a.fmtDate("2024-03-01")).toBe("Mar 1, 2024");
    expect(a.fmtDate("2024-12-31T00:00:00.000Z")).toBe("Dec 31, 2024");
    expect(a.fmtDate(null)).toBe("Not recorded");
  });
  it("validates assignments", () => {
    const b = { status: "active" as const, clientName: "A", roleTitle: "B", startDate: "", endDate: "" };
    expect(a.validateAssignment(b)).toBeNull();
    expect(a.validateAssignment({ ...b, endDate: "2024-01-01" })).toMatch(/end date/);
    expect(a.validateAssignment({ ...b, clientName: " " })).toMatch(/Client/);
    expect(a.validateAssignment({ ...b, status: "ended", endDate: "" })).toBeNull();
  });
  it("describes history readably", () => {
    const h = a.describeHistory({ id: 1, kind: "updated", recordedAt: "", before: { status: "needs_review", endDate: null }, after: { status: "ended", endDate: "2024-05-02" } });
    expect(h).toEqual(["End date: Not recorded to May 2, 2024", "Status: Needs review to Past"]);
  });
});
