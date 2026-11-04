import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer tok" }) }));
vi.mock("@/lib/auth", () => ({ getToken: () => "tok", decodeTokenPayload: (t: string) => ({ sub: t }) }));
const hook = vi.fn();
vi.mock("@workspace/api-client-react", async (orig) => ({
  ...(await orig<object>()),
  useGetGovernanceProvenance: (...a: unknown[]) => hook(...a),
}));
import ProjectGovernance from "./ProjectGovernance";

const sha = (c: string) => c.repeat(64);
const ver = (id: string, c: string, basis: string) => ({ id, number: 1, sha256: sha(c), byteSize: 3, basis, capturedAt: "2026-01-02T00:00:00Z", projectSnapshot: basis === "file_bytes" ? null : { t: 1 } });
const asset = (id: string, kind: string, sourceKind: string, sourceId: number | null, projectId: string | null, v: ReturnType<typeof ver>) =>
  ({ id, kind, title: id, purpose: "p", projectId, sourceKind, sourceId, createdAt: "2026-01-01T00:00:00Z", currentVersion: v, reviewState: "unreviewed" });

const proj = asset("p1", "project", "qs_project", 3, null, ver("pv", "c", "qs_project_metadata"));
const linkedFile = asset("f1", "file", "file_capture", null, "p1", ver("fv", "b", "file_bytes"));
const looseFile = asset("f2", "file", "file_capture", null, null, ver("lv", "d", "file_bytes"));
const all = [proj, linkedFile, looseFile];
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  hook.mockReset();
  hook.mockImplementation((params: { projectId: number }) => ({
    data: { projectId: params.projectId, projectName: "Guardian Posse Platform — Internal CM", scope: "owner", status: "available", truncated: false, otcomplyBinding: "configured", sourceErrors: [],
      items: [{ id: "g1", kind: "report_revision", source: "gp", label: "Board report", sha256: sha("b"), recordedAt: "2026-01-02T00:00:00Z", origin: "gp_generated", custody: "gp_retained" }] },
    isLoading: false, isError: false, isFetching: false, refetch: vi.fn(),
  }));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/api/project-file-governance")) return json({ assets: all, sourceProjects: [], sourceProjectStatus: "available", truncated: false, limitations: [] });
    const a = all.find(x => url.includes(`/assets/${x.id}`))!;
    return json({ schema: "gp-project-file-governance/v1", asset: a, versions: [a.currentVersion], events: [], integrity: "consistent", limitations: [] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function open(id: string) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ProjectGovernance /></QueryClientProvider>);
  fireEvent.click(await screen.findByTestId(`button-select-asset-${id}`));
  await screen.findByText("integrity: consistent");
}

describe("ProjectGovernance provenance integration", () => {
  it("linked project renders chain without passing its snapshot hash as a digest", async () => {
    await open("p1");
    expect(await screen.findByTestId("panel-source-chain")).toBeTruthy();
    expect(screen.getByTestId("origin-g1").textContent).toContain("GP generated");
    for (const [params] of hook.mock.calls) expect(params).toEqual({ projectId: 3 });
  });

  it("file uses parent project's platform id and exact current byte digest", async () => {
    await open("f1");
    await screen.findByTestId("panel-source-chain");
    expect(hook).toHaveBeenLastCalledWith({ projectId: 3, sha256: sha("b") }, expect.anything());
    expect(hook.mock.calls.some(([p]) => (p as { sha256?: string }).sha256 === sha("c"))).toBe(false);
  });

  it("unlinked standalone file makes no provenance request", async () => {
    await open("f2");
    expect(await screen.findByTestId("text-source-chain-unlinked")).toBeTruthy();
    expect(screen.queryByTestId("panel-source-chain")).toBeNull();
    expect(hook).not.toHaveBeenCalled();
  });
});
