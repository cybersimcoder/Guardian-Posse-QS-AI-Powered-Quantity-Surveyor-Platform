import { describe, it, expect, vi } from "vitest";
import * as mod from "../RecruitingNav";
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userEmail: "t@t.com", isSignedIn: true, isLoaded: true }), isOfflineMode: false }));
vi.mock("wouter", () => ({ useLocation: () => ["/", vi.fn()], Link: ({ children, href }: any) => React.createElement("a", { href }, children) }));
import React from "react";
describe("RecruitingNav — module integrity", () => {
  it("exports at least one symbol", () => { expect(Object.keys(mod).length).toBeGreaterThan(0); });
});
