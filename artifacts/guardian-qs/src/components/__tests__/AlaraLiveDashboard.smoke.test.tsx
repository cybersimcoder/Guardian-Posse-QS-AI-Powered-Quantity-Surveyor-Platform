import { describe, it, expect, vi } from "vitest";
import * as mod from "../AlaraLiveDashboard";
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userEmail: "t@t.com", isSignedIn: true, isLoaded: true }), isOfflineMode: false }));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false }));
describe("AlaraLiveDashboard — module integrity", () => {
  it("exports at least one symbol", () => { expect(Object.keys(mod).length).toBeGreaterThan(0); });
});
