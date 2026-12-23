// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalHubMfaPanel } from "../LocalHubMfaPanel";

const refreshMock = vi.fn(async () => {});

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    localHub: {
      user: { id: "u-1", email: "kojie@guardianposse.com", name: "Kojie", role: "superAdmin" },
      loaded: true,
      setupComplete: true,
      error: null,
      refresh: refreshMock,
      authenticate: vi.fn(),
      signOut: vi.fn(),
    },
    getApiToken: async () => "initial-local-jwt",
  }),
}));

vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
}));

beforeEach(() => {
  localStorage.clear();
  refreshMock.mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("LocalHubMfaPanel", () => {
  it("renders status badges, enrolls offline TOTP, updates platform_token, and displays VeriGate CRTA receipt", async () => {
    let totpEnrolled = false;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/platform/mfa/status") {
        return new Response(
          JSON.stringify({
            enabled: totpEnrolled,
            pendingEnrollment: false,
            method: totpEnrolled ? "TOTP" : null,
            enrolledAt: totpEnrolled ? "2026-12-22T12:00:00.000Z" : null,
            lastVerifiedAt: totpEnrolled ? "2026-12-22T12:00:00.000Z" : null,
            lastCrtaTag: totpEnrolled ? "pmfa-tag-abc123" : null,
            cmmcEnforcementEnabled: true,
            sessionVerified: totpEnrolled,
            sessionMethod: totpEnrolled ? "TOTP" : null,
            accessScope: "local",
            requiredForCurrentScope: true,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "/api/platform/webauthn/credentials") {
        return new Response(JSON.stringify({ credentials: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url === "/api/platform/mfa/enroll" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            secret: "JBSWY3DPEHPK3PXP",
            otpauthUri: "otpauth://totp/Guardian%20Posse%20Hub:kojie%40guardianposse.com?secret=JBSWY3DPEHPK3PXP",
            issuer: "Guardian Posse Hub",
            accountName: "kojie@guardianposse.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "/api/platform/mfa/verify-enroll" && init?.method === "POST") {
        totpEnrolled = true;
        return new Response(
          JSON.stringify({
            ok: true,
            enabled: true,
            method: "TOTP",
            token: "mfa-verified-jwt-token",
            crta: { receipt: "PMFA-CR", crtaTag: "pmfa-tag-abc123", signed: true },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    });

    render(<LocalHubMfaPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("badge-totp-status").textContent).toBe("Not Enrolled");
      expect(screen.getByTestId("badge-mfa-session").textContent).toBe("Session Not MFA-Verified");
      expect(screen.getByTestId("badge-webauthn-count").textContent).toBe("0 keys registered");
    });

    // Click "Set up offline TOTP"
    fireEvent.click(screen.getByRole("button", { name: "Set up offline TOTP" }));
    await waitFor(() => {
      expect(screen.getByTestId("text-totp-secret").textContent).toBe("JBSWY3DPEHPK3PXP");
    });

    // Enter 6-digit code and submit
    fireEvent.change(screen.getByPlaceholderText("123456"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify & Enable TOTP/i }));

    await waitFor(() => {
      expect(screen.getByTestId("text-mfa-crta-tag").textContent).toContain("pmfa-tag-abc123");
      expect(screen.getByTestId("badge-totp-status").textContent).toBe("TOTP Enrolled");
      expect(screen.getByTestId("badge-mfa-session").textContent).toContain("MFA Verified (TOTP)");
    });

    expect(localStorage.getItem("platform_token")).toBe("mfa-verified-jwt-token");
    expect(refreshMock).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalled();
  });
});
