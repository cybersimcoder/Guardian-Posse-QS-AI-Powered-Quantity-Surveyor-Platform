import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let scope = "actor-a";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture" }) }));
vi.mock("@/lib/projectGovernanceApi", () => ({ sessionScope: () => scope }));

import { useGovernanceContext, useGovernanceProjectScope, approvalEligibility, defaultApprover, resolveProjectSelection } from "@/lib/governanceContext";
import { GovernanceProjectSelect, ApproverSelect } from "./GovernanceScopeControls";
import { buildRevisionSnapshot, savedApproverMatches } from "@/lib/reportRevisionSnapshot";

const ctx = {
  projects: [{ id: 12, name: "Hangar 4" }, { id: 31, name: "Reactor Annex" }],
  approvers: [{ email: "me@gp.test", label: "Me Self" }, { email: "other@gp.test", label: "Other Admin" }],
  actorEmail: "me@gp.test", canApprove: true, templateSet: "gp-existing-v1",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

function Harness() {
  const q = useGovernanceContext();
  const s = useGovernanceProjectScope("test", q.data, q.scope);
  return <GovernanceProjectSelect ctx={q.data} isLoading={q.isLoading} isError={q.isError} signedIn={q.scope !== "anonymous"}
    onRetry={() => void q.refetch()} projectId={s.projectId} onSelect={s.select} restoredDenied={s.restoredDenied} />;
}
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Harness /></QueryClientProvider>);

beforeEach(() => { scope = "actor-a"; localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("governance project scope", () => {
  it("defaults to the first authorized project, showing name and #ID, with no raw ID input", async () => {
    const f = vi.fn(async (_u: string) => json(ctx)); vi.stubGlobal("fetch", f);
    mount();
    expect((await screen.findByTestId("text-governance-project")).textContent).toMatch(/Hangar 4\s*#12/);
    expect(document.querySelector('input[type="number"]')).toBeNull();
    expect(screen.getByRole("option", { name: "Reactor Annex · #31" })).toBeTruthy();
    expect(String(f.mock.calls[0][0])).toBe("/api/governance-context");
  });

  it("restores a persisted authorized project and switches via select", async () => {
    localStorage.setItem("gp-governance-project:test:actor-a", "31");
    vi.stubGlobal("fetch", vi.fn(async () => json(ctx)));
    mount();
    expect((await screen.findByTestId("text-governance-project")).textContent).toMatch(/#31/);
    fireEvent.change(screen.getByTestId("select-governance-project"), { target: { value: "12" } });
    expect(screen.getByTestId("text-governance-project").textContent).toMatch(/#12/);
    expect(localStorage.getItem("gp-governance-project:test:actor-a")).toBe("12");
  });

  it("denies an unauthorized restored project and clears it", async () => {
    localStorage.setItem("gp-governance-project:test:actor-a", "999");
    vi.stubGlobal("fetch", vi.fn(async () => json(ctx)));
    mount();
    await screen.findByTestId("governance-restored-denied");
    expect(screen.getByTestId("text-governance-project").textContent).toMatch(/#12/);
    expect(localStorage.getItem("gp-governance-project:test:actor-a")).toBeNull();
    expect(resolveProjectSelection(999, ctx.projects)).toEqual({ projectId: 12, restoredDenied: true });
  });

  it("shows error with retry, and the /projects path when none are authorized", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ error: "x" }, 503)).mockResolvedValue(json({ ...ctx, projects: [] }));
    vi.stubGlobal("fetch", f);
    mount();
    fireEvent.click(await screen.findByTestId("button-retry-governance-context"));
    expect((await screen.findByTestId("link-governance-create-project")).getAttribute("href")).toBe("/projects");
  });

  it("clears selection on actor change", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(scope === "actor-a" ? ctx : { ...ctx, projects: [{ id: 55, name: "Other Site" }], actorEmail: "b@gp.test" })));
    mount();
    await screen.findByText(/#12/);
    scope = "actor-b";
    act(() => { window.dispatchEvent(new CustomEvent("gp-auth-changed")); });
    await waitFor(() => expect(screen.getByTestId("text-governance-project").textContent).toMatch(/Other Site\s*#55/));
  });
});

describe("approver selection", () => {
  it("defaults to self only when eligible and never allows approving as another person", () => {
    expect(defaultApprover(ctx)).toBe("me@gp.test");
    expect(defaultApprover({ ...ctx, canApprove: false })).toBe("");
    expect(approvalEligibility(ctx, "me@gp.test").allowed).toBe(true);
    expect(approvalEligibility(ctx, "other@gp.test").allowed).toBe(false);
    expect(approvalEligibility({ ...ctx, canApprove: false }, "me@gp.test").allowed).toBe(false);
  });

  it("lists qualified super admins and explains that the selected person must sign in", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ApproverSelect ctx={ctx} value="me@gp.test" onChange={onChange} legacyName="J. Smith" />);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.getByTestId("text-legacy-approver").textContent).toMatch(/unverified/);
    rerender(<ApproverSelect ctx={ctx} value="other@gp.test" onChange={onChange} />);
    expect(screen.getByTestId("text-approver-ineligible").textContent).toMatch(/signed in as themselves.*No request or notification/);
  });
});

