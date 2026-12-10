import { z } from "zod";
import type { NetworkNucleusRecord } from "../services/networkNucleusEvidence.js";

const hex = z.string().regex(/^[a-f0-9]{64}$/);
export const networkSummary = z.object({
  source: z.literal("local-hub-retained-network-observation"),
  hubId: z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
  deviceScope: z.literal("Hub host only; no Pi identity or whole-network verification"),
  recordId: z.string().uuid(), sourceDigest: hex,
  observedAt: z.string().datetime(), freshUntil: z.string().datetime(),
  verification: z.literal("retained-bytes-verified; source-unsigned"),
  findings: z.object({
    defaultRoute: z.enum(["observed", "unavailable"]),
    defaultInterface: z.string().regex(/^[A-Za-z0-9._:-]{1,32}$/).nullable(),
    wiredInterfacesObserved: z.number().int().min(0).max(8).nullable(),
  }).strict(),
  gaps: z.tuple([z.literal("Source signature not provided."),
    z.literal("No reachability, attack-prevention, Pi identity, or physical hardware acceptance established."),
    z.literal("PCM acceptance not established; no device-change authority.")]),
}).strict();
export type NetworkSummary = z.infer<typeof networkSummary>;

/** Projection only, after the existing owner-bound custody readback. Never collects. */
export function projectNetworkSummary(record: NetworkNucleusRecord, report: Record<string, any>, hubId: string) {
  if (report.schema !== "gp.hub-pi1.operations-observation.v1" || report.role !== "hub" ||
      report.status !== "OBSERVATION_ONLY" || report.capturedAt !== record.observedAt ||
      record.source !== "mac-hub-operations-observation" || !record.exactBytesVerified ||
      record.sourceSignature !== "NOT_PROVIDED" || record.pcmAcceptance !== "NOT_ESTABLISHED")
    throw new Error("Unsupported retained observation.");
  const net = report.network;
  const observed = net?.observation === "OBSERVED" && /^[A-Za-z0-9._:-]{1,32}$/.test(net.defaultInterface ?? "");
  const wired = report.wiredInterfaces;
  return networkSummary.parse({
    source: "local-hub-retained-network-observation", hubId,
    deviceScope: "Hub host only; no Pi identity or whole-network verification",
    recordId: record.id, sourceDigest: record.inputSha256, observedAt: record.observedAt,
    freshUntil: new Date(Date.parse(record.observedAt) + 120_000).toISOString(),
    verification: "retained-bytes-verified; source-unsigned",
    findings: { defaultRoute: observed ? "observed" : "unavailable", defaultInterface: observed ? net.defaultInterface : null,
      wiredInterfacesObserved: wired?.observation === "OBSERVED" && Array.isArray(wired.interfaces) && wired.interfaces.length <= 8
        ? wired.interfaces.length : null },
    gaps: ["Source signature not provided.",
      "No reachability, attack-prevention, Pi identity, or physical hardware acceptance established.",
      "PCM acceptance not established; no device-change authority."],
  });
}
