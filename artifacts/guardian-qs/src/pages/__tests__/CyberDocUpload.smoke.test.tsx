import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../CyberDocUpload"); Cmp = m.default; }
  return Cmp;
}

describe("CyberDocUpload — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("links CyberDocs to the OTComply website", async () => {
    const C = await load();
    render(<C />);
    const link = screen.getByTestId("cyberdoc-otcomply-link");
    expect(link.getAttribute("href")).toBe("https://otcomply.com");
    expect(link.getAttribute("target")).toBe("_blank");
  });
});
