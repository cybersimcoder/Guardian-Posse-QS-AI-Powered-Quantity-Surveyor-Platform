import { describe, it, expect, vi } from "vitest";
import * as mod from "../ZeroClawComplianceScorecard";
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userEmail: "t@t.com", isSignedIn: true, isLoaded: true }), isOfflineMode: false }));
describe("ZeroClawComplianceScorecard — module integrity", () => {
  it("exports at least one symbol", () => { expect(Object.keys(mod).length).toBeGreaterThan(0); });
});
