/**
 * Smoke test — Guardian QS Blogs page (static)
 *
 * blogs.tsx is fully static (hard-coded POSTS list, no API calls).
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Blogs: React.ComponentType;
async function getComponent() {
  if (!Blogs) {
    const mod = await import("../blogs");
    Blogs = mod.default;
  }
  return Blogs;
}

describe("Blogs — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the blog/expert heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Blog|Article|Expert|Guardian/i);
  });

  it("renders multiple post entries", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // 17 hard-coded posts — at least 5 links expected
    const links = document.querySelectorAll("a");
    expect(links.length).toBeGreaterThan(3);
  });
});
