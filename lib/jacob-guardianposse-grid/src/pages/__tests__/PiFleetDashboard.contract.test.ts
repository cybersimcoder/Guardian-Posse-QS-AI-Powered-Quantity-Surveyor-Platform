import { describe, expect, it, vi } from "vitest";
import {
  authHeaders, mergeFleetNodes, requestBootstrapToken, downloadEnrollmentKit,
  safeEnrollmentApiUrl, fetchSignedNodeIdentities, signedNodeIdentityForRole, signedNodeIdentitiesForRole,
} from "../PiFleetDashboard";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/" }));

describe("PiFleetDashboard fleet contract", () => {
  it("deduplicates registry and telemetry by stable node identity", () => {
    const nodes = mergeFleetNodes(
      [{ nodeId: "pi-1-sovereign", tier: "home", hostname: "pi-one", crtaReceipt: "r", installedPackIds: [], firstBootAt: "2025-01-01", lastSeenAt: "2025-01-01" }],
      [{ receiptType: "heartbeat", label: "Sovereign", gpRef: "GP-1", nodeId: "pi-1-sovereign", lastSeen: "2025-01-01T00:00:00.000Z", stale: false, neverSeen: false }],
      Date.parse("2025-01-01T00:01:00.000Z"),
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0].source).toContain("authenticated");
  });

  it("uses authenticated heartbeat freshness, not registry timestamps", () => {
    const nodes = mergeFleetNodes(
      [{ nodeId: "pi-2-pentest", tier: "home", crtaReceipt: "r", installedPackIds: [], firstBootAt: "2025-01-01", lastSeenAt: "2099-01-01" }],
      [{ receiptType: "heartbeat", label: "Pentest", gpRef: "GP-2", nodeId: "pi-2-pentest", lastSeen: "2025-01-01T00:00:00.000Z", stale: true, neverSeen: false }],
      Date.parse("2025-01-01T00:03:00.000Z"),
    );
    expect(nodes[0].online).toBe(false);
  });

  it("keeps product labels explicit for Pi 1 and Pi 2", () => {
    const nodes = mergeFleetNodes([], [
      { receiptType: "one", label: "generic", gpRef: "1", nodeId: "pi-1", lastSeen: new Date().toISOString(), stale: false, neverSeen: false },
      { receiptType: "two", label: "generic", gpRef: "2", nodeId: "pi-2", lastSeen: new Date().toISOString(), stale: false, neverSeen: false },
    ]);
    expect(nodes.map((node) => node.label)).toEqual(["Sovereign Pi", "Pentesting Pi"]);
  });

  it("does not silently choose among multiple signed identities for the same role", () => {
    const identities = [
      { nodeId: "custom-sovereign-a", role: "sovereign" as const, lastVerifiedAt: "2025-02-01T00:00:00Z" },
      { nodeId: "custom-sovereign-b", role: "sovereign" as const, lastVerifiedAt: "2025-03-01T00:00:00Z" },
      { nodeId: "pi2-pentesting", role: "pentest" as const, lastVerifiedAt: "2025-02-15T00:00:00Z" },
      { nodeId: "unclassified-key", role: null, lastVerifiedAt: null },
      { nodeId: "bad/id", role: "sovereign" as const, lastVerifiedAt: "2025-04-01T00:00:00Z" },
    ];
    expect(signedNodeIdentitiesForRole(identities, "sovereign").map(identity => identity.nodeId))
      .toEqual(["custom-sovereign-b", "custom-sovereign-a"]);
    expect(signedNodeIdentityForRole(identities, "sovereign")).toBeUndefined();
    expect(signedNodeIdentityForRole(identities, "pentest")?.nodeId).toBe("pi2-pentesting");
  });

  it("loads registered signing identities with the authenticated read request", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      identities: [{ nodeId: "custom-pi", role: "pentest", lastVerifiedAt: null }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await expect(fetchSignedNodeIdentities(vi.fn().mockResolvedValue("clerk-admin")))
      .resolves.toEqual([{ nodeId: "custom-pi", role: "pentest", lastVerifiedAt: null }]);
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/node-identities/mine", expect.objectContaining({
      credentials: "include",
      headers: { Authorization: "Bearer clerk-admin" },
    }));
    fetchMock.mockRestore();
  });

  it("accepts the issuing private-LAN or HTTPS API without shell-unsafe URL characters", () => {
    expect(safeEnrollmentApiUrl("http://10.0.0.1:8080")).toBe("http://10.0.0.1:8080");
    expect(safeEnrollmentApiUrl("http://172.16.32.1:8080/")).toBe("http://172.16.32.1:8080");
    expect(safeEnrollmentApiUrl("https://example.replit.dev/api-server")).toBe("https://example.replit.dev/api-server");
    expect(safeEnrollmentApiUrl("http://example.com")).toBeNull();
    expect(safeEnrollmentApiUrl("http://10.evil.example")).toBeNull();
    expect(safeEnrollmentApiUrl("http://10.0.0.1;touch /tmp/unsafe")).toBeNull();
    expect(safeEnrollmentApiUrl("http://10.0.0.1@evil.example")).toBeNull();
    expect(safeEnrollmentApiUrl("http://10.0.0.1:99999")).toBeNull();
  });

  it("adds the current Clerk Bearer token to protected requests", async () => {
    expect(await authHeaders(vi.fn().mockResolvedValue("clerk-token"))).toEqual({ Authorization: "Bearer clerk-token" });
  });

  it("requests a node-bound bootstrap ticket with Bearer auth and exact body", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      ticketId: "ticket-contract", nodeId: "pi2-pentesting", enrollmentToken: "ticket-fixture-never-real",
      issuedAt: "2099-01-01T00:00:00.000Z", expiresAt: "2099-01-01T00:30:00.000Z", oneTime: true,
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    await expect(requestBootstrapToken("pi2-pentesting", vi.fn().mockResolvedValue("clerk-admin"))).resolves.toMatchObject({
      ticketId: "ticket-contract", nodeId: "pi2-pentesting", oneTime: true,
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/bootstrap-tokens", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ nodeId: "pi2-pentesting" }),
      headers: expect.objectContaining({ Authorization: "Bearer clerk-admin" }),
    }));
    fetchMock.mockRestore();
  });

  it("rejects an HTML response from a misrouted enrollment endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("<!doctype html>", {
      status: 200, headers: { "Content-Type": "text/html" },
    }));
    await expect(requestBootstrapToken("pi1-sovereign", vi.fn().mockResolvedValue("clerk-admin")))
      .rejects.toThrow("Invalid enrollment ticket response");
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/bootstrap-tokens", expect.any(Object));
    fetchMock.mockRestore();
  });

  it("keeps the enrollment ticket out of commands and exposes separate configurable Hub copy", () => {
    const source = fs.readFileSync(path.resolve("src/pages/PiFleetDashboard.tsx"), "utf8");
    expect(source).toContain("const installCommand = ticket");
    expect(source).toContain("CopyBtn text={installCommand}");
    expect(source).toContain("CopyBtn text={ticket.enrollmentToken}");
    expect(source).toContain("This single-use ticket expires");
    expect(source).toContain("value={hubUrl}");
    expect(source).toContain("pi1-sovereign");
    expect(source).toContain("pi2-pentesting");
    expect(source).toContain("Use new-install default");
    expect(source).toContain("active signing-key registry");
    expect(source).toContain("list=\"pi-signed-node-identities\"");
    expect(source).toContain("Node ID: {node.id}");
    expect(source).toContain("ticket.nodeId");
    expect(source).not.toContain('useState("http://192.168.1.1:8080")');
    expect(source).toContain("guardian-posse-pi-enrollment-kit.sh");
    expect(source).not.toContain("scripts/pi-telemetry/install-pi-fleet-agent.sh");
    expect(source).not.toMatch(/installCommand[\s\S]{0,300}enrollmentToken/);
  });

  it("downloads the authenticated kit with Bearer auth and verifies its response hash", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("kit", {
      status: 200, headers: { "X-Content-SHA256": "bad-hash" },
    }));
    await expect(downloadEnrollmentKit(vi.fn().mockResolvedValue("clerk-admin"))).rejects.toThrow("integrity");
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/enrollment-kit", expect.objectContaining({
      credentials: "include", headers: { Authorization: "Bearer clerk-admin" },
    }));
    fetchMock.mockRestore();
  });
});