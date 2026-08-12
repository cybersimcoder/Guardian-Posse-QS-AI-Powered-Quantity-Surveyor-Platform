/**
 * Smoke test — Kojie Tools not-found page
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

afterEach(cleanup);

describe("kojie-tools not-found — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../not-found");
    expect(() => render(<C />)).not.toThrow();
  });
});
