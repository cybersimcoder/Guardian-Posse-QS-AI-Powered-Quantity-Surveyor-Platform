// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { FullHubInstallFlow } from "../FullHubInstallFlow";
import { hubInstallCommands } from "@/lib/hubInstallationCopy";

const delivery = {
  schema: "gp.full-hub.delivery.v1", kind: "SOURCE_INSTALLER_TOOLS",
  status: "TARGET_ACCEPTANCE_REQUIRED", completeSourceCheckoutRequired: true,
  nativeReleaseIncluded: false, independentReleaseSignatureVerified: false,
  files: ["install-mac-hub.sh", "check-full-hub-links.mjs", "FULL_HUB_INSTALL.md"]
    .map(name => ({ name, bytes: 10, sha256: "a".repeat(64) })),
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// The read-only CLI download is static guide content, not part of the delivery package.
const packageLinks = () => screen.queryAllByRole("link").filter(a => !/^(#|\/guardianposse-grid\/field-toolkit\/)/.test(a.getAttribute("href") ?? ""));
it("offers the read-only CLI as a download", () => {
  render(<FullHubInstallFlow apiBase="/api-server" />);
  const a = screen.getByRole("link", { name: /hub-agent-check\.mjs/ });
  expect(a.getAttribute("href")).toBe("/guardianposse-grid/field-toolkit/hub-agent-check.mjs");
  expect(a.hasAttribute("download")).toBe(true);
});

describe("full Hub install flow", () => {
  it("documents the explicit existing-install entry point and automatic-operation boundaries", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => delivery }));
    render(<FullHubInstallFlow apiBase="" />);
    await screen.findByRole("link", { name: "Native installer source" });
    const selection = screen.getByTestId("full-hub-script-selection");
    expect(selection.textContent).toContain("bash scripts/offline/install.sh");
    expect(selection.textContent).toContain("is not an upgrade command");
    const automation = screen.getByTestId("full-hub-automation-boundary");
    expect(automation.textContent).toContain("all Hub application data");
    expect(automation.textContent).toContain("automatic codebook approval");
    expect(automation.textContent).toContain("same application/workload");
    expect(automation.textContent).toContain("remain NOT_READY");
  });
  it("exposes only the installation guide through the existing public router", () => {
    const app = fs.readFileSync(path.resolve(process.cwd(), "src/App.tsx"), "utf8");
    expect(app).toContain('if (normalized === "/full-hub-install") return <PublicShell><FullHubInstallPage /></PublicShell>;');
    expect(app).toContain("return <ClerkGate>{content}</ClerkGate>;");
  });
  it("links to the read-only check without treating it as a package download", () => {
    render(<FullHubInstallFlow apiBase="" />);
    const link = screen.getByRole("link", { name: "Go to the read-only check" });
    expect(link.getAttribute("href")).toBe("#hub-read-only-check");
    expect(document.getElementById("hub-read-only-check")?.textContent).toContain("Installs nothing and changes nothing");
    expect(packageLinks()).not.toContain(link);
  });
  it("offers real artifact-prefixed tools, full startup and honest local-only boundaries", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => delivery });
    vi.stubGlobal("fetch", request);
    render(<FullHubInstallFlow apiBase="/api-server" />);
    const link = await screen.findByRole("link", { name: "Native installer source" });
    expect(link.getAttribute("href")).toBe("/api-server/api/kojie/full-hub/install-mac-hub.sh?sha256=" + "a".repeat(64));
    expect(request.mock.calls[0][0]).toBe("/api-server/api/kojie/full-hub");
    expect(screen.queryByText(hubInstallCommands.freshOnline)).toBeNull();
    const processCopy = screen.getByTestId("full-hub-live-branch-process");
    expect(processCopy.textContent).toContain("protected master");
    expect(processCopy.textContent).toContain("stop if the branch advances");
    expect(screen.getByText(/not a signed, self-contained Mac release/)).toBeTruthy();
    expect(screen.queryByText(/Add your Clerk key/)).toBeNull();
    expect(packageLinks()).toHaveLength(4);
  });
  it("offers the fresh-install command only for an explicitly selected fresh Mac", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => delivery }));
    render(<FullHubInstallFlow apiBase="" mode="fresh" />);
    await screen.findByRole("link", { name: "Native installer source" });
    expect(screen.getByText(hubInstallCommands.freshOnline)).toBeTruthy();
  });
  it("offers retry after failure without offering stale downloads", async () => {
    const request = vi.fn().mockRejectedValueOnce(Error("fixture")).mockResolvedValue({
      ok: true, json: async () => delivery,
    });
    vi.stubGlobal("fetch", request);
    render(<FullHubInstallFlow apiBase="" />);
    await screen.findByRole("alert");
    expect(packageLinks()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("link", { name: "Read-only link checker" });
  });
  it.each([{ ...delivery, files: [] }, { ...delivery, nativeReleaseIncluded: true }])(
    "rejects a mismatched delivery contract", async value => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => value }));
      render(<FullHubInstallFlow apiBase="" />);
      await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
      expect(packageLinks()).toHaveLength(0);
    },
  );
  it("keeps operating instructions available even when downloads are unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("unavailable")));
    render(<FullHubInstallFlow apiBase="" />);
    await screen.findByRole("alert");
    expect(screen.getByTestId("full-hub-operations-guide")).toBeTruthy();
    expect(screen.getByTestId("full-hub-agent-sequence").textContent).toContain("hub-agent-check.mjs");
    expect(screen.getByTestId("full-hub-agent-sequence").textContent).toContain("NOT_VERIFIED");
    expect(screen.getByTestId("full-hub-desktop-url-note").textContent).toContain("/api");
    expect(screen.getByText("pnpm --filter @workspace/lsoa-agent run dev")).toBeTruthy();
    expect(screen.getByText(/Open Local SpiderClaw full Hub/)).toBeTruthy();
    expect(screen.getByText(/roundtrip.verified=true/)).toBeTruthy();
    expect(screen.getByText(/Full action coverage requires/)).toBeTruthy();
    expect(packageLinks()).toHaveLength(0);
  });
  it("includes a separately approved digest and preserves the relay and existing runtime", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => delivery });
    vi.stubGlobal("fetch", request);
    render(<FullHubInstallFlow apiBase="" />);
    await screen.findByRole("link", { name: "Native installer source" });
    expect(screen.getByText(/Independently approved codebook digest:/)).toBeTruthy();
    expect(screen.getByText(/Computing artifactDigest/)).toBeTruthy();
    expect(screen.getByText(/NC2 remains the lossless production path/)).toBeTruthy();
    expect(screen.getByText(/KOJIE_API_KEY does not/)).toBeTruthy();
    expect(screen.getByText(/does not itself enforce the selected relay ID/)).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1); // no localhost requests or action submissions
    const guide = fs.readFileSync(path.resolve(process.cwd(),
      "../../docs/offline-edition/FULL_HUB_INSTALL.md"), "utf8");
    for (const marker of ["spiderclaw-agent-hub?tab=status", "hub-governance",
      "pnpm --filter @workspace/lsoa-agent run dev", "build-codebook.sh",
      "roundtrip.verified", "NUCLEUS_CODEBOOK_APPROVED_DIGEST",
      "KOJIE_API_KEY", "GP_RTOS", "receiver-bound acknowledgement"]) {
      expect(guide).toContain(marker);
    }
  });
});
