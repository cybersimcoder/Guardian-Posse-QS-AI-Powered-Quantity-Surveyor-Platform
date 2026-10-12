// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import DefenseTestProcedure from "./DefenseTestProcedure";
import manifest from "../../../../docs/defense/qualification-manifest.json";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const gates = Array.from({ length: 8 }, (_, i) => ({ id: `GATE-${String(i + 1).padStart(2, "0")}` }));
describe("Defense test procedure source admission", () => {
  it("renders the numbered method and does not fetch or execute automatically", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<DefenseTestProcedure />);
    expect(screen.getByText("STEP 6")).toBeTruthy();
    expect(screen.getByText(/historical determinism/i)).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("reports only a server-reported source match, never a production PASS", async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL) => ({ ok: true, json: async () => ({ gates, sourceManifest: manifest }) }));
    vi.stubGlobal("fetch", fetch);
    render(<DefenseTestProcedure />);
    fireEvent.click(screen.getByRole("button", { name: "Check installed test definition" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("MATCHED:"));
    expect(screen.getByRole("status").textContent).toContain("not independent runtime attestation");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain("ai-escape-pentest/gates");
  });
  it.each([undefined, { ...manifest, sourceSha256: "0".repeat(64) }])("rejects missing or different API fingerprints", async sourceManifest => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ gates, sourceManifest }) })));
    render(<DefenseTestProcedure />);
    fireEvent.click(screen.getByRole("button", { name: "Check installed test definition" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("NOT MATCHED"));
  });
  it("surfaces read failure without claiming deployment or retrying", async () => {
    const fetch = vi.fn(async () => { throw Error("fixture unavailable"); });
    vi.stubGlobal("fetch", fetch);
    render(<DefenseTestProcedure />);
    fireEvent.click(screen.getByRole("button", { name: "Check installed test definition" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("UNVERIFIED"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
