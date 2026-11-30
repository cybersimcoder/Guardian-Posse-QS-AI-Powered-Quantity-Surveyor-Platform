// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let sessEmail = "r@x.test"; let ownerNow = "o1";
vi.mock("@/lib/api", () => ({ API_BASE: "/api/" }));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ email: sessEmail, token: "t", isAdmin: false }), getSession: () => ({ email: sessEmail, token: "t" }), authHeaders: () => ({ Authorization: "Bearer t" }) }));
vi.mock("@/lib/recruitingApi", () => ({ getRecruitingSessionId: () => "sid" }));
vi.mock("@/lib/recruiting-forward-plan", () => ({ ownerKey: () => ownerNow }));
vi.mock("@/components/layout/AppLayout", () => ({ AppLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/components/PocketCandidateImports", () => ({ PocketCandidateImports: ({ contactId, candidateName }: any) => <div data-testid="pocket" data-contact={contactId}>{candidateName}</div> }));
const download = vi.fn();
vi.mock("@/lib/careerApi", () => ({ downloadCareerOriginal: (...a: any[]) => download(...a) }));
vi.mock("@/components/ResumeBatchUpload", () => ({
  ResumeBatchUpload: ({ scoutId, contactId, onSaved }: any) => <button data-testid="mock-upload" data-scout={String(scoutId)} data-contact={contactId} onClick={() => onSaved?.({})}>upload</button>,
}));
import StaffedEmployeesPage from "./StaffedEmployees";

const emp = (o: any = {}) => ({ id: 1, contactId: 11, fullName: "Rae Ortiz", email: "rae@x.test", clientName: "Brightline", roleTitle: "Welder", location: "Tulsa",
  startDate: null, endDate: null, status: "needs_review", notes: "n", preferredResumeId: null, version: 3, archivedAt: null, createdAt: "2024-01-01T00:00:00Z", updatedAt: "2024-01-01T00:00:00Z", ...o });
const res1 = { id: 5, filename: "rae-v1.pdf", createdAt: "2024-02-03T00:00:00Z", originalAvailable: true, parsed: null };
const res2 = { id: 6, filename: "rae-v2.pdf", createdAt: "2024-03-03T00:00:00Z", originalAvailable: false, parsed: null };
const J = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

it("counts one employee once across multiple active client assignments", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => J({ employees: [
    emp({ status: "active" }), emp({ id: 2, status: "active", clientName: "Second Client" }),
  ] })));
  render(<QueryClientProvider client={new QueryClient()}><StaffedEmployeesPage /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId("text-staffed-count").textContent).toMatch(/^1 people/));
});

let handler: (method: string, path: string, body: any) => Response | Promise<Response>;
const calls: { method: string; path: string; body: any }[] = [];
const f = vi.fn(async (url: string, init: any = {}) => {
  const method = init.method ?? "GET"; const body = init.body ? JSON.parse(init.body) : undefined;
  const path = String(url).replace("/api/recruiting/employees", "") || "/";
  calls.push({ method, path, body });
  return handler(method, path, body);
});
const n = (m: string, p: string) => calls.filter((c) => c.method === m && c.path === p).length;
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StaffedEmployeesPage /></QueryClientProvider>);
const detail = (e: any, resumes: any[] = [], history: any[] = []) => J({ employee: e, resumes, history });

