import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer t" }) }));

import { RadiologicalDemo } from "./RadiologicalDemo";

const step = (n: number) => ({ sequence: n, eventType: `rad.step${n}`, summary: `step ${n}`, recordedAt: "2025-01-01T00:00:00Z", details: {}, previousHash: n === 1 ? null : `${n - 1}`.repeat(64), hash: `${n}`.repeat(64), auditEventId: 4100 + n, receiptId: 70 + n, receiptSerial: 900 + n });
const run = (id: string, valid = true) => ({
  id, createdAt: "2025-01-01T00:00:00Z", demonstration: true,
  input: { grossCounts: 2400, backgroundCounts: 400, sampleMinutes: 10, backgroundMinutes: 10, efficiency: 0.25, areaCm2: 100 },
  output: { grossCpm: 240, backgroundCpm: 40, netCpm: 200, activityDpm: 800, activityBq: 13.3333, normalizedDpm100cm2: 800 },
  steps: [step(1), step(2)], digest: "d".repeat(64),
  verification: { valid, count: 2, scope: "run", signatureVerified: false }, limitations: ["Synthetic."],
});
const respond = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
let stored: ReturnType<typeof run>[] = [];
let postMode: "ok" | "network" | "500" = "ok";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  stored = []; postMode = "ok";
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      if (postMode === "network") throw new TypeError("Failed to fetch");
      if (postMode === "500") return respond({ error: "boom" }, 500);
      const r = run(`r${stored.length + 1}`); stored.unshift(r); return respond(r, 201);
    }
    const m = url.match(/radiological-demo\/(.+)$/);
    if (m) return respond({ ...run(m[1], false) });
    return respond({ runs: stored });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const mount = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { qc, ...render(<QueryClientProvider client={qc}><RadiologicalDemo identity="u:a" /></QueryClientProvider>) };
};

describe("RadiologicalDemo", () => {
  it("shows empty state and synthetic disclaimer", async () => {
    mount();
    expect(await screen.findByTestId("status-radiological-empty")).toBeTruthy();
    expect(screen.getByTestId("text-demo-disclaimer").textContent).toMatch(/not site data.*calibration.*MDA.*release/);
  });

  it("posts defaults, shows formulas, real audit ids/serials, no signature claim, invalidates scope", async () => {
    const { qc } = mount();
    await screen.findByTestId("status-radiological-empty");
    const spy = vi.spyOn(qc, "invalidateQueries");
    fireEvent.click(screen.getByTestId("button-run-calculation"));
    await screen.findByTestId("status-run-saved");
    const post = fetchMock.mock.calls.find(c => c[1]?.method === "POST")!;
    expect(JSON.parse(post[1].body)).toEqual({ grossCounts: 2400, backgroundCounts: 400, sampleMinutes: 10, backgroundMinutes: 10, efficiency: 0.25, areaCm2: 100 });
    expect(screen.getByTestId("text-out-Net rate").textContent).toBe("200 cpm");
    expect(screen.getByTestId("text-out-Activity (SI)").textContent).toBe("13.333 Bq");
    expect(screen.getByTestId("text-audit-id-2").textContent).toBe("4102");
    expect(screen.getByTestId("text-receipt-serial-2").textContent).toBe("902");
    expect(screen.getByTestId("text-signature-status").textContent).toContain("not verified");
    expect(spy).toHaveBeenCalledWith({ queryKey: ["audit-evidence", "u:a"] });
    expect(await screen.findByTestId("row-radiological-r1")).toBeTruthy();
  });

  it("recheck GET shows refreshed database verification", async () => {
    stored = [run("r9")];
    mount();
    await screen.findByTestId("panel-run-r9");
    expect(screen.getByTestId("text-sequence-verdict").textContent).toContain("consistent");
    fireEvent.click(screen.getByTestId("button-recheck-run"));
    await screen.findByTestId("text-recheck-done");
    expect(screen.getByTestId("text-sequence-verdict").textContent).toContain("NOT consistent");
    expect(fetchMock.mock.calls.some(c => String(c[0]).endsWith("/radiological-demo/r9"))).toBe(true);
  });

  it("network failure reports persistence unknown and does not retry", async () => {
    postMode = "network";
    mount();
    await screen.findByTestId("status-radiological-empty");
    fireEvent.click(screen.getByTestId("button-run-calculation"));
    expect((await screen.findByTestId("status-run-uncertain")).textContent).toContain("Persistence unknown");
    expect(fetchMock.mock.calls.filter(c => c[1]?.method === "POST").length).toBe(1);
  });

  it("server error leaves persistence uncertain; invalid input blocks submit", async () => {
    postMode = "500";
    mount();
    await screen.findByTestId("status-radiological-empty");
    fireEvent.click(screen.getByTestId("button-run-calculation"));
    expect((await screen.findByTestId("status-run-uncertain")).textContent).toContain("HTTP 500");
    fireEvent.change(screen.getByTestId("input-efficiency"), { target: { value: "1.5" } });
    await waitFor(() => expect((screen.getByTestId("button-run-calculation") as HTMLButtonElement).disabled).toBe(true));
  });
});
