import { describe, it, expect, beforeEach, afterEach } from "vitest";
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns";
import {
  installEgressGuard,
  uninstallEgressGuard,
  hostAllowed,
  getEgressStats,
  resetEgressStats,
  EgressDeniedError,
} from "./egressGuard.js";

describe("enclave egress guard", () => {
  beforeEach(() => {
    installEgressGuard({ allowlist: ["127.0.0.1", "db", "enclave-db"] });
    resetEgressStats();
  });
  afterEach(() => {
    uninstallEgressGuard();
  });

  it("allows loopback + allowlisted hosts and denies everything else", () => {
    expect(hostAllowed("127.0.0.1")).toBe(true);
    expect(hostAllowed("localhost")).toBe(true);
    expect(hostAllowed("::1")).toBe(true);
    expect(hostAllowed("db")).toBe(true); // in-cluster postgres service name
    expect(hostAllowed("enclave-db")).toBe(true);

    expect(hostAllowed("8.8.8.8")).toBe(false);
    expect(hostAllowed("generativelanguage.googleapis.com")).toBe(false);
    expect(hostAllowed("api.adzuna.com")).toBe(false);
    expect(hostAllowed("data.usajobs.gov")).toBe(false);
  });

  it("blocks fetch() to a non-allowlisted host and records the attempt", async () => {
    await expect(
      fetch("https://generativelanguage.googleapis.com/v1/models"),
    ).rejects.toBeInstanceOf(EgressDeniedError);

    const stats = getEgressStats();
    expect(stats.installed).toBe(true);
    expect(stats.blocked).toBeGreaterThanOrEqual(1);
    expect(stats.attempts.some((a) => a.host.includes("googleapis"))).toBe(true);
  });

  it("does NOT egress-deny fetch() to an allowlisted/loopback host", async () => {
    // 127.0.0.1:1 has nothing listening → expect a connection error, but
    // crucially NOT an EgressDeniedError (the guard let it through).
    await expect(fetch("http://127.0.0.1:1/")).rejects.not.toBeInstanceOf(
      EgressDeniedError,
    );
  });

  it("blocks a raw TCP connect to an external host", () => {
    expect(() => net.connect(443, "8.8.8.8")).toThrow(EgressDeniedError);
    const stats = getEgressStats();
    expect(stats.attempts.some((a) => a.host === "8.8.8.8" && a.port === 443)).toBe(true);
  });

  it("permits a raw TCP connect to loopback (no egress denial)", () => {
    // Connecting to a closed loopback port emits an async 'error' event; the
    // synchronous connect() call itself must NOT throw EgressDeniedError.
    expect(() => {
      const s = net.connect(1, "127.0.0.1");
      s.on("error", () => {});
      s.destroy();
    }).not.toThrow();
  });

  it("blocks tls.connect to an external host via the (port, host) overload", () => {
    expect(() => tls.connect(443, "evil.example.com")).toThrow(
      EgressDeniedError,
    );
    const stats = getEgressStats();
    expect(stats.attempts.some((a) => a.host === "evil.example.com")).toBe(true);
  });

  it("blocks tls.connect where the host hides in an options object (no localhost bypass)", () => {
    // Regression: tls.connect(443, { host }) must not be mis-parsed as localhost.
    expect(() => tls.connect(443, { host: "evil.example.com" })).toThrow(
      EgressDeniedError,
    );
    expect(() =>
      tls.connect({ port: 443, host: "evil.example.com" }),
    ).toThrow(EgressDeniedError);
  });

  it("blocks dns.lookup (callback) for a non-allowlisted host", () => {
    return new Promise<void>((resolve, reject) => {
      dns.lookup("generativelanguage.googleapis.com", (err) => {
        try {
          expect(err).toBeInstanceOf(EgressDeniedError);
          expect(
            getEgressStats().attempts.some((a) =>
              a.host.includes("googleapis"),
            ),
          ).toBe(true);
          resolve();
        } catch (e) {
          reject(e as Error);
        }
      });
    });
  });

  it("blocks dns.promises.lookup for a non-allowlisted host but permits loopback", async () => {
    await expect(
      dns.promises.lookup("api.adzuna.com"),
    ).rejects.toBeInstanceOf(EgressDeniedError);
    // localhost is on the implicit allowlist → must NOT be egress-denied.
    await expect(dns.promises.lookup("localhost")).resolves.toBeDefined();
  });
});
