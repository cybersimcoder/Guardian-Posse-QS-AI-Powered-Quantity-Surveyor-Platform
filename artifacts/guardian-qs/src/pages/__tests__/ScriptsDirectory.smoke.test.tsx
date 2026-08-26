/**
 * Smoke coverage for the customer-facing script operations field manual.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

afterEach(cleanup);

describe("ScriptsDirectory", () => {
  it("renders the repository-root guidance and safe command workflow", async () => {
    vi.resetModules();
    const { default: ScriptsDirectory } = await import("../ScriptsDirectory");
    render(<ScriptsDirectory />);

    expect(document.body.textContent).toMatch(/Before you run anything/i);
    expect(document.body.textContent).toMatch(/pnpm-workspace\.yaml/i);
    expect(document.body.textContent).toMatch(/Air-gapped distinction/i);
    expect(document.body.textContent).toMatch(/Do not run scripts blindly/i);
  });
});