import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PlatformAlignment from "../PlatformAlignment";
import { isClerkAuthEnabled, setClerkAuthMode, setClerkIdentityLoaded } from "@/lib/gp-auth";

const contactHookCapture = vi.hoisted(() => ({ calls: [] as unknown[] }));
const clerkButtonMock = vi.hoisted(() => ({ providerAvailable: false, calls: 0 }));

vi.mock("@workspace/api-client-react", () => ({
  useListCrmContacts: (_params: unknown, options?: unknown) => {
    contactHookCapture.calls.push(options);
    return { data: [], isLoading: false, isError: false, error: null, refetch: vi.fn() };
  },
}));

vi.mock("@clerk/react", () => ({
  SignInButton: ({ children }: { children: React.ReactNode }) => {
    clerkButtonMock.calls += 1;
    if (!clerkButtonMock.providerAvailable) {
      throw new Error("@clerk/react SignInButton requires ClerkProvider");
    }
    return <div data-testid="mock-clerk-signin">{children}</div>;
  },
}));

function makeJwt(subject: string) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "none" })}.${encode({
    source: "clerk",
    clerkUserId: subject,
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.signature`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  } as unknown as Response;
}

function readonlyEnvelope(service: string) {
  return {
    contractVersion: "gp-readonly-v2",
    service,
    tenantId: "global",
    generatedAt: new Date().toISOString(),
    readOnly: true,
    data: { service },
  };
}

const LEGACY_SERVICE_IDS = ["manifest", "governance", "ot-intelligence", "pcm-telemetry", "portfolio"];
const EXPANSION_SERVICE_IDS = [
  "security-overview",
  "security-alerts",
  "security-capabilities",
  "compliance-posture",
  "threat-intelligence",
];

function servicesCatalog(protocolMode = "legacy-hmac") {
  return {
    contractVersion: "gp-readonly-v2",
    readOnly: true,
    protocol: { default: "legacy-hmac", active: protocolMode, optIn: "gp-readonly-v2" },
    services: [
      ...LEGACY_SERVICE_IDS.map(id => ({
        id,
        label: id,
        category: "metadata",
        path: `/api/relay/${id}`,
        capabilityState: "legacy_read_configured",
        protocol: "legacy-hmac",
      })),
      ...EXPANSION_SERVICE_IDS.map(id => ({
        id,
        label: id,
        category: "security-metadata",
        path: `/api/relay/${id}`,
        capabilityState: protocolMode === "gp-readonly-v2" ? "gp_readonly_v2_enabled" : "receiver_deployment_required",
        protocol: "gp-readonly-v2",
      })),
    ],
  };
}

async function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let view: ReturnType<typeof render>;
  clerkButtonMock.providerAvailable = isClerkAuthEnabled();
  clerkButtonMock.calls = 0;
  await act(async () => {
    view = render(<QueryClientProvider client={queryClient}><PlatformAlignment /></QueryClientProvider>);
    await Promise.resolve();
    await Promise.resolve();
  });
  return view!;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  contactHookCapture.calls.length = 0;
  setClerkAuthMode(false);
});

describe("PlatformAlignment relay authentication", () => {
  it("shows a pending sign-in/retry affordance and does not poll until the API session is ready", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => jsonResponse({ docs: [], receipts: [] }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, null);

    await renderPage();

    expect(screen.getByText("WAITING FOR CRM SESSION — RELAY POLLING PAUSED")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry session" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Poll" }).every(button => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/api/relay/gp/"))).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => /\/api\/(?:cyberdoc\/(?:list|push-log|push-gpcyber)|crm\/contacts(?:\?|\/.*compliance-scan))/.test(String(input)))).toBe(false);
    expect(contactHookCapture.calls).toHaveLength(0);
  });

  it("renders the offline platform-session fallback without mounting Clerk sign-in", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => jsonResponse({ docs: [], receipts: [] }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(false);

    await renderPage();

    expect(screen.getByTestId("text-relay-platform-signin")).toHaveTextContent("Use the platform sign-in");
    expect(screen.getByRole("button", { name: "Retry session" })).toBeInTheDocument();
    expect(screen.queryByTestId("mock-clerk-signin")).not.toBeInTheDocument();
    expect(clerkButtonMock.calls).toBe(0);
  });

  it("requires admin access to the local shared-credential catalog before any GP read", async () => {
    const token = makeJwt("user_non_admin");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).includes("/api/auth/clerk-exchange")) return jsonResponse({ token });
      if (String(input).includes("/api/relay/gp/services")) return jsonResponse({ error: "Forbidden" }, 403);
      return jsonResponse({ docs: [], receipts: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_non_admin");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_non_admin"));

    await waitFor(() => expect(screen.getByTestId("status-relay-auth")).toHaveTextContent("CRM ADMIN PERMISSION REQUIRED"));
    const gpReadCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    );
    expect(gpReadCalls).toHaveLength(0);
    expect((screen.getByRole("button", { name: "Poll Enabled Services" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends the subject-bound API JWT and labels local 401 as CRM auth, not GP credentials", async () => {
    const token = makeJwt("user_local");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).includes("/api/auth/clerk-exchange")) {
        return jsonResponse({ token });
      }
      if (String(input).includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog());
      if (!String(input).includes("/api/relay/gp/")) return jsonResponse({ docs: [], receipts: [] });
      return jsonResponse({ error: "Unauthorized" }, 401);
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_local");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_local"));

    await waitFor(() => expect(screen.getByText("CRM API SESSION REJECTED — SIGN-IN RECOVERY REQUIRED")).toBeInTheDocument());
    const relayCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    );
    expect(relayCalls.length).toBeGreaterThanOrEqual(5);
    for (const [, init] of relayCalls) {
      expect((init as RequestInit).headers).toEqual({
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      });
    }
    const protectedQueueCalls = fetchMock.mock.calls.filter(([input]) =>
      /\/api\/cyberdoc\/(?:list|push-log)/.test(String(input)),
    );
    expect(protectedQueueCalls.length).toBeGreaterThanOrEqual(2);
    for (const [, init] of protectedQueueCalls) {
      expect(new Headers((init as RequestInit).headers).get("Authorization")).toBe(`Bearer ${token}`);
    }
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/api/cyberdoc/push-gpcyber"))).toBe(false);
    const contactOptions = contactHookCapture.calls.at(-1) as {
      request: { headers: Record<string, string> };
      query: { queryKey: unknown[] };
    };
    expect(contactOptions.request.headers).toEqual({ Authorization: `Bearer ${token}` });
    expect(contactOptions.query.queryKey).toEqual(["/api/crm/contacts", { principal: "user_local" }]);
    expect(screen.queryByText(/GP CREDENTIAL CHECK REQUIRED/)).not.toBeInTheDocument();
  });

  it("surfaces authenticated CybDoc queue failures instead of presenting them as an empty or pushed queue", async () => {
    const token = makeJwt("user_queue_error");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/clerk-exchange")) return jsonResponse({ token });
      if (url.includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog());
      if (url.includes("/api/cyberdoc/list")) return jsonResponse({ error: "Unauthorized" }, 401);
      if (url.includes("/api/cyberdoc/push-log")) return jsonResponse({ ok: true, receipts: [] });
      if (!url.includes("/api/relay/gp/")) return jsonResponse({});
      return jsonResponse({ service: url.split("/").at(-1), legacy: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_queue_error");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_queue_error"));

    await waitFor(() => expect(screen.getByTestId("cyberdoc-load-error")).toHaveTextContent("CRM sign-in is required (401)"));
    expect(screen.queryByText("The queue is empty; no pending documents are available.")).not.toBeInTheDocument();
    expect(screen.queryByText(/All documents have been pushed/)).not.toBeInTheDocument();
    const queueCalls = fetchMock.mock.calls.filter(([input]) =>
      /\/api\/cyberdoc\/(?:list|push-log)/.test(String(input)),
    );
    expect(queueCalls).toHaveLength(2);
    for (const [, init] of queueCalls) {
      expect(new Headers((init as RequestInit).headers).get("Authorization")).toBe(`Bearer ${token}`);
    }
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/api/cyberdoc/push-gpcyber"))).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/compliance-scan"))).toBe(false);
  });

  it("unmounts private nested panels and clears the prior actor's queue when identity changes", async () => {
    const firstToken = makeJwt("user_queue_before");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/clerk-exchange")) return jsonResponse({ token: firstToken });
      if (url.includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog());
      if (url.includes("/api/cyberdoc/list")) return jsonResponse({
        docs: [{
          docId: "private-doc-before",
          docName: "Private actor one document",
          docType: "PDF",
          fingerprint: "fingerprint",
          submittedAt: new Date().toISOString(),
          riskScore: null,
          aiFlag: false,
          pushStatus: "pending",
          chainTag: "chain",
        }],
      });
      if (url.includes("/api/cyberdoc/push-log")) return jsonResponse({ receipts: [] });
      if (!url.includes("/api/relay/gp/")) return jsonResponse({});
      return jsonResponse({ service: url.split("/").at(-1), legacy: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_queue_before");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_queue_before"));

    await waitFor(() => expect(screen.getByText("Private actor one document")).toBeInTheDocument());
    const queueCallCount = fetchMock.mock.calls.filter(([input]) =>
      /\/api\/cyberdoc\/(?:list|push-log)/.test(String(input)),
    ).length;
    expect(queueCallCount).toBe(2);
    act(() => setClerkIdentityLoaded(false, "user_queue_after"));

    await waitFor(() => expect(screen.getByTestId("private-panels-auth-pending")).toBeInTheDocument());
    expect(screen.queryByText("Private actor one document")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([input]) =>
      /\/api\/cyberdoc\/(?:list|push-log)/.test(String(input)),
    )).toHaveLength(queueCallCount);
  });

  it("keeps upstream 401s classified as GP relay errors rather than local sign-in failures", async () => {
    const token = makeJwt("user_upstream");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/auth/clerk-exchange")) {
        return jsonResponse({ token });
      }
      if (String(input).includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog());
      if (!String(input).includes("/api/relay/gp/")) return jsonResponse({ docs: [], receipts: [] });
      return jsonResponse({
        error: "GP service denied request",
        origin: "upstream",
        endpoint: "/api/relay/gp/manifest",
        upstreamStatus: 401,
        readOnly: true,
      }, 401);
    }));
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_upstream");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_upstream"));

    await waitFor(() => expect(screen.getByTestId("status-relay-auth")).toHaveTextContent("0/5 LEGACY HMAC READS SUCCEEDED · 5 OTHER READ ERRORS · 5 EXPANSION CHANNELS PENDING"));
    expect(screen.queryByText("CRM API SESSION REJECTED — SIGN-IN RECOVERY REQUIRED")).not.toBeInTheDocument();
  });

  it("accepts original legacy JSON payloads and keeps expansion services blocked in default HMAC mode", async () => {
    const token = makeJwt("user_legacy");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/clerk-exchange")) return jsonResponse({ token });
      if (url.includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog());
      if (!url.includes("/api/relay/gp/")) return jsonResponse({ docs: [], receipts: [] });
      const service = url.split("/").at(-1)!;
      return jsonResponse({ service, legacy: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_legacy");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_legacy"));

    await waitFor(() => expect(screen.getByTestId("status-relay-auth")).toHaveTextContent(
      "5/5 LEGACY HMAC READS SUCCEEDED · 5 EXPANSION CHANNELS PENDING",
    ));
    const initialReads = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    );
    expect(initialReads).toHaveLength(5);
    expect(initialReads.map(([input]) => String(input).split("/").at(-1))).toEqual(LEGACY_SERVICE_IDS);
    const catalogCall = fetchMock.mock.calls.find(([input]) => String(input).includes("/api/relay/gp/services"));
    expect((catalogCall?.[1] as RequestInit).headers).toEqual({
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    });
    expect(screen.getByTestId("status-relay-endpoint-manifest")).toHaveTextContent("READ SUCCEEDED");
    expect(screen.getByTestId("status-relay-capability-security-overview")).toHaveTextContent("Receiver deployment required");
    expect((screen.getByTestId("button-relay-poll-security-overview") as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Poll Enabled Services" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    )).toHaveLength(10));
  });

  it("polls all ten routes with the API JWT and distinguishes unsupported/incompatible receiver responses", async () => {
    const token = makeJwt("user_readonly_v2");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/clerk-exchange")) return jsonResponse({ token });
      if (url.includes("/api/relay/gp/services")) return jsonResponse(servicesCatalog("gp-readonly-v2"));
      if (!url.includes("/api/relay/gp/")) return jsonResponse({ docs: [], receipts: [] });
      const service = url.split("/").at(-1)!;
      if (service === "compliance-posture") {
        return jsonResponse({
          error: "compliance provider is not qualified",
          origin: "upstream",
          endpoint: "/api/relay/compliance-posture",
          upstreamStatus: 501,
          readOnly: true,
        }, 501);
      }
      if (service === "threat-intelligence") return jsonResponse({ service, data: {} });
      if (EXPANSION_SERVICE_IDS.includes(service)) return jsonResponse(readonlyEnvelope(service));
      return jsonResponse({ service, legacy: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_readonly_v2");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_readonly_v2"));

    await waitFor(() => expect(screen.getByTestId("status-relay-auth")).toHaveTextContent(
      "8/10 CONFIGURED READS SUCCEEDED · 5 LEGACY HMAC + 5 GP READ-ONLY V2 · 1 SERVICE UNSUPPORTED · 1 RECEIVER INCOMPATIBLE",
    ));
    expect(screen.getByTestId("status-relay-endpoint-manifest")).toHaveTextContent("READ SUCCEEDED");
    expect(screen.getByTestId("notice-gp-readonly-contract")).toHaveTextContent("does not run scans, install tools, dispatch jobs, contain threats, or certify security posture");

    const initialRelayCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    );
    expect(initialRelayCalls).toHaveLength(10);
    for (const [, init] of initialRelayCalls) {
      expect((init as RequestInit).headers).toEqual({
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      });
    }
    expect(screen.getByTestId("status-relay-endpoint-compliance-posture")).toHaveTextContent("not currently expose this service");
    expect(screen.getByTestId("status-relay-endpoint-threat-intelligence")).toHaveTextContent("gp-readonly-v2");

    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Show Security Overview details" }));
    expect(screen.getByTestId("status-relay-capability-security-overview")).toHaveTextContent("GP read-only v2 configured");

    fireEvent.click(screen.getByRole("button", { name: "Poll Enabled Services" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/relay/gp/") && !String(input).includes("/services"),
    )).toHaveLength(20));
  });

  it("aborts in-flight reads as soon as the active Clerk subject changes", async () => {
    const token = makeJwt("user_before");
    const relaySignals: AbortSignal[] = [];
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/auth/clerk-exchange")) {
        return Promise.resolve(jsonResponse({ token }));
      }
      if (String(input).includes("/api/relay/gp/services")) {
        return Promise.resolve(jsonResponse(servicesCatalog()));
      }
      if (!String(input).includes("/api/relay/gp/")) {
        return Promise.resolve(jsonResponse({ docs: [], receipts: [] }));
      }
      const signal = init?.signal as AbortSignal;
      relaySignals.push(signal);
      return new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      });
    }));
    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_before");
    await renderPage();
    act(() => setClerkIdentityLoaded(true, "user_before"));

    await waitFor(() => expect(relaySignals.length).toBe(5));
    act(() => setClerkIdentityLoaded(false, "user_after"));
    await waitFor(() => expect(relaySignals.every(signal => signal.aborted)).toBe(true));
  });
});