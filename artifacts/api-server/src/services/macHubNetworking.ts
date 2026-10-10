import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { canonicalLocal } from "../lib/local-governor.js";

const exec = promisify(execFile);
const canonicalIp = (value: string) => isIP(value) === 6
  ? new URL(`http://[${value}]/`).hostname.slice(1, -1) : value;
const serviceName = z.string().trim().min(1).max(160).refine(value =>
  !value.startsWith("-") && !/[\u0000-\u001f\u007f]/.test(value));
export const networkDraftSchema = z.object({
  service: serviceName,
  domain: z.enum(["home", "mint"]),
  dnsServers: z.array(z.string().refine(value => isIP(value) !== 0).transform(canonicalIp)).min(1).max(4),
  observedDigest: z.string().regex(/^[a-f0-9]{64}$/),
  reason: z.string().trim().min(10).max(1000),
}).strict();
export type NetworkBaseline = {
  observedAt: string; digest: string; macOSVersion: string;
  managementInterfaces: string[]; services: Array<{
    name: string; interface: string; disabled: boolean; management: boolean;
    dnsServers: string[]; dnsState: "explicit" | "automatic" | "unknown";
  }>; gaps: string[];
};
export type NetworkCommand = (file: string, args: string[]) => Promise<string>;
const run: NetworkCommand = async (file, args) => {
  const result = await exec(file, args, { timeout: 2500, maxBuffer: 65536, shell: false, encoding: "utf8" });
  return result.stdout;
};
export class HubNetworkError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export function nativeNetworkStatus() {
  const native = process.platform === "darwin" && process.arch === "arm64";
  return {
    state: "NOT_READY" as const, nativeHost: native, adminOnly: true,
    expectedPlatform: "macOS Tahoe / Apple Silicon",
    executionEnabled: false, cloudAuthority: "NOT_PAIRED",
    regulatoryApplicability: "UNCONFIGURED",
    agents: [
      { id: "spiderclaw", role: "Observation and proposals; no networking authority inferred" },
      { id: "lsoa", role: "Native observations; privileged networking requires separate qualification" },
      { id: "nucleus", role: "Compression and transport; not a networking authorizer" },
    ],
    capabilities: [
      { id: "mac-observe", domain: "mac", available: native, reason: native ? "Explicit admin-triggered native observation" : "Open the installed Mac Hub; cloud observations are not Mac evidence" },
      { id: "mac-dns-draft", domain: "mac", available: native, reason: "Exact-state-bound unsigned draft only; management interfaces are protected" },
      { id: "mac-dns-execute", domain: "mac", available: false, reason: "Privileged adapter source exists; signed approval, independent watchdog and target qualification are not connected" },
      { id: "router-ap-write", domain: "home", available: false, reason: "Router/AP make, model and supported management API are unknown" },
      { id: "mint-layer3-write", domain: "mint", available: false, reason: "Gateway identity, platform, enforcement adapter and qualification are unknown" },
    ],
    blockers: [
      ...(!native ? ["This API is not running on an Apple Silicon Mac"] : []),
      "No independently verified cloud/operator-to-Hub networking pairing",
      "Applicable regulations/adopted policies have not been identified or approved; admins specifies access only",
      "No qualified privileged helper, independent rollback watchdog or physical acceptance",
    ],
  };
}

