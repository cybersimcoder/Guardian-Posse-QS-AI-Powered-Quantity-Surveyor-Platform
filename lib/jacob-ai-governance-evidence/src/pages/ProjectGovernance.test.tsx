import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let token = "tok-a";
vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  apiHeaders: () => ({ "Content-Type": "application/json", Authorization: `Bearer ${token}` }),
}));
vi.mock("@/lib/auth", () => ({ getToken: () => token, decodeTokenPayload: (t: string) => ({ sub: t }) }));
import ProjectGovernance from "./ProjectGovernance";

const sha = (c: string) => c.repeat(64);
const version = (id: string, n: number, c: string) => ({ id, number: n, sha256: sha(c), byteSize: 3, basis: "file_bytes", capturedAt: "2026-01-02T00:00:00Z", projectSnapshot: null });
const asset = (cur: ReturnType<typeof version>, reviewState = "unreviewed") => ({
  id: "f1", kind: "file", title: "plan.pdf", purpose: "Uploaded file", projectId: null, sourceKind: "file_capture", sourceId: null,
  createdAt: "2026-01-01T00:00:00Z", currentVersion: cur, reviewState,
});
const ev = (id: string, seq: number, versionId: string, type: string, preimage: Record<string, unknown> = {}) =>
  ({ id, sequence: seq, versionId, type, capturedAt: "2026-01-03T00:00:00Z", previousHash: sha("0"), hash: sha("e"), preimage });
const detail = (a: ReturnType<typeof asset>, versions: unknown[], events: unknown[] = []) =>
  ({ schema: "gp-project-file-governance/v1", asset: a, versions, events, integrity: "consistent", limitations: [] });

let state: { register: unknown; detail: unknown };
let fetchMock: ReturnType<typeof vi.fn>;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><ProjectGovernance /></QueryClientProvider>);
}

beforeEach(() => {
  token = "tok-a";
  const v1 = version("v1", 1, "a");
  state = {
    register: { assets: [asset(v1)], sourceProjects: [], sourceProjectStatus: "available", truncated: false, limitations: [] },
    detail: detail(asset(v1), [v1]),
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.endsWith("/api/project-file-governance") ) return json(state.register);
    if (method === "GET" && url.includes("/assets/")) return json(state.detail);
    return json(state.detail);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function selectFile() {
  fireEvent.click(await screen.findByTestId("button-select-asset-f1"));
  await screen.findByTestId("text-verify-target");
}

describe("ProjectGovernance page", () => {
  it("captures a file only after authorization and opens its detail", async () => {
    setup();
    await screen.findByTestId("button-select-asset-f1");
    const file = new File(["abc"], "plan.pdf");
    fireEvent.change(screen.getByTestId("input-upload-file"), { target: { files: [file] } });
    const capture = screen.getByTestId("button-capture-file");
    expect(capture.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-authorize-upload"));
    expect(capture.hasAttribute("disabled")).toBe(false);
    fireEvent.click(capture);
    await screen.findByTestId("panel-detail");
    const post = fetchMock.mock.calls.find(c => c[0].endsWith("/files"))!;
    expect((post[1].body as FormData).get("authorized")).toBe("true");
    expect(new Headers(post[1].headers).get("content-type")).toBeNull();
    expect((await screen.findByTestId("text-detail-title")).textContent).toBe("plan.pdf");
  });

  it("targets only the current version for review and verify, and review resets on a new version", async () => {
    const v1 = version("v1", 1, "a"), v2 = version("v2", 2, "b");
    state.detail = detail(asset(v2), [v2, v1]);
    setup();
    await selectFile();
    expect(screen.queryByTestId("select-verify-version")).toBeNull();
    expect(screen.getByTestId("text-verify-target").textContent).toContain("v2");
    fireEvent.click(screen.getByTestId("checkbox-review-attest"));
    state.detail = detail(asset(v2, "reviewed"), [v2, v1], [ev("e1", 1, "v2", "owner_review", { decision: "reviewed" })]);
    fireEvent.click(screen.getByTestId("button-review-reviewed"));
    await waitFor(() => expect(fetchMock.mock.calls.some(c => c[0].endsWith("/reviews"))).toBe(true));
    const body = JSON.parse(fetchMock.mock.calls.find(c => c[0].endsWith("/reviews"))![1].body);
    expect(body).toEqual({ versionId: "v2", decision: "reviewed", attestation: true });
    await screen.findByTestId("message-review");
    expect(screen.getAllByTestId("status-review-reviewed").length).toBeGreaterThan(0);

    const v3 = version("v3", 3, "c");
    state.detail = detail(asset(v3, "unreviewed"), [v3, v2, v1]);
    await act(async () => { fireEvent.click(screen.getByTestId("button-refresh")); });
    await waitFor(() => expect(screen.getByTestId("text-verify-target").textContent).toContain("v3"));
    expect(screen.getAllByTestId("status-review-unreviewed").length).toBeGreaterThan(0);
  });

  it("shows MISMATCH for the latest current-version verification, separate from integrity", async () => {
    const v1 = version("v1", 1, "a");
    state.detail = detail(asset(v1), [v1], [ev("e1", 1, "v1", "capture"), ev("e2", 2, "v1", "file_verification", { match: false })]);
    setup();
    await selectFile();
    expect(screen.getByTestId("status-verification-result").textContent).toContain("MISMATCH");
    expect(screen.getByTestId("status-integrity").textContent).toContain("consistent");
  });

  it("consolidates coverage into four action groups with deduplicated server limits in a disclosure", async () => {
    state.register = { ...(state.register as object), limitations: ["Owner reviews are not independent.", "Owner reviews are not independent.", "Hash chains are unsigned."] };
    setup();
    const disclosure = await screen.findByTestId("coverage-technical-limits");
    expect(screen.getAllByTestId("coverage-group")).toHaveLength(4);
    expect(disclosure.querySelectorAll("li")).toHaveLength(2);
    const text = screen.getByTestId("panel-coverage").textContent ?? "";
    for (const claim of [/Nothing is observed automatically/, /AI use are shown only when recorded/, /unsigned and unanchored/, /independent review/, /Compliance/, /Store the original yourself/]) expect(text).toMatch(claim);
    expect(text).not.toMatch(/in progress|coming soon|underway/i);
  });

  it("explains verified cloud session on 403", async () => {
    fetchMock.mockImplementation(async () => json({ error: "A verified cloud API session is required for this project/file register." }, 403));
    setup();
    expect((await screen.findByTestId("error-register")).textContent).toMatch(/verified cloud API session/);
  });

  it("clears selection and form state on auth change", async () => {
    setup();
    await selectFile();
    fireEvent.change(screen.getByTestId("input-project-title"), { target: { value: "Secret project" } });
    token = "tok-b";
    state.register = { assets: [], sourceProjects: [], sourceProjectStatus: "available", truncated: false, limitations: [] };
    await act(async () => { window.dispatchEvent(new CustomEvent("gp-auth-changed")); });
    expect(screen.queryByTestId("panel-detail")).toBeNull();
    expect((screen.getByTestId("input-project-title") as HTMLInputElement).value).toBe("");
    await screen.findByTestId("status-register-empty");
  });
});
