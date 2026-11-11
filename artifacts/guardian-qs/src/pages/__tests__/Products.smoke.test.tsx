/**
 * Smoke test — Guardian QS Products page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../Products"); Cmp = m.default; }
  return Cmp;
}

// Cold source transformation is setup, not part of the render-time assertion.
// Import errors and a hung import still fail the suite through this bounded hook.
beforeAll(async () => { await load(); }, 30_000);

describe("Products — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("shows the current commercial groups and named offers", async () => {
    const C = await load();
    render(<C />);
    fireEvent.click(screen.getByTestId("button-view-all"));
    expect(screen.getByText("Commercial Products")).toBeTruthy();
    expect(screen.getByText("Enterprise Platforms")).toBeTruthy();
    expect(screen.queryByText("Free Tools & Evaluations")).toBeNull();
    expect(screen.getByText("Kojie Calculator Bundle")).toBeTruthy();
    expect(screen.getByText("Proposed or Pilot Offers")).toBeTruthy();
    expect(screen.getByText("Kojie Nuclear Calculator Suite")).toBeTruthy();
    expect(screen.getByText("Pen Testing Pi — Pi 2")).toBeTruthy();
    expect(screen.getByText("SpiderClaw Standalone")).toBeTruthy();
    expect(screen.getByText("PCM4 Nucleus Edge")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Customer workspaces/ }).every(link =>
      link.getAttribute("href") === "/sovereign-wl-composer/launch")).toBe(true);
    const { PRODUCTS } = await import("../Products");
    const whiteLabel = PRODUCTS.find((product) => product.id === "sovereign-wl");
    const pi2 = PRODUCTS.find((product) => product.id === "pen-testing-pi");
    const verigate = PRODUCTS.find((product) => product.id === "verigate");
    const gpRtos = PRODUCTS.find((product) => product.id === "gp-rtos");
    const spiderClaw = PRODUCTS.find((product) => product.id === "spiderclaw");
    const pcm4 = PRODUCTS.find((product) => product.id === "pcm4-nucleus-edge");
    expect(whiteLabel?.ctaHref).toBe("/sovereign-wl-composer/launch");
    expect(whiteLabel?.oneLiner).toMatch(/branded workspace.*reported Pi and security posture.*customer-owned user and key governance/i);
    expect(whiteLabel?.oneLiner).toMatch(/separately licensed capability/i);
    expect(whiteLabel?.oneLiner).not.toMatch(/automatically enabled/i);
    expect(whiteLabel?.bullets.join(" ")).toMatch(/full access from possession of a key/i);
    expect(whiteLabel?.bullets.join(" ")).toMatch(/does not establish hardware state or enforce controls/i);
    expect(pi2?.specs).toContainEqual({
      label: "Pricing",
      value: "From $7,500 + $990/month or $9,900/year",
    });
    expect(gpRtos?.name).toBe("GP_RTOS POSIX Proof Runtime");
    expect(gpRtos?.specs).toContainEqual({
      label: "Pricing",
      value: "$0 evaluation · $24,900/host/year · $99,000/5 hosts/year",
    });
    expect(gpRtos?.specs).toContainEqual({
      label: "Not established",
      value: "Native RTOS target execution · certification · field WCET",
    });
    expect(gpRtos?.specs).toContainEqual({
      label: "Formal materials",
      value: "Source specifications included; not checked by this package",
    });
    expect(spiderClaw?.specs).toContainEqual({
      label: "Pricing",
      value: "$4,900/year supported node · evaluation media $0",
    });
    expect(verigate?.version).toBe("Edge Evaluation Runtime 0.1.0");
    expect(verigate?.specs).toContainEqual({
      label: "Evaluation pricing",
      value: "$0 kit · $39,900/year one environment · $149,000/year five environments",
    });
    expect(verigate?.specs).toContainEqual({
      label: "Not provided",
      value: "Media sealing · production API/auth · real decoder · certification",
    });
    expect(pcm4?.group).toBe("enterprise");
    expect(pcm4?.badge).toBe("Enterprise Core · Controlled Promotion");
    expect(pcm4?.ctaHref).toBe("/pcm4-stack");
    expect(pcm4?.specs).toContainEqual({
      label: "Production profile",
      value: "NC2 lossless baseline",
    });
    expect(pcm4?.specs).toContainEqual({
      label: "Boundary",
      value: "Codebooks are not encryption keys, certification, or guaranteed compression savings",
    });
  });
});
