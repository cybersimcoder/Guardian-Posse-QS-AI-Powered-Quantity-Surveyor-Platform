/**
 * Module-integrity smoke test — SpiderclawHak5Hub
 * Verifies the page imports without crashing in jsdom.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";

afterEach(cleanup);

vi.mock("@/lib/api", () => ({ getApiBase: () => "http://localhost:8080/" }));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useLocation: () => ["/spiderclaw-hak5", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

// Silence fetch — Hak5Hub doesn't fetch on mount, but guard anyway
vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
  ok: true,
  json: async () => ({}),
}));

describe("SpiderclawHak5Hub — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../SpiderclawHak5Hub");
    expect(() => render(React.createElement(C))).not.toThrow();
  });
});
