import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import WithdrawnHomeNetworking from "../WithdrawnHomeNetworking";

afterEach(cleanup);
describe("withdrawn home networking offer", () => {
  it("shows a non-executing notice with correctly scoped pilot links", () => {
    render(<WithdrawnHomeNetworking />);
    expect(screen.getByRole("heading", { name: "Home networking setup is no longer offered" })).toBeTruthy();
    expect(screen.getByText(/Existing installations and historical evidence have not been deleted/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Product catalogue" }).getAttribute("href")).toBe("/products");
    expect(screen.getByRole("link", { name: "Separate MINT pilot" }).getAttribute("href")).toBe("/mint-networking");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("replaces both Guardian QS setup routes and removes the Hub appliance offer", () => {
    const source = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    for (const path of ["/home-network-sovereignty", "/gp-home-network"]) {
      expect(source).toContain(`path="${path}" component={WithdrawnHomeNetworking}`);
    }
    expect(source).not.toContain('from "@/pages/HomeNetworkSovereignty"');
    expect(source).not.toContain('from "@/pages/GpHomeNetworkPage"');
    const hub = readFileSync(resolve(process.cwd(), "src/pages/KojieHub.tsx"), "utf8");
    expect(hub).not.toContain("<HomeNetworkPiCard />");
  });

  it("withdraws the duplicate PCM setup route and its active navigation", () => {
    const root = resolve(process.cwd(), "../guardianposse-grid/src");
    const app = readFileSync(resolve(root, "App.tsx"), "utf8");
    expect(app).toContain('path="/home-network" component={WithdrawnHomeNetworking}');
    for (const file of [
      "components/Header.tsx", "pages/PiFleetDashboard.tsx",
      "pages/PersonalHubNetworking.tsx", "pages/ZeroClawCompliance.tsx",
      "pages/SovereignPlatformNetwork.tsx",
    ]) {
      expect(readFileSync(resolve(root, file), "utf8")).not.toMatch(/href:\s*["']\/home-network["']/);
    }
    expect(readFileSync(resolve(root, "pages/WithdrawnHomeNetworking.tsx"), "utf8")).not.toMatch(/fetch\(|\/api\/|<button/);
  });
});
