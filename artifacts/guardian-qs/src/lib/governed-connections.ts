import { z } from "zod";

const count = z.number().int().nonnegative().safe();
export const councilBridgesSchema = z.object({
  bridges: z.array(z.object({
    family: z.enum(["GPCR", "STA", "SVC", "SCM"]),
    status: z.enum(["connected", "unavailable"]), count,
  })).length(4).refine(rows => new Set(rows.map(row => row.family)).size === 4, "Duplicate bridge family"),
});
export const codebookCheckinSchema = z.object({
  readiness: z.object({ codebookMode: z.string() }),
  trust: z.object({ trustedPublicKeyConfigured: z.boolean() }),
  activeCodebook: z.object({
    artifactDigest: z.string().regex(/^[a-f0-9]{64}$/),
    codebookId: z.string(), state: z.string(),
  }).nullable(),
});

export type ConnectionRead = {
  data?: unknown; isError: boolean; isPending: boolean;
  dataUpdatedAt: number; fetchStatus?: string;
};
/** A fresh HTTP read is source availability only, never an admission verdict. */
export function currentConnectionRead(q: ConnectionRead, now: number, sourceTime?: string): boolean {
  if (!q.data || q.isError || q.isPending || q.fetchStatus === "paused" ||
      !q.dataUpdatedAt || q.dataUpdatedAt > now || now - q.dataUpdatedAt > 60_000) return false;
  if (sourceTime !== undefined) {
    const timestamp = Date.parse(sourceTime);
    if (!Number.isFinite(timestamp) || timestamp > now || now - timestamp > 60_000) return false;
  }
  return true;
}

/** Candidate engineering crosswalk, not a declaration of project applicability. */
export const CONNECTION_REQUIREMENTS = [
  { tool: "Nucleus encoder", route: "/network-nucleus", controls: "SI-7",
    checkpoint: "Bind input and encoded artifact digests to the same observed operation." },
  { tool: "Codebooks", route: "/pcm4-stack", controls: "CM-3, CM-5",
    checkpoint: "Bind the exact artifact digest, trusted signer, approved lifecycle and workload." },
  { tool: "Nucleus decoder", route: "/network-nucleus", controls: "SI-7",
    checkpoint: "Verify exact restored bytes against the original input; service health is insufficient." },
  { tool: "VeriGate", route: "/verigate-admission", controls: "AU-3, AU-9",
    checkpoint: "Independently verify signatures, custody, retained records and receiver-bound acknowledgements." },
  { tool: "AI Governor", route: "/ai-governer", controls: "AC-3, CM-3",
    checkpoint: "Bind the project, exact action, policy version, current authority and one-time execution receipt." },
  { tool: "AI Gov^rnd", route: "/govrnd-council", controls: "CA-7",
    checkpoint: "Retain review and feedback evidence; database reachability does not prove cross-family delivery." },
] as const;
