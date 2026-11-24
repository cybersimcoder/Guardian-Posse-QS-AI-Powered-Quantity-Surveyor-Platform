import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AddPiWizard,
  enrollmentApiOrigin,
  localHubEnrollmentApiUrlFromConfig,
  validateLocalHubEnrollmentApiUrl,
} from "../PiFleetDashboard";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: false }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function signedFleet(nodes: unknown[], now = Date.now()) {
  const timestamp = new Date(now).toISOString();
  return {
    nodes: nodes.map(node => ({
      nodeId: "pi1-sovereign",
      role: "sovereign",
      keyId: "signing-key-7",
      lastVerifiedAt: timestamp,
      lastReceivedAt: timestamp,
      receiptHash: "receipt-hash-verified",
      epochSeq: 7,
      payload: {},
      status: "online",
      ...(node as object),
    })),
    freshnessSeconds: 150,
    capturedAt: timestamp,
  };
}

const ticketId = "ticket-42";
const nodeId = "pi1-sovereign";

function ticketResponse(now = Date.now()) {
  return response({
    ticketId, nodeId, enrollmentToken: "one-use-secret",
    issuedAt: new Date(now - 10_000).toISOString(),
    expiresAt: new Date(now + 10 * 60_000).toISOString(), oneTime: true,
  }, 201);
}

function statusResponse(overrides: Record<string, unknown> = {}, now = Date.now()) {
  return response({
    ticketId, nodeId, issuedAt: new Date(now - 10_000).toISOString(),
    expiresAt: new Date(now + 10 * 60_000).toISOString(),
    consumedAt: new Date(now - 2_000).toISOString(), enrolledKeyId: "signing-key-7",
    ...overrides,
  });
}

async function beginWizard(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  renderWizard(fetchMock);
  fireEvent.click(screen.getByText("Sovereign Pi"));
  fireEvent.click(screen.getByRole("button", { name: "Use new-install default · pi1-sovereign" }));
  fireEvent.click(screen.getByRole("button", { name: "Issue one-time ticket →" }));
  await screen.findByText(/This single-use ticket expires/);
  fireEvent.click(screen.getByRole("button", { name: "I've started Hub enrollment →" }));
  await screen.findByText(/Checking signed fleet for pi1-sovereign/);
}

function renderWizard(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AddPiWizard
        onClose={vi.fn()}
        getToken={vi.fn().mockResolvedValue("operator-token")}
        signedIdentities={[]}
        signedIdentitiesLoading={false}
        signedIdentityError={null}
      />
    </QueryClientProvider>,
  );
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => fetchMock(input, init));
}

