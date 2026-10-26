import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
const route = vi.hoisted(() => ({ search: "" }));
vi.mock("wouter", () => ({
  useSearch: () => route.search, useLocation: () => ["/evidence-collection-center", vi.fn()],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("./ReceiverQualificationPanel", () => ({ default: () => <p>Protected receiver checks</p> }));
import EvidenceCollectionWorkspace from "./EvidenceCollectionWorkspace";
afterEach(() => { cleanup(); route.search = ""; });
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
});