beforeEach(() => { sessEmail = "r@x.test"; ownerNow = "o1"; calls.length = 0; download.mockReset(); vi.stubGlobal("fetch", f); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function openRow(id = 1, tab = "needs_review") { fireEvent.click(await screen.findByTestId(`tab-${tab}`)); fireEvent.click(await screen.findByTestId(`row-employee-${id}`)); await screen.findByTestId("button-save-employee"); }
const val = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
function fillAdd() {
  fireEvent.change(screen.getByTestId("input-add-name"), { target: { value: "Rae Ortiz" } });
  fireEvent.change(screen.getByTestId("add-client"), { target: { value: "Brightline" } });
  fireEvent.change(screen.getByTestId("add-role"), { target: { value: "Welder" } });
}

describe("StaffedEmployees page", () => {
  it("empty state -> add real record with needs_review default, no fabricated rows", async () => {
    const e = emp();
    handler = (m, p) => m === "GET" && p === "/" ? J({ employees: [] }) : m === "POST" ? J({ employee: e }, 201) : detail(e);
    show();
    await screen.findByTestId("employees-empty");
    expect(screen.queryByTestId("list-employees")).toBeNull();
    expect(screen.getByTestId("text-staffed-count").textContent).toContain("0");
    fireEvent.click(screen.getByTestId("button-add-first"));
    expect((screen.getByTestId("add-status") as HTMLSelectElement).value).toBe("needs_review");
    fillAdd();
    fireEvent.click(screen.getByTestId("button-add-save"));
    await screen.findByTestId("button-save-employee");
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toMatchObject({ fullName: "Rae Ortiz", clientName: "Brightline", roleTitle: "Welder", status: "needs_review", startDate: null, endDate: null, confirmed: true });
    expect(post.body.contactId).toBeUndefined();
    expect(n("GET", "/")).toBeGreaterThan(1); // list invalidated
  });

  it("blocks active with an end date client-side", async () => {
    handler = () => J({ employees: [] });
    show(); fireEvent.click(await screen.findByTestId("button-add-first")); fillAdd();
    fireEvent.change(screen.getByTestId("add-status"), { target: { value: "active" } });
    fireEvent.change(screen.getByTestId("add-end"), { target: { value: "2024-01-01" } });
    fireEvent.click(screen.getByTestId("button-add-save"));
    expect((await screen.findByTestId("text-add-error")).textContent).toMatch(/cannot have an end date/);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("duplicate candidate requires explicit choice, then resubmits with contactId", async () => {
    let posts = 0;
    handler = (m, p, b) => {
      if (m === "GET" && p === "/") return J({ employees: [] });
      if (m === "POST") { posts++; return posts === 1 ? J({ error: "candidate_confirmation_required", detail: "Email already on file", candidates: [{ id: 42, fullName: "Rae Ortiz", email: "rae@x.test" }] }, 409) : J({ employee: emp({ contactId: b.contactId }) }, 201); }
      return detail(emp({ contactId: 42 }));
    };
    show(); fireEvent.click(await screen.findByTestId("button-add-first")); fillAdd();
    fireEvent.click(screen.getByTestId("button-add-save"));
    await screen.findByTestId("duplicate-choices");
    expect(posts).toBe(1); // never auto-merged
    expect(screen.getByTestId("text-add-error").textContent).toContain("Email already on file");
    fireEvent.click(screen.getByTestId("button-use-contact-42"));
    await screen.findByTestId("button-save-employee");
    const second = calls.filter((c) => c.method === "POST")[1].body;
    expect(second).toMatchObject({ contactId: 42, fullName: "Rae Ortiz", clientName: "Brightline", status: "needs_review" });
  });

  it("duplicate assignment offers opening the existing record", async () => {
    handler = (m, p) => {
      if (m === "GET" && p === "/") return J({ employees: [] });
      if (m === "POST") return J({ error: "employee_assignment_exists", employeeId: 7 }, 409);
      return detail(emp({ id: 7 }));
    };
    show(); fireEvent.click(await screen.findByTestId("button-add-first")); fillAdd();
    fireEvent.click(screen.getByTestId("button-add-save"));
    fireEvent.click(await screen.findByTestId("button-open-existing"));
    await screen.findByTestId("button-save-employee");
    expect(n("GET", "/7")).toBe(1);
  });

  it("edit prefills latest record, unknown dates stay null, never auto-active or auto-designated", async () => {
    let latest = emp({ version: 3 });
    handler = (m, p, b) => {
      if (m === "GET" && p === "/") return J({ employees: [latest] });
      if (m === "PATCH") { latest = emp({ ...b, version: b.version + 1 }); return J({ employee: latest }); }
      return detail(latest, [res1, res2]);
    };
    show(); await openRow();
    expect(val("edit-client")).toBe("Brightline");
    expect((screen.getByTestId("edit-status") as HTMLSelectElement).value).toBe("needs_review");
    expect(val("edit-start")).toBe(""); expect(val("edit-end")).toBe("");
    expect(screen.getByTestId("text-dates").textContent).toContain("Start: Not recorded");
    fireEvent.change(screen.getByTestId("edit-location"), { target: { value: "Tulsa, OK" } });
    fireEvent.click(screen.getByTestId("button-save-employee"));
    await screen.findByText("Saved.");
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body).toMatchObject({ version: 3, location: "Tulsa, OK", startDate: null, endDate: null, status: "needs_review", preferredResumeId: null, confirmed: true });
    expect(screen.queryByTestId("badge-current-5")).toBeNull();
  });

  it("designate current is explicit and PATCHes same data + version", async () => {
    let latest = emp({ startDate: "2024-03-01", status: "active" });
    handler = (m, p, b) => {
      if (m === "GET" && p === "/") return J({ employees: [latest] });
      if (m === "PATCH") { latest = emp({ ...latest, ...b, version: 4 }); return J({ employee: latest }); }
      return detail(latest, [res1, res2]);
    };
    show(); await openRow(1, "active");
    expect(screen.getByTestId("text-dates").textContent).toContain("Mar 1, 2024");
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    fireEvent.click(screen.getByTestId("button-designate-6"));
    await screen.findByTestId("badge-current-6");
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({ version: 3, preferredResumeId: 6, clientName: "Brightline", startDate: "2024-03-01", endDate: null, status: "active" });
    expect(screen.queryByTestId("badge-current-5")).toBeNull();
  });

  it("downloads originals only on click, and hides it when unavailable", async () => {
    handler = (m, p) => m === "GET" && p === "/" ? J({ employees: [emp()] }) : detail(emp(), [res1, res2]);
    show(); await openRow();
    expect(download).not.toHaveBeenCalled();
    expect(screen.queryByTestId("button-download-6")).toBeNull();
    fireEvent.click(screen.getByTestId("button-download-5"));
    expect(download).toHaveBeenCalledWith("scout:5", "rae-v1.pdf");
  });

  it("shows no-resume state and upload invalidates detail without designating", async () => {
    let resumes: any[] = [];
    handler = (m, p) => m === "GET" && p === "/" ? J({ employees: [emp()] }) : detail(emp(), resumes);
    show(); await openRow();
    await screen.findByTestId("text-no-resumes");
    const up = screen.getByTestId("mock-upload");
    expect(up.getAttribute("data-scout")).toBe("null"); expect(up.getAttribute("data-contact")).toBe("11");
    expect(screen.getByTestId("pocket").getAttribute("data-contact")).toBe("11");
    resumes = [res1];
    const before = n("GET", "/1");
    fireEvent.click(up);
    await screen.findByTestId("resume-row-5");
    expect(n("GET", "/1")).toBeGreaterThan(before);
    expect(screen.queryByTestId("badge-current-5")).toBeNull();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("archive and restore keep data and explain privacy effect", async () => {
    let latest = emp({ status: "active" });
    handler = (m, p, b) => {
      if (m === "GET" && p === "/") return J({ employees: [latest] });
      if (m === "POST") { latest = emp({ ...latest, version: b.version + 1, archivedAt: b.archived ? "2024-05-02T00:00:00Z" : null }); return J({ employee: latest }); }
      return detail(latest, [res1]);
    };
    show(); await openRow(1, "active");
    expect(screen.getByText(/never deleted/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-archive-employee"));
    await screen.findByTestId("button-restore-employee");
    expect(calls.find((c) => c.method === "POST")!.path).toBe("/1/archive");
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ version: 3, archived: true });
    expect(screen.getByTestId("text-archived").textContent).toContain("May 2, 2024");
    expect(screen.getByTestId("resume-row-5")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-restore-employee"));
    await screen.findByTestId("button-archive-employee");
    expect(calls.filter((c) => c.method === "POST")[1].body).toEqual({ version: 4, archived: false });
  });

  it("version conflict explains and reloads latest without silent retry", async () => {
    let latest = emp({ version: 3 }); let conflict = true;
    handler = (m, p) => {
      if (m === "GET" && p === "/") return J({ employees: [latest] });
      if (m === "PATCH") return J({ error: "version_conflict", detail: "Record changed" }, 409);
      return detail(latest);
    };
    show(); await openRow();
    fireEvent.click(screen.getByTestId("button-save-employee"));
    const msg = await screen.findByTestId("drawer-message");
    expect(msg.textContent).toContain("Record changed (409)");
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    latest = emp({ version: 4, clientName: "Osprey" }); void conflict;
    fireEvent.click(screen.getByTestId("button-reload-latest"));
    await waitFor(() => expect(val("edit-client")).toBe("Osprey"));
  });

  it("surfaces list and detail errors with retry", async () => {
    let fail = true;
    handler = (m, p) => fail ? J({ detail: "Vault offline" }, 503) : m === "GET" && p === "/" ? J({ employees: [emp()] }) : detail(emp());
    show();
    expect((await screen.findByTestId("employees-error")).textContent).toContain("Vault offline (503)");
    fail = false;
    fireEvent.click(screen.getByTestId("button-retry-employees"));
    await openRow();
  });

  it("detail load error shows backend detail", async () => {
    handler = (m, p) => m === "GET" && p === "/" ? J({ employees: [emp()] }) : J({ detail: "Not yours" }, 404);
    show(); fireEvent.click(await screen.findByTestId("tab-needs_review")); fireEvent.click(await screen.findByTestId("row-employee-1"));
    expect((await screen.findByTestId("drawer-error")).textContent).toContain("Not yours (404)");
  });

  it("views separate active, review, past, archived and filter by search", async () => {
    const list = [emp({ id: 1, status: "active", fullName: "Ann" }), emp({ id: 2, status: "needs_review", fullName: "Bo", clientName: "Osprey" }),
      emp({ id: 3, status: "ended", fullName: "Cy" }), emp({ id: 4, status: "active", fullName: "Di", archivedAt: "2024-01-01T00:00:00Z" })];
    handler = () => J({ employees: list });
    show(); await screen.findByTestId("row-employee-1");
    expect(screen.queryByTestId("row-employee-2")).toBeNull();
    expect(screen.getByTestId("text-staffed-count").textContent).toContain("1");
    fireEvent.click(screen.getByTestId("tab-needs_review")); expect(screen.getByTestId("row-employee-2")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-search-employees"), { target: { value: "nomatch" } });
    expect(screen.getByTestId("employees-no-match")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-search-employees"), { target: { value: "osprey" } });
    expect(screen.getByTestId("row-employee-2")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-search-employees"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("tab-past")); expect(screen.getByTestId("row-employee-3")).toBeTruthy();
    fireEvent.click(screen.getByTestId("tab-archived")); expect(screen.getByTestId("row-employee-4")).toBeTruthy();
  });

  it("readable history without timezone shift", async () => {
    handler = (m, p) => m === "GET" && p === "/" ? J({ employees: [emp()] })
      : detail(emp(), [], [{ id: 1, kind: "updated", recordedAt: "2024-05-02T00:00:00.000Z", before: { endDate: null, status: "active" }, after: { endDate: "2024-05-02", status: "ended" } }]);
    show(); await openRow();
    const h = within(screen.getByTestId("list-history"));
    expect(h.getByText("End date: Not recorded to May 2, 2024")).toBeTruthy();
    expect(h.getByText("Status: Active to Past")).toBeTruthy();
  });

  it("owner/email change during pending mutation: no stale success, no stale detail", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    handler = async (m, p) => {
      if (ownerNow === "o2") return m === "GET" && p === "/" ? J({ employees: [] }) : J({ detail: "none" }, 404);
      if (m === "GET" && p === "/") return J({ employees: [emp()] });
      if (m === "PATCH") { await gate; return J({ employee: emp({ version: 4, clientName: "Leaked" }) }); }
      return detail(emp());
    };
    const view = show(); await openRow();
    fireEvent.click(screen.getByTestId("button-save-employee"));
    await waitFor(() => expect(n("PATCH", "/1")).toBe(1));
    ownerNow = "o2"; sessEmail = "other@x.test";
    view.rerender(<QueryClientProvider client={new QueryClient()}><StaffedEmployeesPage /></QueryClientProvider>);
    release();
    await screen.findByTestId("employees-empty");
    expect(screen.queryByText("Saved.")).toBeNull();
    expect(screen.queryByText("Leaked")).toBeNull();
    expect(screen.queryByTestId("row-employee-1")).toBeNull();
    expect(screen.queryByDisplayValue("Brightline")).toBeNull();
  });
});
