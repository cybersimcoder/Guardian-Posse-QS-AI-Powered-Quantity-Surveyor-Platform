/**
 * ErrorBoundary — smoke tests
 *
 * Confirms:
 *  1. Children render normally when there is no error.
 *  2. When a child throws during render, the fallback is shown instead of
 *     re-throwing (the full page crash is prevented).
 *  3. A custom `fallback` prop is rendered instead of the default strip.
 *  4. The `label` prop appears in the default fallback message.
 *  5. console.error is called with the section label when a crash occurs.
 *
 * console.error is suppressed inside the "throws" tests because React
 * always logs render errors to the console; silencing it keeps CI output
 * clean without hiding real failures.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ErrorBoundary } from "../ErrorBoundary";

// ── Helper: a component that unconditionally throws on render ──────────────
function BombComponent(): never {
  throw new Error("test render crash");
}

// ── Helper: a well-behaved component ──────────────────────────────────────
function OkComponent() {
  return <div data-testid="ok-child">ok</div>;
}

// ── Suppress React's own console.error during throw tests ─────────────────
function suppressConsoleError() {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Suite ──────────────────────────────────────────────────────────────────

describe("ErrorBoundary — normal render (no error)", () => {
  it("renders children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <OkComponent />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId("ok-child")).toBeTruthy();
  });

  it("does NOT render the fallback when children are healthy", () => {
    render(
      <ErrorBoundary>
        <OkComponent />
      </ErrorBoundary>,
    );
    expect(screen.queryByTestId("error-boundary-fallback")).toBeNull();
  });
});

describe("ErrorBoundary — crash isolation (child throws)", () => {
  beforeEach(() => {
    suppressConsoleError();
  });

  it("renders the default fallback instead of re-throwing", () => {
    render(
      <ErrorBoundary>
        <BombComponent />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId("error-boundary-fallback")).toBeTruthy();
  });

  it("default fallback contains 'temporarily unavailable'", () => {
    render(
      <ErrorBoundary>
        <BombComponent />
      </ErrorBoundary>,
    );
    expect(
      screen.getByTestId("error-boundary-fallback").textContent,
    ).toMatch(/temporarily unavailable/i);
  });

  it("renders a custom fallback node when the `fallback` prop is provided", () => {
    render(
      <ErrorBoundary fallback={<div data-testid="custom-fallback">custom</div>}>
        <BombComponent />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId("custom-fallback")).toBeTruthy();
    expect(screen.queryByTestId("error-boundary-fallback")).toBeNull();
  });

  it("includes the `label` prop in the default fallback message", () => {
    render(
      <ErrorBoundary label="Platform Pipeline">
        <BombComponent />
      </ErrorBoundary>,
    );
    expect(
      screen.getByTestId("error-boundary-fallback").textContent,
    ).toContain("Platform Pipeline");
  });

  it("calls console.error with the section label when a crash occurs", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary label="GpPlatformMap">
        <BombComponent />
      </ErrorBoundary>,
    );
    const calls = spy.mock.calls.map((c) => String(c[0]));
    expect(calls.some((msg) => msg.includes("GpPlatformMap"))).toBe(true);
  });
});
