/**
 * GP Mastery — Home page smoke test
 *
 * Confirms the page imports cleanly and renders its headline content.
 */
import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

beforeAll(() => {
  if (!window.IntersectionObserver) {
    (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
});

afterEach(cleanup);

describe("GP Mastery — Home page smoke", () => {
  it("renders without throwing and shows the program headline", async () => {
    const { default: Home } = await import("../Home");
    render(<Home />);
    // The page must render at least one visible heading
    const headings = screen.getAllByRole("heading");
    expect(headings.length).toBeGreaterThan(0);
  });
});
