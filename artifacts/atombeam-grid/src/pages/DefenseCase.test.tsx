// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { BOUNDARIES, PHASES, simulateBoundary, type BoundaryId, type ProductId } from "./defenseCaseModel";
import DefenseCase from "./DefenseCase";

const { getTokenMock } = vi.hoisted(() => ({ getTokenMock: vi.fn(async () => null as string | null) }));
vi.mock("@clerk/react", () => ({ useAuth: () => ({ getToken: getTokenMock }) }));
vi.mock("@/lib/api", () => ({ API_BASE: "/api/" }));

const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

beforeEach(() => {
  localStorage.clear();
  getTokenMock.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalCreateObjectURL) Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
  else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
  if (originalRevokeObjectURL) Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
  else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
  localStorage.clear();
});

describe("defense case boundary honesty", () => {
  it("keeps every scenario synthetic, withheld, and explicitly unproven", () => {
    expect(BOUNDARIES).toHaveLength(5);
    const expectedOwners: Record<BoundaryId, ProductId[]> = {
      scope: ["ai-governor"],
      "shared-tool": ["ai-governor", "spiderclaw"],
      relay: ["spiderclaw"],
      upload: ["spiderclaw"],
      enrollment: ["sovereign-pi"],
    };
    const expectedStages: Record<BoundaryId, string> = {
      scope: "Before action",
      "shared-tool": "Before action",
      relay: "Before action",
      upload: "Before action",
      enrollment: "Before enrollment",
    };
    for (const boundary of BOUNDARIES) {
      const result = simulateBoundary(boundary.id);
      expect(result.outcome).toBe("WITHHOLD");
      expect(result.fixture).toMatch(/\.invalid$/);
      expect(result.externalCalls).toBe(false);
      expect(result.incidentProof).toBe(false);
      expect(result.scope).toMatch(/no incident proof/);
      expect(result.chain.map(step => step.phase)).toEqual(PHASES);
      expect(result.chain[4].value).toMatch(/^No /);
      expect(boundary.ownerProductIds).toEqual(expectedOwners[boundary.id]);
      expect(boundary.stopStage).toBe(expectedStages[boundary.id]);
      expect(boundary.preconditions.length).toBeGreaterThan(0);
      expect(boundary.evidenceRequired.length).toBeGreaterThan(0);
      expect(boundary.controlStatus).toMatch(/Conceptual case control only/);
      expect(boundary.controlStatus).toMatch(/unverified/);
      expect(result.controlMapping.classification).toMatch(/hypothetical/);
      expect(result.controlMapping.ownerProductIds).toEqual(expectedOwners[boundary.id]);
      expect(result.controlMapping.stopStage).toBe(expectedStages[boundary.id]);
      expect(result.controlMapping.preconditions).toEqual(boundary.preconditions);
      expect(result.controlMapping.evidenceRequired).toEqual(boundary.evidenceRequired);
      expect(result.controlMapping.status).toMatch(/unverified/);
    }
    expect(BOUNDARIES.find(item => item.id === "scope")?.policy).toMatch(/exact-action/);
    expect(BOUNDARIES.find(item => item.id === "relay")?.controlStatus).toMatch(/egress.*unverified/i);
    expect(BOUNDARIES.find(item => item.id === "upload")?.controlStatus).toMatch(/sandbox\/ingest.*unverified/i);
    expect(BOUNDARIES.find(item => item.id === "enrollment")?.policy).toMatch(/not hardware attestation/i);
    expect(BOUNDARIES.find(item => item.id === "enrollment")?.preconditions.join(" ")).toMatch(/not.*hardware attestation/i);
  });

  it("shows disclosures, navigable links, and only reveals a result after six local steps", () => {
    render(<DefenseCase />);
    expect(screen.getByText(/external facts and timeline have not been independently validated/i)).toBeTruthy();
    expect(screen.getByTestId("notice-handout-disclaimer").textContent).toMatch(/user-authored hypothetical advocacy/i);
    expect(screen.getByTestId("notice-handout-disclaimer").textContent).toMatch(/real-world enforcement, or hardware attestation/i);
    expect(screen.getByTestId("link-defense-back-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("link-defense-product-governance").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("table-control-mapping").querySelectorAll("tbody tr")).toHaveLength(5);
    for (const boundary of BOUNDARIES) {
      expect(screen.getByTestId(`row-control-mapping-${boundary.id}`).textContent).toContain(boundary.stopStage);
      expect(screen.getByTestId(`row-control-mapping-${boundary.id}`).textContent).toContain("Outcome unverified");
    }
    expect(screen.getByText(/records do not prove any control stopped this case/i)).toBeTruthy();
    expect(screen.queryByTestId("link-defense-loot-viewer")).toBeNull();
    expect(screen.getByText(/SharkJack, WiFi Pineapple, and LAN Turtle use legacy SCP paths with host verification disabled/)).toBeTruthy();
    expect(screen.getByText(/browser cannot read Pi-local/)).toBeTruthy();
    expect(screen.getByText(/Those files are separate from owner-bound signed Pi2 evidence/)).toBeTruthy();
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    for (let i = 0; i < PHASES.length; i++) fireEvent.click(screen.getByTestId("button-advance-simulation"));
    expect(screen.getByTestId("status-simulation-outcome").textContent).toMatch(/WITHHOLD \/ simulated decision/);
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("button-boundary-relay"));
    expect(screen.getByTestId("text-selected-boundary").textContent).toMatch(/relay/);
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("text-step-1").textContent).toBe("Awaiting local step");
  });

  it("is reachable from the fleet and registered as an exact app route", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    const fleet = readFileSync("src/pages/PiFleetDashboard.tsx", "utf8");
    const header = readFileSync("src/components/Header.tsx", "utf8");
    expect(app).toContain('<Route path="/pi-fleet/defense-case" component={DefenseCase} />');
    expect(fleet).toContain('<Link href="/pi-fleet/defense-case" data-testid="link-defense-case"');
    expect(header).toContain("{ label: 'Defense Case',          href: '/pi-fleet/defense-case'");
  });

  it("fetches an authenticated PDF blob, renders it, offers download, and revokes its object URL", async () => {
    getTokenMock.mockResolvedValue("clerk-session-token");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      blob: async () => new Blob(["%PDF-original"], { type: "application/pdf" }),
    }));
    const createObjectURL = vi.fn(() => "blob:authenticated-handout");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(<DefenseCase />);
    expect(await screen.findByTestId("viewer-hf-handout")).toBeTruthy();
    expect(screen.getByTestId("link-download-hf-handout").getAttribute("href")).toBe("blob:authenticated-handout");
    expect(fetchMock).toHaveBeenCalledWith("/api/pi-fleet/defense-case/handout", {
      credentials: "include",
      headers: { Authorization: "Bearer clerk-session-token" },
    });
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:authenticated-handout");
  });

  it("uses the local platform token and presents an explicit access-denied error", async () => {
    localStorage.setItem("platform_token", "local-hub-token");
    const fetchMock = vi.fn(async () => ({ ok: false, status: 403, blob: async () => new Blob() }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DefenseCase />);
    expect(await screen.findByTestId("status-handout-error")).toBeTruthy();
    expect(screen.getByTestId("status-handout-error").textContent).toMatch(/Access denied/i);
    expect(fetchMock).toHaveBeenCalledWith("/api/pi-fleet/defense-case/handout", {
      credentials: "include",
      headers: { Authorization: "Bearer local-hub-token" },
    });
    expect(screen.queryByTestId("viewer-hf-handout")).toBeNull();
  });
});