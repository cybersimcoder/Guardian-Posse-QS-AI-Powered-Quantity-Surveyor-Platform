import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import CybersecurityResponses from "../CybersecurityResponses";
import { readFileSync } from "node:fs";

vi.mock("@/components/branding/CybersecurityResponseWorkflow", () => ({
  CybersecurityResponseWorkflow: ({ observationId }: { observationId?: string }) =>
    <div data-testid="response-workflow">{observationId ?? "all records"}</div>,
}));
afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
describe("protected cybersecurity response page", () => {
  it("passes a selected public observation to the private workflow and supports the full queue", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    window.history.replaceState(null, "", `/cybersecurity-responses?observationId=${id}`);
    render(<CybersecurityResponses />);
    expect(screen.getByTestId("response-workflow").textContent).toBe(id);
    expect(screen.getByRole("link", { name: "Review all my response records" }).getAttribute("href")).toBe("/cybersecurity-responses");
  });
  it("rejects malformed links instead of submitting an invalid observation", () => {
    window.history.replaceState(null, "", "/cybersecurity-responses?observationId=private-address");
    render(<CybersecurityResponses />);
    expect(screen.getByRole("alert").textContent).toContain("Invalid observation");
    expect(screen.queryByTestId("response-workflow")).toBeNull();
  });
  it("lives inside the existing gated workspace rather than adding authentication to the public landing", () => {
    const source = readFileSync(`${process.cwd()}/src/App.tsx`, "utf8");
    const gated = source.slice(source.indexOf("function GatedRouter()"), source.indexOf("function Router()"));
    expect(gated).toContain('<Route path="/cybersecurity-responses" component={CybersecurityResponses} />');
    expect(source.slice(source.indexOf("function Router()"))).not.toContain('normalized === "/cybersecurity-responses"');
  });
});
