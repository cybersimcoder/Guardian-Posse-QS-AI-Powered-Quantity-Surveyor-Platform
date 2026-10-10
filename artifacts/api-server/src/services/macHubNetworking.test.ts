import { describe, it, expect, vi } from "vitest";
import {
  observeMacNetwork, parseNetworkServices, parseDns, buildNetworkDraft, networkDraftSchema,
  applyMacDnsWithRecovery, type NetworkCommand,
} from "./macHubNetworking.js";

function fixture() {
  let secondary = ["192.0.2.53"];
  const writes: string[][] = [];
  const command: NetworkCommand = vi.fn(async (file, args) => {
    if (file === "/usr/bin/sw_vers") return "26.0\n";
    if (file === "/sbin/route") return "   interface: en0\n";
    if (args[0] === "-listnetworkserviceorder")
      return "(1) Wi-Fi\n(Hardware Port: Wi-Fi, Device: en0)\n(2) Test Ethernet\n(Hardware Port: USB Ethernet, Device: en8)\n";
    if (args[0] === "-getdnsservers") return (args[1] === "Wi-Fi" ? ["192.0.2.1"] : secondary).join("\n");
    if (args[0] === "-setdnsservers") { writes.push([...args]); secondary = args.slice(2); return ""; }
    throw new Error("Unexpected command");
  });
  return { command, writes };
}
const runtime = { platform: "darwin", arch: "arm64", uid: 0 };
async function setup() {
  const f = fixture(), baseline = await observeMacNetwork(f.command, "darwin", "arm64");
  const request = { service: "Test Ethernet", domain: "mint" as const, dnsServers: ["198.51.100.53"],
    observedDigest: baseline.digest, reason: "Review an isolated test interface DNS change" };
  const recovery = { assertArmed: vi.fn(async () => {}), recordTerminal: vi.fn(async (_outcome: string) => {}),
    disarmAfterVerifiedState: vi.fn(async () => {}) };
  const input = { request, assertCurrentAuthority: vi.fn(async () => {}),
    armRecovery: vi.fn(async () => recovery), recordBeforeEffect: vi.fn(async () => {}),
    recordOutcome: vi.fn(async (_outcome: string, _baseline: unknown) => {}) };
  return { ...f, baseline, input, recovery };
}
describe("native Mac Hub networking", () => {
  it("never executes commands to produce Mac evidence on Linux or Intel", async () => {
    const command = vi.fn();
    await expect(observeMacNetwork(command, "linux", "arm64")).rejects.toThrow("native_apple_silicon_hub_required");
    await expect(observeMacNetwork(command, "darwin", "x64")).rejects.toThrow("native_apple_silicon_hub_required");
    expect(command).not.toHaveBeenCalled();
  });
  it("requires the actual native Tahoe version", async () => {
    const command = vi.fn(async () => "15.7");
    await expect(observeMacNetwork(command, "darwin", "arm64")).rejects.toThrow("macos_tahoe_required");
    expect(command).toHaveBeenCalledTimes(1);
  });
  it("does not start another command after the observation budget expires", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValue(9000);
    const command = vi.fn();
    try {
      await expect(observeMacNetwork(command, "darwin", "arm64")).rejects.toThrow("budget_exhausted");
      expect(command).not.toHaveBeenCalled();
    } finally { clock.mockRestore(); }
  });
  it("normalizes equivalent IPv6 DNS spellings before binding configuration", () => {
    expect(parseDns("2001:0db8:0000:0000:0000:0000:0000:0053").dnsServers).toEqual(["2001:db8::53"]);
    const parsed = networkDraftSchema.parse({ service: "Ethernet", domain: "home",
      dnsServers: ["2001:0db8::0053"], observedDigest: "a".repeat(64), reason: "Review a proposed DNS change" });
    expect(parsed.dnsServers).toEqual(["2001:db8::53"]);
  });
  it("uses only fixed reads and stable digest independent of retrieval time", async () => {
    const f = fixture();
    const first = await observeMacNetwork(f.command, "darwin", "arm64");
    const second = await observeMacNetwork(f.command, "darwin", "arm64");
    expect(first.digest).toBe(second.digest);
    expect(first.managementInterfaces).toEqual(["en0"]);
    expect(first.services[0].management).toBe(true);
    expect(f.writes).toEqual([]);
  });
  it("parses disabled services and never promotes unknown DNS to automatic", () => {
    expect(parseNetworkServices("(*) *USB\n(Hardware Port: USB, Device: en9)\n")[0].disabled).toBe(true);
    expect(parseDns("Some unexpected error").dnsState).toBe("unknown");
    expect(parseDns("There aren't any DNS Servers set on Ethernet.").dnsState).toBe("automatic");
  });
  it("rejects arbitrary commands, unknown parameters, invalid IPs and empty server lists", () => {
    for (const input of [
      { service: "-getinfo", dnsServers: ["192.0.2.1"] },
      { service: "Test Ethernet", dnsServers: ["$(whoami)"] },
      { service: "Test Ethernet", dnsServers: [] },
      { service: "Test Ethernet", dnsServers: ["192.0.2.1"], shell: "true" },
    ]) expect(networkDraftSchema.safeParse({ domain: "home", observedDigest: "a".repeat(64), reason: "A sufficiently long rationale", ...input }).success).toBe(false);
  });
  it("keeps drafts unsigned, unapproved and nonexecuting", async () => {
    const s = await setup(), draft = buildNetworkDraft(s.input.request, s.baseline);
    expect(draft.state).toBe("DRAFT_UNAPPROVED");
    expect(draft.approval).toBe(null); expect(draft.signed).toBe(false);
    expect(draft.executionEnabled).toBe(false); expect(draft.applicability.state).toBe("UNCONFIGURED");
  });
  it("protects IPv4 and IPv6 management paths and unknown routes", async () => {
    const s = await setup();
    expect(() => buildNetworkDraft({ ...s.input.request, service: "Wi-Fi" }, s.baseline)).toThrow("management_path");
    expect(() => buildNetworkDraft(s.input.request, { ...s.baseline, managementInterfaces: [] })).toThrow("management_path");
    expect(() => buildNetworkDraft(s.input.request, { ...s.baseline, gaps: ["IPv6 unknown"] })).toThrow("management_path");
    expect(() => buildNetworkDraft(s.input.request, { ...s.baseline, services: s.baseline.services.map(x => ({ ...x, management: true })) })).toThrow("management_path");
  });
  it("rejects stale snapshots, unknown and disabled services", async () => {
    const s = await setup();
    expect(() => buildNetworkDraft({ ...s.input.request, observedDigest: "a".repeat(64) }, s.baseline)).toThrow("configuration_changed");
    expect(() => buildNetworkDraft({ ...s.input.request, service: "Imagined gateway" }, s.baseline)).toThrow("target_service");
    expect(() => buildNetworkDraft(s.input.request, { ...s.baseline, services: s.baseline.services.map(x => ({ ...x, disabled: true })) })).toThrow("target_service");
  });
  it("requires privileged native invocation even before authority callbacks", async () => {
    const s = await setup();
    await expect(applyMacDnsWithRecovery(s.input, s.command, { ...runtime, uid: 501 })).rejects.toThrow("privileged_helper");
    expect(s.input.assertCurrentAuthority).not.toHaveBeenCalled();
    expect(s.writes).toEqual([]);
  });
  it("records durable intent and requires independent recovery before effects", async () => {
    const s = await setup();
    s.recovery.assertArmed.mockRejectedValue(new Error("watchdog unavailable"));
    await expect(applyMacDnsWithRecovery(s.input, s.command, runtime)).rejects.toThrow("watchdog unavailable");
    expect(s.writes).toEqual([]);
    expect(s.input.recordBeforeEffect).not.toHaveBeenCalled();
  });
  it("verifies exact DNS and all surrounding state before a configuration-only result", async () => {
    const s = await setup();
    const outcome = await applyMacDnsWithRecovery(s.input, s.command, runtime);
    expect(outcome.outcome).toBe("configuration_verified");
    expect(outcome.signed).toBe(false);
    expect(s.writes).toEqual([["-setdnsservers", "Test Ethernet", "198.51.100.53"]]);
    expect(s.input.recordBeforeEffect.mock.invocationCallOrder[0]).toBeLessThan(s.input.recordOutcome.mock.invocationCallOrder[0]);
    expect(s.recovery.disarmAfterVerifiedState).toHaveBeenCalledOnce();
  });
  it("rolls back and reads the restored state if authority is revoked after a write", async () => {
    const s = await setup();
    s.input.assertCurrentAuthority.mockImplementation(async () => { if (s.writes.length) throw new Error("revoked"); });
    await expect(applyMacDnsWithRecovery(s.input, s.command, runtime)).rejects.toThrow("revoked");
    expect(s.writes).toEqual([
      ["-setdnsservers", "Test Ethernet", "198.51.100.53"],
      ["-setdnsservers", "Test Ethernet", "192.0.2.53"],
    ]);
    expect(s.input.recordOutcome).toHaveBeenCalledWith("rolled_back_verified", expect.objectContaining({ digest: s.baseline.digest }));
  });
  it("leaves recovery armed when rollback readback fails", async () => {
    const s = await setup(), original = s.command;
    const command: NetworkCommand = async (file, args) => {
      if (args[0] === "-setdnsservers" && s.writes.length) throw new Error("restore failed");
      return original(file, args);
    };
    s.input.assertCurrentAuthority.mockImplementation(async () => { if (s.writes.length) throw new Error("revoked"); });
    await expect(applyMacDnsWithRecovery(s.input, command, runtime)).rejects.toThrow("independent_recovery_required");
    expect(s.input.recordOutcome).toHaveBeenCalledWith("recovery_required", null);
    expect(s.recovery.disarmAfterVerifiedState).not.toHaveBeenCalled();
  });
  it("does not lose recovery protection if durable intent cannot be recorded", async () => {
    const s = await setup();
    s.input.recordBeforeEffect.mockRejectedValue(new Error("store unavailable"));
    await expect(applyMacDnsWithRecovery(s.input, s.command, runtime)).rejects.toThrow("store unavailable");
    expect(s.writes).toEqual([]);
  });
});