export function parseNetworkServices(output: string) {
  const result: Array<{ name: string; interface: string; disabled: boolean }> = [];
  let pending: { name: string; disabled: boolean } | null = null;
  for (const line of output.split("\n")) {
    const name = line.match(/^\((?:\d+|\*)\)\s+(.+)$/);
    if (name) {
      const disabled = line.startsWith("(*)") || name[1].startsWith("*");
      pending = { name: name[1].replace(/^\*/, "").trim(), disabled };
      continue;
    }
    const device = line.match(/^\(Hardware Port: .+, Device: ([a-zA-Z][a-zA-Z0-9]{0,15})\)$/);
    if (device && pending && serviceName.safeParse(pending.name).success) {
      result.push({ ...pending, interface: device[1] }); pending = null;
      if (result.length >= 32) break;
    }
  }
  return result;
}
export function parseDns(output: string): { dnsServers: string[]; dnsState: "explicit" | "automatic" | "unknown" } {
  const text = output.trim();
  if (/^There aren't any DNS Servers set on /i.test(text)) return { dnsServers: [], dnsState: "automatic" };
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 0 && lines.length <= 4 && lines.every(line => isIP(line) !== 0))
    return { dnsServers: lines.map(canonicalIp), dnsState: "explicit" };
  return { dnsServers: [], dnsState: "unknown" };
}
function requireNative(platform: string, arch: string) {
  if (platform !== "darwin" || arch !== "arm64") throw new HubNetworkError(409, "native_apple_silicon_hub_required");
}
/** Only fixed-argument local reads. No probes, discovery scans, writes or uploads. */
export async function observeMacNetwork(command: NetworkCommand = run,
  platform = process.platform, arch = process.arch): Promise<NetworkBaseline> {
  requireNative(platform, arch);
  const deadline = Date.now() + 8000;
  const read: NetworkCommand = (file, args) => {
    if (Date.now() >= deadline) throw new HubNetworkError(503, "native_observation_budget_exhausted");
    return command(file, args);
  };
  const version = (await read("/usr/bin/sw_vers", ["-productVersion"])).trim();
  if (!/^26\.\d+(?:\.\d+)?$/.test(version)) throw new HubNetworkError(409, "macos_tahoe_required");
  const services = parseNetworkServices(await read("/usr/sbin/networksetup", ["-listnetworkserviceorder"]));
  if (!services.length) throw new HubNetworkError(503, "network_services_unavailable");
  const management = new Set<string>(), gaps: string[] = [];
  for (const family of ["-inet", "-inet6"]) {
    try {
      const route = await read("/sbin/route", ["-n", "get", family, "default"]);
      const iface = route.match(/^\s*interface:\s*([a-zA-Z][a-zA-Z0-9]{0,15})\s*$/m)?.[1];
      if (iface) management.add(iface); else gaps.push(`${family} default-route interface is unknown`);
    } catch { gaps.push(`${family} default-route observation is unavailable`); }
  }
  const observed: NetworkBaseline["services"] = [];
  for (const service of services) {
    let dns: ReturnType<typeof parseDns> = { dnsServers: [], dnsState: "unknown" };
    try { dns = parseDns(await read("/usr/sbin/networksetup", ["-getdnsservers", service.name])); }
    catch { gaps.push(`DNS observation unavailable for ${service.name}`); }
    observed.push({ ...service, management: management.has(service.interface), ...dns });
  }
  const configuration = { macOSVersion: version, managementInterfaces: [...management].sort(), services: observed, gaps };
  return { ...configuration, observedAt: new Date().toISOString(),
    digest: createHash("sha256").update(canonicalLocal(configuration)).digest("hex") };
}
export function buildNetworkDraft(input: z.infer<typeof networkDraftSchema>, baseline: NetworkBaseline) {
  input = networkDraftSchema.parse(input);
  if (input.observedDigest !== baseline.digest) throw new HubNetworkError(409, "network_configuration_changed");
  const service = baseline.services.find(item => item.name === input.service);
  if (!service || service.disabled || service.dnsState === "unknown") throw new HubNetworkError(409, "target_service_unavailable");
  if (service.management || !baseline.managementInterfaces.length || baseline.gaps.length)
    throw new HubNetworkError(409, "management_path_or_observation_gap_protected");
  return {
    schema: "gp.hub.network-draft.v1", state: "DRAFT_UNAPPROVED", operation: "mac.dns.set",
    domain: input.domain, target: { service: service.name, interface: service.interface },
    observedAt: baseline.observedAt, observedDigest: baseline.digest,
    before: { dnsState: service.dnsState, dnsServers: service.dnsServers },
    after: { dnsState: "explicit", dnsServers: input.dnsServers }, reason: input.reason,
    applicability: { state: "UNCONFIGURED", references: [] },
    approval: null, signed: false, executionEnabled: false,
    rollback: { dnsState: service.dnsState, dnsServers: service.dnsServers, qualified: false },
    blockers: nativeNetworkStatus().blockers,
  };
}