describe("Add a Pi signed enrollment flow", () => {
  it("shows Bonjour context without inferring role, ID, ticket, or enrollment API from it", () => {
    const client = new QueryClient();
    const fetchMock = vi.spyOn(globalThis, "fetch");
    render(<QueryClientProvider client={client}><AddPiWizard onClose={vi.fn()} getToken={async () => "operator-token"}
      signedIdentities={[]} signedIdentitiesLoading={false} signedIdentityError={null}
      nearbyContext={{ candidate: { instance: "Pi-looking-service", hostname: "spoofed.local", port: 4321, roleHint: "sovereign" }, scannedAt: new Date().toISOString() }}
    /></QueryClientProvider>);
    expect(screen.getByTestId("context-nearby-wizard")).toHaveTextContent("spoofed.local");
    expect(screen.getByTestId("context-nearby-wizard")).toHaveTextContent("unverified");
    expect(screen.queryByRole("button", { name: /issue one-time ticket/i })).toBeNull();
    expect(screen.queryByDisplayValue("pi1-sovereign")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("issues one-use ticket, shows API-mount command and only completes on exact fresh signed evidence", async () => {
    const wrongIdentity = signedFleet([
      { nodeId: "another-node" },
      { role: "pentest" },
      { lastVerifiedAt: new Date(Date.now() - 30_000).toISOString() },
    ]);
    let fleetReads = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/bootstrap-tokens")) return ticketResponse();
      if (url.includes("/bootstrap-tokens/") && url.endsWith("/status")) return statusResponse();
      if (url.endsWith("/telemetry/signed-fleet/mine")) {
        fleetReads++;
        return response(fleetReads === 1 ? wrongIdentity : signedFleet([{}]));
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    renderWizard(fetchMock);

    fireEvent.click(screen.getByText("Sovereign Pi"));
    fireEvent.click(screen.getByRole("button", { name: "Use new-install default · pi1-sovereign" }));
    fireEvent.click(screen.getByRole("button", { name: "Issue one-time ticket →" }));
    await screen.findByText(/This single-use ticket expires/);
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/bootstrap-tokens", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ nodeId: "pi1-sovereign" }),
    }));
    expect(screen.getByText(text => text.includes("--api-url"))).toHaveTextContent(/http:\/\/localhost:3000/);
    expect(screen.getByText(/transfer it .* into the intended Pi user's home directory/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "I've started Hub enrollment →" }));
    await screen.findByText(/Checking signed fleet for pi1-sovereign/);
    await waitFor(() => expect(fleetReads).toBe(1));
    expect(screen.queryByText("Fresh signed receipt verified")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry check" }));
    await screen.findByText("Fresh signed receipt verified");
    expect(screen.getByText(/receipt-hash-verified/)).toBeInTheDocument();
    expect(screen.getByText(/signing-key-7/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/telemetry/pi2/bootstrap-tokens/${ticketId}/status`, expect.objectContaining({
      credentials: "include", headers: { Authorization: "Bearer operator-token" },
    }));
  });

  it.each([
    ["existing live activity without ticket redemption", { consumedAt: null }],
    ["a different enrolled signing key", { enrolledKeyId: "different-key" }],
  ])("rejects %s", async (_description, statusOverrides) => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/bootstrap-tokens")) return ticketResponse();
      if (url.endsWith("/status")) return statusResponse(statusOverrides as Record<string, unknown>);
      if (url.endsWith("/telemetry/signed-fleet/mine")) return response(signedFleet([{}]));
      throw new Error(`Unexpected request: ${url}`);
    });
    await beginWizard(fetchMock);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      `/api/telemetry/pi2/bootstrap-tokens/${ticketId}/status`, expect.any(Object),
    ));
    expect(screen.queryByText("Fresh signed receipt verified")).not.toBeInTheDocument();
  });

  it("uses server consumption time rather than a skewed browser issuance clock", async () => {
    const serverNow = Date.now();
    let browserNow = serverNow;
    vi.spyOn(Date, "now").mockImplementation(() => browserNow);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/bootstrap-tokens")) {
        browserNow = serverNow + 60 * 60_000;
        return response({
          ticketId, nodeId, enrollmentToken: "one-use-secret",
          issuedAt: new Date(serverNow - 10_000).toISOString(),
          expiresAt: new Date(serverNow - 1_000).toISOString(), oneTime: true,
        }, 201);
      }
      if (url.endsWith("/status")) return statusResponse({}, serverNow);
      if (url.endsWith("/telemetry/signed-fleet/mine")) return response(signedFleet([{
        lastVerifiedAt: new Date(serverNow - 1_000).toISOString(),
        lastReceivedAt: new Date(serverNow - 1_000).toISOString(),
      }], serverNow));
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWizard(fetchMock);
    fireEvent.click(screen.getByText("Sovereign Pi"));
    fireEvent.click(screen.getByRole("button", { name: "Use new-install default · pi1-sovereign" }));
    browserNow = serverNow + 60 * 60_000;
    fireEvent.click(screen.getByRole("button", { name: "Issue one-time ticket →" }));
    await screen.findByText(/This single-use ticket expires/);
    browserNow = serverNow;
    fireEvent.click(screen.getByRole("button", { name: "Check ticket redemption status →" }));
    await screen.findByText(/Checking signed fleet for pi1-sovereign/);
    await screen.findByText("Fresh signed receipt verified");
  });

  it("shows status endpoint failures and permits a retry", async () => {
    let statusReads = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/bootstrap-tokens")) return ticketResponse();
      if (url.endsWith("/status")) {
        statusReads++;
        if (statusReads === 1) return response({ error: "unavailable" }, 503);
        return statusResponse();
      }
      if (url.endsWith("/telemetry/signed-fleet/mine")) return response(signedFleet([{}]));
      throw new Error(`Unexpected request: ${url}`);
    });
    await beginWizard(fetchMock);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not verify enrollment ticket redemption/);
    fireEvent.click(screen.getByRole("button", { name: "Retry check" }));
    await screen.findByText("Fresh signed receipt verified");
  });

  it("rejects shell metacharacters in the editable API URL and keeps recovery controls available", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ticketResponse());
    renderWizard(fetchMock);
    fireEvent.click(screen.getByText("Sovereign Pi"));
    fireEvent.click(screen.getByRole("button", { name: "Use new-install default · pi1-sovereign" }));
    fireEvent.click(screen.getByRole("button", { name: "Issue one-time ticket →" }));
    await screen.findByText(/This single-use ticket expires/);

    fireEvent.change(screen.getByLabelText(/Enrollment API base URL/), {
      target: { value: "https://example.com/$(touch-pwned)" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/valid HTTPS URL/);
    expect(screen.queryByText(/--api-url/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I've started Hub enrollment →" })).toBeDisabled();
  });
});

describe("Pi agent API base", () => {
  it("prefers Guardian Posse only for known cloud aliases, not local/customer/preview bases", () => {
    for (const origin of ["https://guardianposse.com", "https://kojie.works", "https://kojieai.com"]) {
      expect(enrollmentApiOrigin("/api/", origin)).toBe("https://guardianposse.com");
    }
    expect(enrollmentApiOrigin("/api/", "http://192.168.1.24:8080")).toBe("http://192.168.1.24:8080");
    expect(enrollmentApiOrigin("/api/", "http://kojie.works")).toBe("http://kojie.works");
    expect(enrollmentApiOrigin("/api/", "https://customer.example")).toBe("https://customer.example");
    expect(enrollmentApiOrigin("/api-server/api/", "https://kojie.works")).toBe("https://kojie.works/api-server");
  });
  it("removes the API segment that the agent appends, preserving preview routing", () => {
    expect(enrollmentApiOrigin("/api/", "https://example.com")).toBe("https://example.com");
    expect(enrollmentApiOrigin("/api-server/api/", "https://preview.example")).toBe("https://preview.example/api-server");
  });
});

describe("local Hub LAN enrollment URL", () => {
  it("accepts only a private non-loopback IPv4 URL on the configured API port", () => {
    expect(localHubEnrollmentApiUrlFromConfig(
      { apiUrl: "http://192.168.1.24:8080" },
      "8080",
    )).toBe("http://192.168.1.24:8080");
    expect(validateLocalHubEnrollmentApiUrl("http://10.0.0.14:8080/", "8080"))
      .toBe("http://10.0.0.14:8080");
    expect(validateLocalHubEnrollmentApiUrl("http://192.168.1.24:8081", "8080")).toBeNull();
  });

  it.each([
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://172.32.0.1:8080",
    "http://192.168.1.999:8080",
    "https://192.168.1.24:8080",
  ])("rejects unsafe or malformed local URL %s", value => {
    expect(validateLocalHubEnrollmentApiUrl(value, "8080")).toBeNull();
  });

  it("rejects missing, malformed, or mismatched LAN configuration", () => {
    expect(localHubEnrollmentApiUrlFromConfig(null, "8080")).toBeNull();
    expect(localHubEnrollmentApiUrlFromConfig({ apiUrl: "http://localhost:8080" }, "8080")).toBeNull();
    expect(localHubEnrollmentApiUrlFromConfig({ apiUrl: "http://192.168.1.24:5176" }, "8080")).toBeNull();
  });
});