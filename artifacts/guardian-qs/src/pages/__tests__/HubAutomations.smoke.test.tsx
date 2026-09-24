/**
 * HubAutomations — smoke test (FAM-HAZ GP-#2955–#2964)
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";

// Mock @/lib/api before any module evaluation
vi.mock("@/lib/api", () => ({
  getApiBase:     () => "http://localhost:8080",
  apiHeaders:     () => ({ "Content-Type": "application/json" }),
  getStoredToken: () => null,
}));

// restoreMocks+clearMocks reset vi.stubGlobal between tests — re-stub in beforeEach
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok:   true,
    json: async () => ({ ok: true, hooks: [], log: [], total: 0 }),
  }));
});

afterEach(() => cleanup());

async function load() {
  const mod = await import("../HubAutomations");
  return mod.default;
}

// Helper: render + flush async effects in one go
async function mount() {
  const C = await load();
  await act(async () => { render(<C />); });
  return C;
}

describe("HubAutomations — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });

  it("shows the BFS Automations heading", async () => {
    await mount();
    expect(screen.getAllByText(/BFS Automations/i).length).toBeGreaterThan(0);
  });

  it("shows the Zapier setup guide section", async () => {
    await mount();
    expect(screen.getAllByText(/Setup Guide/i).length).toBeGreaterThan(0);
  });

  it("shows the Manual Triggers section", async () => {
    await mount();
    expect(screen.getAllByText(/Manual Triggers/i).length).toBeGreaterThan(0);
  });

  it("shows the Pi Offline Alerts section", async () => {
    await mount();
    expect(screen.getAllByText(/Pi Offline Alerts/i).length).toBeGreaterThan(0);
  });

  it("shows the Trigger History section", async () => {
    await mount();
    expect(screen.getAllByText(/Trigger History/i).length).toBeGreaterThan(0);
  });

  it("shows the FAM-HAZ invention register", async () => {
    await mount();
    expect(screen.getByText(/FAM-HAZ/i)).toBeTruthy();
  });
});
