import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanyNav } from "@workspace/brand-tokens/company-nav";
import WhiteLabelOverview from "@workspace/brand-tokens/white-label-overview";

describe("document-first public entry", () => {
  it("offers only CMMC White Label in Products and preserves base-aware company links", () => {
    const html = renderToStaticMarkup(<CompanyNav base="/kojie-tools/" current="/white-label" />);
    const products = /<details[^>]*>([\s\S]*?)<\/details>/.exec(html)?.[1] ?? "";
    expect(products).toContain("Products");
    expect(products).toContain("CMMC White Label");
    expect(products).not.toContain("Governance WhiteLabel");
    expect(products).toContain('href="/kojie-tools/white-label"');
    expect(products.match(/<a /g)).toHaveLength(1);
    expect(html).not.toContain('href="/kojie-tools/nucleus"');
    expect(html).toContain('href="/kojie-tools/about"');
    const root = renderToStaticMarkup(<CompanyNav base="/" />);
    expect(root).toContain('href="/white-label"');
    expect(root).not.toContain('href="//');
  });
  it("links to the actual protected entry without CUI or authorization claims", () => {
    const html = renderToStaticMarkup(<WhiteLabelOverview documentsHref="https://documents.example.test/documents.html" />);
    expect(html).toContain('href="https://documents.example.test/documents.html"');
    expect(html).toContain("Current pilot: non-CUI material only");
    expect(html).toContain("pilot");
    expect(html).toContain("<h1>CMMC White Label</h1>");
    expect(html).toContain("Approved testers only");
    expect(html).toContain("Separate from Governance WhiteLabel");
    expect(html).toContain("not an enabled or qualified capability");
    expect(html).not.toContain("FedRAMP authorized");
    expect(html).not.toContain("CMMC certified");
  });
  it("shows the actual readiness blocker instead of linking into shared sign-in", () => {
    for (const value of [undefined, "/sovereign-wl-composer/documents.html", "//evil.test/documents.html",
      "javascript:alert(1)", "https://user:password@evil.test/documents.html",
      "https://room.test/documents.html?next=https://evil.test", "https://room.test/documents.html#token",
      "https://room.test/landing", "https://room.test:8443/documents.html", "https://room.test/\\documents.html"]) {
      const html = renderToStaticMarkup(<WhiteLabelOverview documentsHref={value} />);
      expect(html).toContain("documents-destination-unavailable");
      expect(html).not.toContain("link-open-documents");
    }
  });
});
