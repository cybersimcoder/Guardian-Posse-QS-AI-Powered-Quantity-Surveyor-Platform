import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import BrownFederalDemo from "../BrownFederalDemo";

beforeAll(() => {
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(cleanup);

describe("Brown Federal public platform demo", () => {
  it("renders the synthetic, read-only Brown Federal workspace without partner branding", () => {
    render(<BrownFederalDemo />);

    expect(screen.getByText("BROWN FEDERAL")).toBeTruthy();
    expect(screen.getByText("Synthetic Demo Environment")).toBeTruthy();
    expect(screen.getByText("Project OLYMPUS")).toBeTruthy();
    expect(screen.getByText(/public synthetic snapshot only/i)).toBeTruthy();
    expect(screen.getByText(/all data presented is simulated/i)).toBeTruthy();
    expect(screen.getByText("Node Availability")).toBeTruthy();
    expect(screen.getByText("Receipt Acceptance")).toBeTruthy();
    expect(screen.getByText("Telemetry Freshness")).toBeTruthy();
    expect(screen.getByText("Attention Required")).toBeTruthy();
    expect(document.title).toBe("Brown Federal Services | Federal Program Intelligence Demo");

    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toMatch(/guardian\s+posse/i);
    expect(visibleText).not.toMatch(/guardian\s+qs/i);
    expect(visibleText).not.toMatch(/kojie/i);
  });

  it("keeps the public journey within the supported partner experience", () => {
    render(<BrownFederalDemo />);

    expect(screen.getByRole("link", { name: /brown federal services partner overview/i }).getAttribute("href"))
      .toBe("/partners/brown-ai");
    expect(screen.getByRole("link", { name: /pilot sign in/i }).getAttribute("href"))
      .toBe("/brown-federal-workspace");
    expect(screen.getByRole("link", { name: /request a connected pilot/i }).getAttribute("href"))
      .toBe("https://brownfederalservices.com");
  });

  it("supports read-only refresh and evidence navigation interactions", () => {
    render(<BrownFederalDemo />);

    fireEvent.click(screen.getByRole("button", { name: /refresh synthetic operational signals/i }));
    expect(screen.getByTestId("signal-refresh-status").textContent)
      .toMatch(/refreshing synthetic snapshot/i);

    fireEvent.click(screen.getByRole("button", { name: /open synthetic evidence receipt REC-8991/i }));
    expect(document.getElementById("brown-federal-REC-8991")?.className).toContain("ring-2");
  });

  it("is explicitly routed before the authenticated platform boundary", () => {
    const appSource = readFileSync(
      resolve(process.cwd(), "src/App.tsx"),
      "utf8",
    );
    const publicRouteIndex = appSource.indexOf('normalized === "/brown-federal-demo"');
    const gatedFallbackIndex = appSource.indexOf("return <GatedRouter />");

    expect(publicRouteIndex).toBeGreaterThan(-1);
    expect(gatedFallbackIndex).toBeGreaterThan(publicRouteIndex);
  });

  it("ships a Brown-owned initial HTML document before JavaScript runs", () => {
    const documentSource = readFileSync(
      resolve(process.cwd(), "brown-federal-demo/index.html"),
      "utf8",
    );

    expect(documentSource).toContain(
      "<title>Brown Federal Services | Federal Program Intelligence Demo</title>",
    );
    expect(documentSource).toContain('rel="icon"');
    expect(documentSource).toMatch(/synthetic/i);
    expect(documentSource).not.toMatch(/guardian\s+posse/i);
    expect(documentSource).not.toMatch(/guardian\s+qs/i);
    expect(documentSource).not.toMatch(/kojie/i);
  });
});