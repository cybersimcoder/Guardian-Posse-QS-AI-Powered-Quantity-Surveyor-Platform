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
      "Morning Brief", "Scorecard",
      "Job Board", "Sources", "Scouts", "Resume Vault",
      "Mood Boards", "Pres. Packs", "Inbox", "Draft Reviews", "Calls", "Pipeline", "Learning",
    ]);
    for (const t of ["Job Moderation", "Compliance", "SpiderClaw AI", "How it works", "Products catalogue", "SpiderClaw Standalone"])
      expect(screen.queryByText(t)).toBeNull();
    expect(screen.getByText("signed-in@example.com")).toBeTruthy();
  });

  it("keeps removed links absent for admins", () => {
    role.isAdmin = true;
    render(<Router><AppLayout>Workspace</AppLayout></Router>);
    for (const t of ["Job Moderation", "Governance", "SpiderClaw Operations", "How it works", "Products catalogue", "SpiderClaw Standalone"])
      expect(screen.queryByText(t)).toBeNull();
    expect(screen.getByText("Draft Reviews")).toBeTruthy();
    expect(screen.getByText("Signed in · admin")).toBeTruthy();
  });
});
