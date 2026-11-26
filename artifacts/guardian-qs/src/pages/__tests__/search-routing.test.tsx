import { describe, it, expect } from "vitest";
import { matchRoute, useRouter } from "wouter";
import { renderHook } from "@testing-library/react";
import source from "../../App.tsx?raw";

// Read the real route table instead of maintaining a second list of allowed
// paths. These assertions protect the pre-auth guard's matching contract.
const table = source.split("function workspaceRoutes()")[1].split("function GatedRouter()")[0];
const patterns = [...table.matchAll(/<Route path="([^"]+)"/g)].map(m => m[1]);
const known = (pathname: string) => {
  const hook = renderHook(() => useRouter());
  const result = patterns.some(pattern => matchRoute(hook.result.current.parser, pattern, pathname)[0]);
  hook.unmount();
  return result;
};

describe("pre-auth workspace route recognition", () => {
  it("rejects invented public paths rather than sending them to sign-in", () => {
    expect(known("/search-readiness-nonexistent-2227")).toBe(false);
    expect(known("/not-a-project/1/marssim")).toBe(false);
    expect(source).toContain("if (!known) return <NotFound />");
    expect(source.indexOf("if (!known) return <NotFound />")).toBeLessThan(source.indexOf("return <ClerkGate>{content}"));
  });
  it("preserves real nested project, calculator, and dashboard routes", () => {
    for (const path of ["/dashboard", "/projects/17/marssim", "/projects/17/air-monitoring", "/project/17/air-monitoring", "/calc/dcgl"]) {
      expect(known(path), path).toBe(true);
    }
    expect(source).toContain('normalized.startsWith("/sign-in")');
    expect(source).toContain('normalized.startsWith("/sign-up")');
  });
});
