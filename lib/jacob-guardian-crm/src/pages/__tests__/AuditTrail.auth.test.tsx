import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setCrmSessionTokenProvider } from "@workspace/api-client-react";
import { getGpSessionToken, setClerkAuthMode, setClerkIdentityLoaded } from "@/lib/gp-auth";
import AuditTrail from "../AuditTrail";

function jwt(subject: string) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "none" })}.${encode({ source: "clerk", clerkUserId: subject, exp: expiry })}.signature`;
}

afterEach(() => {
  setCrmSessionTokenProvider(null);
  setClerkIdentityLoaded(true, null);
  setClerkAuthMode(false);
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("AuditTrail authenticated loading", () => {
  it("loads and renders existing records with the active subject's API session", async () => {
    const token = jwt("audit-subject");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input.toString(), window.location.origin);
      if (url.pathname.endsWith("/api/auth/clerk-exchange")) {
        return { ok: true, status: 200, json: async () => ({ token }) };
      }
      const data = url.pathname.endsWith("/verify") ? {
        status: "valid_with_legacy_unverified",
        valid: false,
        structurallyValid: true,
        cryptographicallyAuthenticated: false,
        entriesChecked: 71,
        legacyUnverifiableEntries: 24,
        verifiedV2Entries: 47,
        firstBrokenEntryId: null,
        prefixAnchored: true,
        truncated: false,
        cryptographicState: "unkeyed-sha256",
        note: "Legacy SHA-256 records cannot be authenticated.",
      } : [{
        id: 71,
        action: "meeting.created",
        entityType: "meeting",
        entityId: 12,
        actorLabel: "CRM user",
        sha256Hash: "abcdef0123456789",
        prevHash: null,
        chainPosition: 71,
        createdAt: "2025-04-12T10:00:00.000Z",
      }];
      return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      body: {},
      json: async () => data,
      text: async () => JSON.stringify(data),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "audit-subject");
    setCrmSessionTokenProvider(getGpSessionToken);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><AuditTrail /></QueryClientProvider>);

    expect(await screen.findByText("meeting.created")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const auditRequest = (fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>)
      .find(([url]) => String(url).includes("/api/crm/audit-trail?"));
    const request = auditRequest?.[1] ?? {};
    expect(new Headers(request.headers).get("authorization")).toBe(`Bearer ${token}`);
    expect(screen.getByTestId("row-audit-record-71")).toBeInTheDocument();
    expect(await screen.findByText(/legacy digests unverifiable/i)).toBeInTheDocument();
    expect(screen.getByTestId("text-audit-verification-caveat")).toHaveTextContent("Cryptographic authentication: no.");
  });

  it("surfaces authorization failures instead of presenting them as an empty ledger", async () => {
    const token = jwt("audit-subject");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input.toString(), window.location.origin);
      if (url.pathname.endsWith("/api/auth/clerk-exchange")) {
        return { ok: true, status: 200, json: async () => ({ token }) };
      }
      return {
        ok: false,
        status: 401,
        headers: new Headers({ "content-type": "application/json" }),
        body: {},
        json: async () => ({ error: "Unauthorized" }),
        text: async () => JSON.stringify({ error: "Unauthorized" }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "audit-subject");
    setCrmSessionTokenProvider(getGpSessionToken);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><AuditTrail /></QueryClientProvider>);

    expect(await screen.findByTestId("status-audit-load-error")).toHaveTextContent("Unauthorized");
    expect(screen.queryByText("NO AUDIT RECORDS FOUND")).not.toBeInTheDocument();
  });
});