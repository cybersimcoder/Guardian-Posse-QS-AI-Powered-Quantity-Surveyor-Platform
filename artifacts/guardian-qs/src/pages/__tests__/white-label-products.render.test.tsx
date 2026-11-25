import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanyNav } from "@workspace/brand-tokens/company-nav";
import WhiteLabelOverview from "@workspace/brand-tokens/white-label-overview";

describe("document-first public entry", () => {
  it("offers only White Label in Products and preserves base-aware company links", () => {
    const html = renderToStaticMarkup(<CompanyNav base="/kojie-tools/" current="/white-label" />);
    const products = /<details[^>]*>([\s\S]*?)<\/details>/.exec(html)?.[1] ?? "";
    expect(products).toContain("Products");
    expect(products).toContain('href="/kojie-tools/white-label"');
    expect(products.match(/<a /g)).toHaveLength(1);
    expect(html).not.toContain('href="/kojie-tools/nucleus"');
    expect(html).toContain('href="/kojie-tools/about"');
    const root = renderToStaticMarkup(<CompanyNav base="/" />);
    expect(root).toContain('href="/white-label"');
    expect(root).not.toContain('href="//');
  });
  it("links to the actual protected entry without CUI or authorization claims", () => {
    const html = renderToStaticMarkup(<WhiteLabelOverview documentsHref="/sovereign-wl-composer/documents.html" />);
    expect(html).toContain('href="/sovereign-wl-composer/documents.html"');
    expect(html).toContain("Non-CUI");
    expect(html).toContain("pilot");
    expect(html).not.toContain("FedRAMP authorized");
    expect(html).not.toContain("CMMC certified");
  });
});
