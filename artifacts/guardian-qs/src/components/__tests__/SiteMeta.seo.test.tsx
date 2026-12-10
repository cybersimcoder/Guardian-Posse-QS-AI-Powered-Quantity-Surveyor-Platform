import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import SiteMeta from "../SiteMeta";
import pages from "@/lib/public-seo.json";

afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

describe("public source/rendered metadata contract", () => {
  it("uses the reviewed page metadata even when an older page supplies stale values", () => {
    for (const [path, page] of Object.entries(pages)) {
      window.history.replaceState(null, "", path);
      const view = render(<SiteMeta title="Old title" description="Old offer" canonical="https://kojie.works/" />);
      expect(document.title).toBe(page.title);
      expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(page.description);
      expect(document.querySelector('meta[property="og:description"]')?.getAttribute("content")).toBe(page.description);
      expect(document.querySelector('meta[name="twitter:description"]')?.getAttribute("content")).toBe(page.description);
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`https://guardianposse.com${path}`);
      expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
      view.unmount();
    }
  });
});
