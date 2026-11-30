import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./recruitingApi", () => ({ getRecruitingSessionId: () => "test-session" }));
vi.mock("./auth", () => ({ authHeaders: () => ({}) }));

import { listAllMessages, listAllScoutMessages } from "./api";

describe("scout candidate history", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("loads gated candidates beyond 200 even if a new run inserts while paging", async () => {
    const requestedCursors: (number | null)[] = [];
    const rows = Array.from({ length: 201 }, (_, i) => ({
      id: 201 - i, status: i === 0 || i === 200 ? "rejected" : "draft",
    }));
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const url = new URL(input, "http://localhost");
      expect(url.searchParams.get("sequenceId")).toBe("42");
      const beforeId = url.searchParams.get("beforeId") ? Number(url.searchParams.get("beforeId")) : null;
      requestedCursors.push(beforeId);
      if (beforeId !== null) rows.unshift({ id: 202, status: "draft" });
      const eligible = rows.filter((r) => beforeId === null || r.id < beforeId);
      return {
        ok: true,
        json: async () => ({
          messages: eligible.slice(0, 200),
          hasMore: eligible.length > 200,
        }),
      };
    }));

    const messages = await listAllScoutMessages(42);
    expect(messages).toHaveLength(201);
    expect(messages[0].status).toBe("rejected");
    expect(messages[200].id).toBe(1);
    expect(messages.some((m) => m.id === 202)).toBe(false);
    expect(requestedCursors).toEqual([null, 2]);
  });

  it("loads the default cross-scout inbox without a sequence filter", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const url = new URL(input, "http://localhost");
      expect(url.searchParams.has("sequenceId")).toBe(false);
      return { ok: true, json: async () => ({ messages: [{ id: 5, status: "rejected" }], hasMore: false }) };
    }));
    expect(await listAllMessages()).toEqual([{ id: 5, status: "rejected" }]);
  });

  it("fails explicitly rather than showing an incomplete roster", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({ error: "temporarily unavailable" }) })));
    await expect(listAllScoutMessages(42)).rejects.toThrow("temporarily unavailable");
  });
});