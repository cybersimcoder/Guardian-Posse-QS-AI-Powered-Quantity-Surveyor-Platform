import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CompanyWebsiteBrief, NOT_STATED, type WebsiteBrief } from "./CompanyWebsiteBrief";

afterEach(cleanup);
const keys = ["who", "what", "when", "where", "why", "how"] as const;
const mk = (stated: string[], publishedAt: string | null = null): WebsiteBrief => ({
  version: 1, retrievedAt: "2025-03-10T12:00:00Z", homepageUrl: "https://a.com", pagesReviewed: 3,
  sections: keys.map((k) => ({
    key: k, title: k.toUpperCase(),
    status: stated.includes(k) ? "website_stated" : "not_stated",
    findings: stated.includes(k) ? [{ excerpt: `quote ${k}`, sourceUrl: `https://a.com/${k}`, sourcePath: `/${k}`, retrievedAt: "2025-03-10T12:00:00Z", publishedAt }] : [],
  })),
});

describe("CompanyWebsiteBrief", () => {
  it("renders all six sections with quotes and citations", () => {
    render(<CompanyWebsiteBrief brief={mk([...keys])} />);
    for (const k of keys) {
      expect(screen.getByTestId(`brief-section-${k}`)).toBeTruthy();
      expect(screen.getByText(`\u201Cquote ${k}\u201D`)).toBeTruthy();
      expect(screen.getByTestId(`brief-source-${k}-0`).getAttribute("href")).toBe(`https://a.com/${k}`);
    }
    expect(screen.getByTestId("website-brief-disclaimer").textContent).toMatch(/not independently verified/);
    expect(screen.getByTestId("website-brief-disclaimer").textContent).toMatch(/BDM Angle/);
  });
  it("shows exact missing state", () => {
    render(<CompanyWebsiteBrief brief={mk(["who"])} />);
    expect(screen.getAllByText(NOT_STATED)).toHaveLength(5);
    expect(NOT_STATED).toBe("Not stated on the reviewed pages.");
    expect(screen.getByTestId("brief-section-when")).toBeTruthy();
  });
  it("older board null explains regenerating", () => {
    render(<CompanyWebsiteBrief brief={null} />);
    expect(screen.getByTestId("website-brief-null").textContent).toMatch(/Refresh/);
    expect(screen.queryByTestId("brief-section-who")).toBeNull();
  });
  it("distinguishes publication from retrieval", () => {
    render(<CompanyWebsiteBrief brief={mk(["who", "what"], "2020-01-05T00:00:00Z")} />);
    expect(screen.getByTestId("brief-retrieved-who-0").textContent).toMatch(/^Retrieved/);
    expect(screen.getByTestId("brief-published-who-0").textContent).toMatch(/^Published by site/);
  });
  it("omits published line when null", () => {
    render(<CompanyWebsiteBrief brief={mk(["who"])} />);
    expect(screen.queryByTestId("brief-published-who-0")).toBeNull();
    expect(screen.getByTestId("brief-retrieved-who-0")).toBeTruthy();
  });
});
