import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Router } from "wouter";
import { AppLayout } from "./AppLayout";

const role = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@clerk/react", () => ({ useClerk: () => ({ signOut: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({
  useSession: () => ({ token: "test", email: "signed-in@example.com", isAdmin: role.isAdmin }),
  clearSession: vi.fn(),
}));
vi.mock("@/lib/theme", () => ({ useAppTheme: vi.fn() }));
vi.mock("@/components/RecruitingNav", () => ({ RecruitingNav: () => null }));

afterEach(() => { cleanup(); role.isAdmin = false; });

describe("Talent Scout workspace navigation", () => {
  it("follows the daily recruiting flow and keeps admin links out of non-admin menus", () => {
    render(<Router><AppLayout>Workspace</AppLayout></Router>);
    const nav = screen.getByRole("navigation");
    const labels = within(nav).getAllByRole("link").map(link => link.textContent?.trim());
    expect(labels).toEqual([
      "Morning Brief",
      "Job Board", "Scouts", "Resume Vault", "Staffed",
      "Mood Boards", "Pres. Packs", "Draft Reviews", "Calls", "Pipeline", "Learning",
    ]);
    for (const t of ["Job Moderation", "Compliance", "SpiderClaw AI", "How it works", "Products catalogue", "SpiderClaw Standalone"])
      expect(screen.queryByText(t)).toBeNull();
    expect(screen.getByText("signed-in@example.com")).toBeTruthy();
  });

  it("restores registered administrative workflows for administrators", () => {
    role.isAdmin = true;
    render(<Router><AppLayout>Workspace</AppLayout></Router>);
    for (const t of ["Job Moderation", "Governance", "How it works", "Products catalogue", "SpiderClaw Standalone"])
      expect(screen.queryByText(t)).toBeNull();
    for (const t of ["Readiness", "Compliance", "SpiderClaw AI", "SpiderClaw Operations",
      "SpiderClaw Posture", "SpiderClaw Pipeline", "SpiderClaw Deployment", "AI Risk Register"])
      expect(screen.getByRole("link", { name: t })).toBeTruthy();
    expect(screen.getByText("Draft Reviews")).toBeTruthy();
    expect(screen.getByText("Signed in · admin")).toBeTruthy();
  });
});
