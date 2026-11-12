import { describe, expect, it, vi } from "vitest";
import { inspectAuditClock } from "./auditClockObservation.js";
describe("read-only audit clock observation", () => {
  it("reads chrony daemon status, reference and signed-direction offset without setting time", async () => {
    const run = vi.fn().mockResolvedValue(`Reference ID : 01020304 (1.2.3.4)
Stratum : 2
Ref time (UTC) : Tue Nov 10 21:00:00 2026
System time : 0.000125 seconds slow of NTP time
Leap status : Normal`);
    const result = await inspectAuditClock("linux", run, "1.2.3.4");
    expect(result).toMatchObject({ status: "reported-synchronized", scope: "api-host", source: "1.2.3.4",
      sourceApproved: true, offsetMs: -0.125, clockSynchronized: true, signatureVerified: false });
    expect(result.lastReferenceAt).toBe("2026-11-10T21:00:00.000Z");
    expect(run).toHaveBeenCalledExactlyOnceWith("/usr/bin/chronyc", ["-n", "tracking"]);
  });
  it("does not promote unsynchronized chrony output or unspecified authority", async () => {
    const result = await inspectAuditClock("linux", async () => "Leap status : Not synchronised\nReference ID : 00000000 ()", undefined);
    expect(result).toMatchObject({ status: "not-synchronized", source: null, sourceApproved: null, approvedSource: null });
  });
  it("uses bounded, fixed read-only systemd commands and preserves unknown offset", async () => {
    const run = vi.fn(async (file: string, args: string[]) => {
      if (file.includes("chronyc")) throw new Error("not installed");
      return args[0] === "show" ? "NTP=yes\nNTPSynchronized=yes\n" : "ServerName=time.example.test\n";
    });
    expect(await inspectAuditClock("linux", run, "other.example.test")).toMatchObject({
      provider: "systemd-clock", status: "reported-synchronized", source: "time.example.test", sourceApproved: false,
      offsetMs: null, synchronizationEnabled: true,
    });
    expect(run.mock.calls.every(([, args]) => !args.some(v => /set-|makestep|--adjust|--set/.test(v)))).toBe(true);
  });
  it("reports unknown in an opaque hosted environment, not inferred provider NTP", async () => {
    expect(await inspectAuditClock("linux", async () => { throw new Error("no host daemon"); })).toMatchObject({
      status: "unknown", clockSynchronized: null, source: null, offsetMs: null,
    });
  });
  it("distinguishes enabled macOS network-time configuration from actual synchronization", async () => {
    const run = vi.fn(async (_file: string, args: string[]) =>
      args[0] === "-getusingnetworktime" ? "Network Time: On" : "Network Time Server: time.apple.com");
    expect(await inspectAuditClock("darwin", run, undefined)).toMatchObject({
      status: "unknown", source: "time.apple.com", synchronizationEnabled: true, clockSynchronized: null, sourceApproved: null,
    });
    expect(run.mock.calls).toHaveLength(2);
  });
  it("does not elevate permissions, use arbitrary commands, or accept source injection", async () => {
    expect(await inspectAuditClock("darwin", async () => { throw new Error("requires admin"); }, "bad;server")).toMatchObject({
      status: "unknown", source: null, approvedSource: null,
    });
    expect((await inspectAuditClock("freebsd", async () => { throw new Error("must not execute"); })).status).toBe("unsupported");
  });
});
