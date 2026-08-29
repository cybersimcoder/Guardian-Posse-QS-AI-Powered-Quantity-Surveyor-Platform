/**
 * Smoke test — Guardian QS CMMC Evidence Hub.
 * Browser requests must carry the Clerk session cookie.
 */
import React from "react";
import { describe, it, expect, afterEach, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({
    score: { met: 0, partial: 0, notMet: 0, na: 0, applicable: 110, total: 110, pct: 0, sprs: -203 },
    domains: [],
    evidenceItemsRecorded: 0,
    poamCount: 0,
    readyForAssessment: false,
    generatedAt: "2026-08-29T00:00:00.000Z",
    baseline: {
      framework: "CMMC Level 2",
      cmmcVersion: "2.0",
      nistBaseline: "NIST SP 800-171 Revision 2",
      requirementCount: 110,
      domainCount: 14,
      phaseStatus: "Phase II suspended July 13, 2026; Phase I self-assessment requirements remain in effect.",
      lastReviewed: "2026-08-29",
      sources: [],
    },
  }),
}));

beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});
afterAll(() => { vi.useRealTimers(); });
afterEach(cleanup);
beforeEach(() => { fetchMock.mockClear(); });

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../CmmcEvidence"); Cmp = m.default; }
  return Cmp;
}

describe("CmmcEvidence — static redirect stub smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });

  it("shows CMMC or redirect heading", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toMatch(/CMMC|Evidence|Redirect/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("includes browser session credentials on CMMC API requests", async () => {
    const C = await load();
    render(<C />);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cmmc-hub/status"),
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("shows the current 110-requirement Revision 2 baseline and Phase II status", async () => {
    const C = await load();
    render(<C />);
    await vi.runAllTimersAsync();
    expect(document.body.textContent).toContain("110 requirements across 14 domains");
    expect(document.body.textContent).toContain("NIST SP 800-171 Revision 2");
    expect(document.body.textContent).toContain("Phase II suspended July 13, 2026");
  });

  it("submits the selected project scope and confirms suggested evidence collection", async () => {
    fetchMock.mockImplementation(async (input?: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/evidence/collect-host")) {
        return {
          ok: true,
          json: async () => ({
            runId: "host-customer-proof",
            reviewState: "suggested",
            artifacts: [{ id: "a1" }, { id: "a2" }],
          }),
        } as Response;
      }
      if (url.endsWith("/api/cmmc-hub/evidence")) {
        return { ok: true, json: async () => ({ practices: [] }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          score: { met: 0, partial: 0, notMet: 0, na: 0, applicable: 110, total: 110, pct: 0, sprs: -203 },
          domains: [],
          baseline: {
            framework: "CMMC Level 2",
            cmmcVersion: "2.0",
            nistBaseline: "NIST SP 800-171 Revision 2",
            requirementCount: 110,
            domainCount: 14,
            phaseStatus: "Phase II suspended July 13, 2026.",
            lastReviewed: "2026-08-29",
            sources: [],
          },
        }),
      } as Response;
    });

    const C = await load();
    render(<C />);
    fireEvent.click(screen.getByRole("button", { name: /Evidence Table/i }));
    await vi.runAllTimersAsync();

    fireEvent.change(screen.getByLabelText("Project ID for collection and OSCAL export"), {
      target: { value: "42" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("btn-collect-live-host"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cmmc-hub/evidence/collect-host"),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ projectId: 42 }) }),
    );
    expect(screen.getByTestId("collection-result").textContent).toContain(
      "2 observations collected as suggested evidence",
    );
  });

  it("renders all-control coverage without treating evidence as a score change", async () => {
    fetchMock.mockImplementation(async (input?: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/evidence/coverage")) {
        return {
          ok: true,
          json: async () => ({
            summary: {
              total: 110,
              withApprovedDocumentation: 0,
              withAcceptedImplementationEvidence: 0,
              evidenceComplete: 0,
              needingEvidence: 110,
            },
            controls: [{
              id: "AC.L1-3.1.1",
              domain: "AC",
              domainFull: "Access Control",
              title: "Authorized Access",
              postureStatus: "MET",
              documentation: { total: 1, approved: 0, pendingReview: 0, draft: 1 },
              implementation: { accepted: 0, pendingReview: 0, rejected: 0 },
              hasApprovedDocumentation: false,
              hasAcceptedImplementationEvidence: false,
              evidenceComplete: false,
              evidenceNeeded: ["approved_documentation", "accepted_implementation_evidence"],
              scoringEffect: "none",
            }],
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          score: { met: 0, partial: 0, notMet: 0, na: 0, applicable: 110, total: 110, pct: 0, sprs: -203 },
          domains: [],
          baseline: {
            framework: "CMMC Level 2", cmmcVersion: "2.0",
            nistBaseline: "NIST SP 800-171 Revision 2",
            requirementCount: 110, domainCount: 14,
            phaseStatus: "Phase II suspended July 13, 2026.",
            lastReviewed: "2026-08-29", sources: [],
          },
        }),
      } as Response;
    });

    const C = await load();
    render(<C />);
    fireEvent.click(screen.getByRole("button", { name: /110-Control Coverage/i }));
    await vi.runAllTimersAsync();
    expect(document.body.textContent).toContain("Evidence coverage is not the CMMC score.");
    expect(document.body.textContent).toContain("approved documentation + accepted implementation evidence");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cmmc-hub/evidence/coverage"),
      expect.objectContaining({ credentials: "include" }),
    );
  });
});
