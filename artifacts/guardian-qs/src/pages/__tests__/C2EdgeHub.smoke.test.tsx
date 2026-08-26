/**
 * Smoke test — C2EdgeHub.tsx (FAM-C2E dashboard, GP-#2020–#2029)
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import C2EdgeHub from "../C2EdgeHub";

global.fetch = vi.fn().mockResolvedValue({
  ok: false,
  json: () => Promise.resolve({}),
});

afterEach(cleanup);

async function renderLoaded() {
  const rendered = render(<C2EdgeHub />);
  await waitFor(() => {
    expect(rendered.queryByText(/Loading C2 Edge telemetry/i)).toBeNull();
  });
  return rendered;
}

describe("C2EdgeHub smoke", () => {
  it("renders without crashing", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.firstChild).toBeTruthy();
  });

  it("shows FAM-C2E heading content", () => {
    const { getByText } = render(<C2EdgeHub />);
    expect(getByText(/C2 Edge Sovereignty Hub/i)).toBeTruthy();
  });

  it("shows topology labels", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.textContent).toContain("MacBook Pro");
    expect(container.textContent).toContain("Mac Mini");
  });

  it("shows GP number range", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.textContent).toContain("GP-#2020");
    expect(container.textContent).toContain("#2029");
  });

  it("shows all 10 invention codes", async () => {
    const { container } = await renderLoaded();
    const text = container.textContent ?? "";
    const codes = ["C2EA-CR", "C2EH-CR", "C2ED-CR", "C2ER-CR", "C2EI-CR",
                   "C2EL-CR", "C2EK-CR", "C2EN-CR", "C2EF-CR", "C2EV-CR"];
    for (const code of codes) {
      expect(text).toContain(code);
    }
  });

  it("shows quick-start install command", async () => {
    const { container } = await renderLoaded();
    expect(container.textContent).toContain("install-c2edge.sh");
  });

  it("shows Hub absence protocol section", async () => {
    const { container } = await renderLoaded();
    expect(container.textContent).toContain("Hub Absence Protocol");
  });
});
