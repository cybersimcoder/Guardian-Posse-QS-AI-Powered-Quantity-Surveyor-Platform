import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { Sidebar } from "./Sidebar";
const state = vi.hoisted(() => ({ role: "admin", status: "ready" }));
vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({
    authSource: "platform", userId: "local-owner", userEmail: "owner@customer.example",
    isLoaded: true, isSignedIn: true, apiSessionStatus: state.status, signOut: vi.fn(),
    localHub: { loaded: true, error: null, user: { id: "local-owner", role: state.role } },
  }),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }) }));
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (path: string) => path }));
afterEach(() => { cleanup(); state.role = "admin"; state.status = "ready"; });
describe("Offline sidebar administration", () => {
  it.each(["admin", "superAdmin"])("restores Admin Panel for a verified customer %s", role => {
    state.role = role; render(<Router><Sidebar /></Router>);
    expect(screen.getByRole("link", { name: /Admin Panel/ }).getAttribute("href")).toBe("/admin");
  });
  it.each(["operator", "viewer"])("offers recovery, not administrator controls, to %s", role => {
    state.role = role; render(<Router><Sidebar /></Router>);
    expect(screen.queryByRole("link", { name: "Admin Panel" })).toBeNull();
    expect(screen.getByRole("link", { name: "Admin Panel — owner unlock" })).toBeTruthy();
  });
  it("removes administration when verification fails", () => {
    state.status = "error"; render(<Router><Sidebar /></Router>);
    expect(screen.queryByRole("link", { name: "Admin Panel" })).toBeNull();
    expect(screen.getByRole("link", { name: "Admin Panel — owner unlock" })).toBeTruthy();
  });
});