describe("revision snapshot", () => {
  const form = { reportType: "SSP", organization: "GP", system: "Enclave", boundary: "VLAN", owner: "O", preparer: "P",
    classification: "CUI", reportingPeriod: "2026-01 to 2026-03", frameworks: [], approvalState: "APPROVED", documentId: "",
    generatedAt: "old", approvalName: "", approvalDate: "", explicitHumanAttestation: true, findings: [], evidenceProvenance: [], details: { systemDescription: "Enclave", boundaryComponents: [], assets: [], dataTypes: [], users: [], interconnections: [], controlImplementations: [] } };

  it("forces DRAFT, layout marker, fixed timestamp and project identity", () => {
    const r = buildRevisionSnapshot(form, { project: { id: 12, name: "Hangar 4" }, templateSet: "gp-existing-v1", approverEmail: "me@gp.test", capturedAt: "2026-02-01T00:00:00.000Z" });
    if (!r.ok) throw new Error(r.error);
    expect(r.snapshot).toMatchObject({ approvalState: "DRAFT", explicitHumanAttestation: false, documentLayout: "governance-printable-v1",
      generatedAt: "2026-02-01T00:00:00.000Z", projectId: 12, projectName: "Hangar 4", templateSet: "gp-existing-v1", approvalName: "me@gp.test" });
  });

  it("returns actionable missing-field errors", () => {
    const r = buildRevisionSnapshot({ ...form, boundary: "", owner: " " }, { project: null, templateSet: "t", approverEmail: "", capturedAt: "2026-02-01T00:00:00.000Z" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/boundary, owner/);
  });
});

describe("saved approver prerequisite", () => {
  it("requires latest new-layout revision naming the actor email exactly (case-insensitive)", () => {
    const rev = (snap: Record<string, unknown>) => ({ inputSnapshot: snap });
    expect(savedApproverMatches(rev({ documentLayout: "governance-printable-v1", approvalName: "Me@GP.test" }), "me@gp.test")).toBe(true);
    expect(savedApproverMatches(rev({ documentLayout: "governance-printable-v1", approvalName: "Me Self" }), "me@gp.test")).toBe(false);
    expect(savedApproverMatches(rev({ approvalName: "me@gp.test" }), "me@gp.test")).toBe(false);
    expect(savedApproverMatches(rev({ documentLayout: "governance-printable-v1", approvalName: "other@gp.test" }), "me@gp.test")).toBe(false);
    expect(savedApproverMatches(null, "me@gp.test")).toBe(false);
  });
});
