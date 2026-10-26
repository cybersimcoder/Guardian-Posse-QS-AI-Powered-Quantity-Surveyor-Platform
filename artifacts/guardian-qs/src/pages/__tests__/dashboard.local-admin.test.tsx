import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../dashboard";

const state = vi.hoisted(() => ({ role: "admin", status: "ready", userId: "retained-owner", navigate: vi.fn() }));
vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({
    authSource: "platform", userId: state.userId, userEmail: "owner@customer.example",
    isLoaded: true, isSignedIn: true, apiSessionStatus: state.status,
    localHub: { loaded: true, error: null, user: { id: "retained-owner", role: state.role } },
  }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: [], isLoading: false, isError: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard", state.navigate],
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@/components/ProjectChainModel", () => ({ ProjectChainModel: () => null }));
vi.mock("@/components/NewProjectModal", () => ({ NewProjectModal: () => null }));
vi.mock("@/components/NucleusStatus", () => ({ NucleusStatus: () => null }));
vi.mock("@/components/NucleusCodecPanel", () => ({ NucleusCodecPanel: () => null }));
vi.mock("@/components/KevAlertBanner", () => ({ default: () => null }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));

afterEach(() => {
  cleanup(); state.role = "admin"; state.status = "ready"; state.userId = "retained-owner"; state.navigate.mockClear();
});
describe("MARSSIM landing dashboard administrator navigation", () => {
  it.each(["admin", "superAdmin"])("retains Command shortcuts for a verified local %s outside the hosted email list", role => {
    state.role = role;
    render(<Dashboard />);
    expect(screen.getByText(`Verified local role: ${role}`)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Local Admin Panel" }).getAttribute("href")).toBe("/admin");
    expect(screen.getByText(role === "superAdmin" ? "Superadmin Command" : "Administrator Command")).toBeTruthy();
    for (const [name, path] of [["Admin Panel", "/admin"], ["Kojie Hub", "/kojie"], ["Agent Hub", "/spiderclaw-agent-hub"]]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
      expect(state.navigate).toHaveBeenLastCalledWith(path);
    }
    expect(screen.getByText(/Open a project below to show its MARSSIM/)).toBeTruthy();
  });
  it.each(["operator", "viewer"])("shows recovery without administrator shortcuts for %s", role => {
    state.role = role;
    render(<Dashboard />);
    expect(screen.queryByRole("button", { name: "Admin Panel" })).toBeNull();
    expect(screen.getByRole("link", { name: "Administrator access recovery" }).getAttribute("href")).toBe("/admin");
  });
  it.each(["unverified", "mismatched identity"])("does not expose admin shortcuts for %s", reason => {
    if (reason === "unverified") state.status = "error";
    else state.userId = "another-account";
    render(<Dashboard />);
    expect(screen.queryByRole("button", { name: "Admin Panel" })).toBeNull();
    expect(screen.getByText("Local account verification required")).toBeTruthy();
  });
});
