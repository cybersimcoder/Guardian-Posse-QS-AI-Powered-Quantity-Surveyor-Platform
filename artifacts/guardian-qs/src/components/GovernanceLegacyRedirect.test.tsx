import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GovernanceLegacyRedirect, { legacyGovernanceDestination } from "./GovernanceLegacyRedirect";

vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (path: string) => path }));
afterEach(cleanup);
describe("legacy governance navigation", () => {
  it("preserves the requested compliance page in its owning artifact", () => {
    expect(legacyGovernanceDestination("/zeroclaw-compliance")).toBe("/ai-governance-evidence/zeroclaw-compliance");
    expect(legacyGovernanceDestination("/projects")).toBeNull();
  });
  it("uses a full navigation with a real fallback link, not an iframe or an auth bypass", () => {
    const replace = vi.fn();
    render(<GovernanceLegacyRedirect destination="/ai-governance-evidence/zeroclaw-compliance" replace={replace} />);
    expect(replace).toHaveBeenCalledWith("/ai-governance-evidence/zeroclaw-compliance");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/ai-governance-evidence/zeroclaw-compliance");
    expect(document.querySelector("iframe")).toBeNull();
  });
});
