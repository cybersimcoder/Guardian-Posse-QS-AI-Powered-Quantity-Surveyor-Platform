// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { FullHubInstallFlow } from "../FullHubInstallFlow";

const delivery = {
  schema: "gp.full-hub.delivery.v1", kind: "SOURCE_INSTALLER_TOOLS",
  status: "TARGET_ACCEPTANCE_REQUIRED", completeSourceCheckoutRequired: true,
  nativeReleaseIncluded: false, independentReleaseSignatureVerified: false,
  files: ["install-mac-hub.sh", "check-full-hub-links.mjs", "FULL_HUB_INSTALL.md"]
    .map(name => ({ name, bytes: 10, sha256: "a".repeat(64) })),
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("full Hub install flow", () => {
  it("exposes only the installation guide through the existing public router", () => {
    const app = fs.readFileSync(path.resolve(process.cwd(), "src/App.tsx"), "utf8");
    expect(app).toContain('if (normalized === "/full-hub-install") return <PublicShell><FullHubInstallPage /></PublicShell>;');
    expect(app).toContain("return <ClerkGate>{content}</ClerkGate>;");
  });
  it("offers real artifact-prefixed tools, full startup and honest local-only boundaries", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => delivery });
    vi.stubGlobal("fetch", request);
    render(<FullHubInstallFlow apiBase="/api-server" />);
    const link = await screen.findByRole("link", { name: "Native installer source" });
    expect(link.getAttribute("href")).toBe("/api-server/api/kojie/full-hub/install-mac-hub.sh?sha256=" + "a".repeat(64));
    expect(request.mock.calls[0][0]).toBe("/api-server/api/kojie/full-hub");
    expect(screen.getByText("bash scripts/offline/install-mac-hub.sh --full-platforms")).toBeTruthy();
    expect(screen.getByText(/not a signed, self-contained Mac release/)).toBeTruthy();
    expect(screen.queryByText(/Add your Clerk key/)).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(4);
  });
  it("offers retry after failure without offering stale downloads", async () => {
    const request = vi.fn().mockRejectedValueOnce(Error("fixture")).mockResolvedValue({
      ok: true, json: async () => delivery,
    });
    vi.stubGlobal("fetch", request);
    render(<FullHubInstallFlow apiBase="" />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("link", { name: "Read-only link checker" });
  });
  it.each([{ ...delivery, files: [] }, { ...delivery, nativeReleaseIncluded: true }])(
    "rejects a mismatched delivery contract", async value => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => value }));
      render(<FullHubInstallFlow apiBase="" />);
      await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
      expect(screen.queryByRole("link")).toBeNull();
    },
  );
});
