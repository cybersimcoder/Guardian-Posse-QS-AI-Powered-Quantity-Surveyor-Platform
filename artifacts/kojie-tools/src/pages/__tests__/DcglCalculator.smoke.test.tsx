import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { fireEvent, render, cleanup } from "@testing-library/react";

vi.mock("@/components/DcglGovernedRuns", () => ({ default: () => null }));
vi.mock("@/components/PrintButton", () => ({ default: () => null }));

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("kojie-tools DcglCalculator — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../DcglCalculator");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("describes the displayed result as an entered-value screening comparison", async () => {
    const { default: C } = await import("../DcglCalculator");
    const { container } = render(React.createElement(C));
    const text = container.textContent ?? "";

    expect(text).toContain("At or below");
    expect(text).toContain("the entered DCGL_W screening value");
    expect(text).toContain("Source and approval not verified");
    expect(text).toContain("EMC outcome");
    expect(text).not.toMatch(/Meets NRC unrestricted release criteria|remediation required|Survey Unit Fails|mandatory individual investigation/i);

    const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    expect(description).toContain("screening values");
    expect(description).toContain("does not derive or verify site DCGLs");

    const schemas = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .map(script => JSON.parse(script.textContent ?? "{}"));
    const software = schemas.find(schema => schema["@type"] === "SoftwareApplication");
    const faq = schemas.find(schema => schema["@type"] === "FAQPage");
    expect(software.description).toContain("screening values");
    expect(software.description).not.toMatch(/10 CFR 20\.1402 compliant|automatic.*failure/i);
    expect(JSON.stringify(faq)).toContain("catalog screening reference");
    expect(JSON.stringify(faq)).toContain("does not calculate DCGL_EMC");
  });

  it("prints a screening-only report without categorical release or remediation claims", async () => {
    const { default: C } = await import("../DcglCalculator");
    const { container } = render(React.createElement(C));
    const reportDocument = { write: vi.fn(), close: vi.fn() };
    const popup = { document: reportDocument };
    const open = vi.spyOn(window, "open").mockReturnValue(popup as unknown as Window);

    const reportButton = Array.from(container.querySelectorAll("button"))
      .find(button => button.textContent?.includes("Generate Professional Report"));
    expect(reportButton).toBeDefined();
    fireEvent.click(reportButton!);

    const reportHtml = reportDocument.write.mock.calls[0]?.[0] as string;
    expect(open).toHaveBeenCalled();
    expect(reportHtml).toContain("Screening only:");
    expect(reportHtml).toContain("At or below entered screening value");
    expect(reportHtml).toContain("10 CFR 20.1402 sets radiological criteria");
    expect(reportHtml).toContain("NUREG-1757");
    expect(reportHtml).toContain("provides decommissioning guidance");
    expect(reportHtml).toMatch(/Elevated Measurement Comparison \(EMC\)<\/td><td>Not evaluated/);
    expect(reportHtml).not.toMatch(/Meets NRC unrestricted release criteria|remediation required|mandatory individual investigation|automatic survey unit failure|10 CFR 20\.1402 compliant/i);
    open.mockRestore();
  });
});
