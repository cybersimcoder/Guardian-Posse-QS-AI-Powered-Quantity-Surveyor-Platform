import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const route = vi.hoisted(() => ({ search: "", navigate: vi.fn() }));
vi.mock("wouter", () => ({
  useSearch: () => route.search, useLocation: () => ["/evidence-collection-center", route.navigate],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("./ReceiverQualificationPanel", () => ({ default: () => <p>Protected receiver checks</p> }));
import EvidenceCollectionWorkspace from "./EvidenceCollectionWorkspace";
afterEach(() => { cleanup(); route.search = ""; route.navigate.mockClear(); });
const show = () => render(<EvidenceCollectionWorkspace intake={<p>Intake</p>} documents={<p>Saved documents</p>}
  custody={<p>Restricted records</p>} registry={<p>Reference catalogue</p>} />);
describe("critical evidence workspace", () => {
  it("limits the working menu to four genuine evidence workflows", () => {
    show();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.getByRole("tab", { name: "Collect evidence" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /Automation|Process Map|Certs|Simulation/ })).toBeNull();
    expect(screen.queryByText("14 automated pipelines")).toBeNull();
    expect(screen.getByText("Saved documents")).toBeTruthy();
  });
  it("opens the protected connection link directly rather than showing the default tab", () => {
    route.search = "tab=connections"; show();
    expect(screen.getByRole("tab", { name: "Protected connections" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Protected receiver checks")).toBeTruthy();
  });
  it("does not restore a retired synthetic operational tab from the URL", () => {
    route.search = "tab=automation"; show();
    expect(screen.getByRole("tab", { name: "Collect evidence" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Protected receiver checks")).toBeNull();
  });
  it("links review to the existing scoped project and file workflows", () => {
    route.search = "tab=governance"; show();
    expect(screen.getByRole("link", { name: /Select project & pilot/ }).getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("link", { name: /Evidence qualification & review/ }).getAttribute("href")).toBe("/nuclear-compliance");
    expect(screen.getByRole("link", { name: /Verify file checksums/ }).getAttribute("href")).toBe("/project-governance");
    expect(screen.queryByText("Restricted records")).toBeNull();
  });
  it("preserves other query parameters when changing tabs", () => {
    route.search = "tab=governance&projectId=42"; show();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Restricted custody" }), { button: 0, ctrlKey: false });
    expect(route.navigate).toHaveBeenCalledWith("/evidence-collection-center?tab=custody&projectId=42");
  });
});
