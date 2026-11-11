import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import ProjectEnclave from "../project/enclave";
beforeEach(() => {
  // This is a control-layout test, not a live project read. Keep the explicit
  // unavailable API response local instead of issuing Node relative-URL fetches.
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: false, status: 503, json: async () => ({ error: "fixture_unavailable" }),
  })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "1" }],
}));

describe("ProjectEnclave UI accessibility and structure", () => {
  it("renders with properly labeled refresh button", async () => {
    render(<ProjectEnclave />);
    const refreshBtn = await screen.findByRole("button", { name: /Refresh status/i });
    expect(refreshBtn).toBeInTheDocument();
    expect(refreshBtn.className).toContain("min-h-[44px]");
  });
});