/**
 * Native adapter source, deliberately NOT exposed as an HTTP write endpoint.
 * The privileged caller must provide a separately qualified independent recovery
 * watchdog and revalidate authority throughout execution. No browser boolean,
 * process flag or telemetry status is accepted as that authority.
 */
export async function applyMacDnsWithRecovery(input: {
  request: z.infer<typeof networkDraftSchema>;
  assertCurrentAuthority: () => Promise<void>;
  armRecovery: (baseline: NetworkBaseline) => Promise<{
    assertArmed: () => Promise<void>; recordTerminal: (outcome: string) => Promise<void>;
    disarmAfterVerifiedState: () => Promise<void>;
  }>;
  recordBeforeEffect: (draft: ReturnType<typeof buildNetworkDraft>) => Promise<void>;
  recordOutcome: (outcome: string, baseline: NetworkBaseline | null) => Promise<void>;
}, command: NetworkCommand = run, runtime = { platform: process.platform, arch: process.arch, uid: process.getuid?.() }) {
  requireNative(runtime.platform, runtime.arch);
  if (runtime.uid !== 0) throw new HubNetworkError(403, "qualified_privileged_helper_required");
  const request = networkDraftSchema.parse(input.request);
  await input.assertCurrentAuthority();
  const before = await observeMacNetwork(command, runtime.platform, runtime.arch);
  const draft = buildNetworkDraft(request, before);
  const recovery = await input.armRecovery(before);
  let effectPossible = false, committed = false;
  try {
    await recovery.assertArmed();
    await input.recordBeforeEffect(draft); // durable intent BEFORE even a partially failed write
    await input.assertCurrentAuthority();
    const fresh = await observeMacNetwork(command, runtime.platform, runtime.arch);
    buildNetworkDraft(request, fresh);
    await recovery.assertArmed();
    effectPossible = true;
    await command("/usr/sbin/networksetup", ["-setdnsservers", request.service, ...request.dnsServers]);
    await input.assertCurrentAuthority();
    const after = await observeMacNetwork(command, runtime.platform, runtime.arch);
    const target = after.services.find(service => service.name === request.service);
    const wanted = before.services.map(service => service.name === request.service
      ? { ...service, dnsState: "explicit", dnsServers: request.dnsServers } : service);
    if (after.gaps.length || canonicalLocal(after.services) !== canonicalLocal(wanted) ||
        canonicalLocal(after.managementInterfaces) !== canonicalLocal(before.managementInterfaces) ||
        !target || target.management) throw new HubNetworkError(409, "configuration_readback_failed");
    await recovery.assertArmed();
    await input.recordOutcome("configuration_verified", after);
    await recovery.recordTerminal("configuration_verified");
    await recovery.disarmAfterVerifiedState();
    committed = true;
    return { outcome: "configuration_verified", signed: false, baseline: after,
      limitation: "DNS configuration readback only; not proof of DNS resolution or regulatory compliance" };
  } catch (error) {
    if (effectPossible && !committed) {
      try {
        await command("/usr/sbin/networksetup", ["-setdnsservers", request.service,
          ...(draft.before.dnsState === "automatic" ? ["Empty"] : draft.before.dnsServers)]);
        const restored = await observeMacNetwork(command, runtime.platform, runtime.arch);
        if (restored.digest !== before.digest) throw new Error("rollback_readback_mismatch");
        await input.recordOutcome("rolled_back_verified", restored);
        await recovery.recordTerminal("rolled_back_verified");
        await recovery.disarmAfterVerifiedState();
      } catch {
        // Leave the independent watchdog armed. Never describe sent rollback as recovery.
        await input.recordOutcome("recovery_required", null);
        throw new HubNetworkError(503, "independent_recovery_required");
      }
    } else {
      await input.recordOutcome("denied_before_effect", before);
      await recovery.recordTerminal("denied_before_effect");
      await recovery.disarmAfterVerifiedState();
    }
    throw error;
  }
}
