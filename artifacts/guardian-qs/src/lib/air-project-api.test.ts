import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAirDraft } from "./air-project-api";

const state = vi.hoisted(() => ({ token: "synthetic-air-session-a" as string | null }));
vi.mock("./api", () => ({
  getStoredToken: () => state.token,
  getApiBase: () => "",
  apiHeaders: (extra?: Record<string, string>) => ({
    "Content-Type": "application/json",
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    ...extra,
  }),
}));

const file = new File(["synthetic workbook bytes"], "synthetic.xlsx");
const record = { id: "synthetic-upload", status: "retained-draft" };
const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
let calls: { url: string; init?: RequestInit }[];

beforeEach(() => {
  state.token = "synthetic-air-session-a";
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return reply(calls.length === 1
      ? { id: record.id, uploadUrl: "/api/projects/42/air-monitoring/uploads/synthetic-upload/bytes", storageMode: "hub-local" }
      : record);
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("iCAM multi-step upload session boundary", () => {
  it("requires a session before reservation or source transmission", async () => {
    state.token = null;
    await expect(saveAirDraft(42, file, "a".repeat(64), "{}")).rejects.toThrow(/authenticated/);
    expect(calls).toHaveLength(0);
  });

  it("saves all three steps under the unchanged session", async () => {
    await expect(saveAirDraft(42, file, "a".repeat(64), "{}")).resolves.toEqual(record);
    expect(calls.map(c => c.init?.method)).toEqual(["POST", "PUT", "POST"]);
    for (const call of calls)
      expect(call.init?.headers).toMatchObject({ Authorization: "Bearer synthetic-air-session-a" });
  });

  it.each([1, 2, 3])("stops after step %i if the account changes while its response is pending", async step => {
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (...args) => {
      const response = await base(...args);
      if (calls.length === step) state.token = "synthetic-air-session-b";
      return response;
    });
    await expect(saveAirDraft(42, file, "a".repeat(64), "{}")).rejects.toThrow(/unconfirmed/);
    expect(calls).toHaveLength(step);
    expect(calls.every(c => (c.init?.headers as Record<string, string>).Authorization === "Bearer synthetic-air-session-a")).toBe(true);
  });

  it("does not send project credentials to an external presigned storage URL", async () => {
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (...args) => {
      const response = await base(...args);
      return calls.length === 1
        ? reply({ id: record.id, uploadUrl: "https://storage.example.invalid/synthetic", storageMode: "hosted-private" }) as Response
        : response;
    });
    await saveAirDraft(42, file, "a".repeat(64), "{}");
    expect(calls[1].init?.headers).toEqual({ "Content-Type": "application/octet-stream" });
    expect(calls[1].init?.credentials).toBe("omit");
  });
});
