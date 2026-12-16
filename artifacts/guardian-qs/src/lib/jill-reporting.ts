import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { JillReportingConfiguration } from "@workspace/api-client-react";
import { useAuth } from "./authContext";
import { spiderclawRequest } from "./spiderclaw-request";
import { apiHeaders, getApiBase } from "./api";

const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)), "Invalid timestamp");
const configurationSchema: z.ZodType<JillReportingConfiguration> = z.object({
  capturedAt: timestamp, source: z.literal("current-api-configuration"),
  approvedOrigins: z.array(z.string().url()).min(1).max(30),
  jacobProductionOrigin: z.string().url(), receiverAdmission: z.literal("NOT_VERIFIED"),
  audit: z.object({
    authority: z.string().max(80), configured: z.boolean(), qualification: z.literal("NOT_VERIFIED"),
    historicalUnsignedRewritten: z.literal(false),
  }),
});
const signedEnvelope = z.object({
  capturedAt: timestamp, freshnessSeconds: z.number().positive().max(3600),
  nodes: z.array(z.object({
    nodeId: z.string().max(256), keyId: z.string().max(256), role: z.string().nullable(),
    status: z.string().max(64),
    lastReceivedAt: timestamp.nullable(), lastIssuedAt: timestamp.nullable(),
    receiptHash: z.string().regex(/^[a-f0-9]{64}$/i).nullable(),
  })).max(500),
});
const legacyEnvelope = z.object({
  generatedAt: timestamp,
  fleet: z.array(z.object({
    receiptType: z.string().max(128), label: z.string().max(256), nodeId: z.string().nullable(),
    lastSeen: timestamp.nullable(), stale: z.boolean(), neverSeen: z.boolean(),
  })).max(30),
});
async function readCurrentApi<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${getApiBase()}${path}`, {
    headers: apiHeaders(), credentials: "include", cache: "no-store", redirect: "error", signal,
  });
  if (!response.ok) throw new Error(`Source unavailable (HTTP ${response.status}); no offline or healthy state is inferred.`);
  return schema.parse(await response.json());
}
export function isRecentSignedObservation(
  node: z.infer<typeof signedEnvelope>["nodes"][number],
  snapshot: Pick<z.infer<typeof signedEnvelope>, "capturedAt" | "freshnessSeconds">,
): boolean {
  if (node.status !== "online" || !node.receiptHash || !node.lastReceivedAt || !node.lastIssuedAt) return false;
  const capturedAt = Date.parse(snapshot.capturedAt), windowMs = snapshot.freshnessSeconds * 1000;
  return Number.isFinite(windowMs) && windowMs > 0 &&
    [node.lastReceivedAt, node.lastIssuedAt].every(value => {
      const age = capturedAt - Date.parse(value);
      return Number.isFinite(age) && age >= 0 && age <= windowMs;
    });
}

/** Reads one authenticated API only. An approved-origin list never fans out credentials. */
export function useJillReportingStatus() {
  const auth = useAuth();
  const ready = auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const scope = [auth.authSource, auth.userId, auth.apiSessionIdentity, auth.apiSessionEpoch];
  const configuration = useQuery({
    queryKey: ["jill-reporting-configuration", ...scope], enabled: ready, retry: false,
    queryFn: async ({ signal }) => configurationSchema.parse(await spiderclawRequest<JillReportingConfiguration>(
      "/jill/networking/reporting-status", { signal, cache: "no-store", redirect: "error" })),
    refetchInterval: 30_000,
  });
  const signed = useQuery({
    queryKey: ["jill-signed-pi-presence", ...scope], enabled: ready, retry: false,
    queryFn: ({ signal }) => readCurrentApi("/api/telemetry/signed-fleet/mine", signedEnvelope, signal),
    refetchInterval: 30_000,
  });
  const legacy = useQuery({
    queryKey: ["jill-legacy-pi-presence", ...scope], enabled: ready, retry: false,
    queryFn: ({ signal }) => readCurrentApi("/api/pi-telemetry/sovereignpi-fleet", legacyEnvelope, signal),
    refetchInterval: 30_000,
  });
  const refresh = () => {
    if (!ready) return;
    void configuration.refetch(); void signed.refetch(); void legacy.refetch();
  };
  // Hide prior cached snapshots on failed reads rather than retaining healthy-looking badges.
  return {
    ready,
    origin: typeof window === "undefined" ? "" : window.location.origin,
    configuration: ready && !configuration.isError ? configuration.data ?? null : null,
    configurationError: configuration.isError ? "Reporting configuration could not be read." : null,
    signed: ready && !signed.isError ? signed.data ?? null : null,
    signedError: signed.error instanceof Error ? signed.error.message : null,
    legacy: ready && !legacy.isError ? legacy.data ?? null : null,
    legacyError: legacy.error instanceof Error ? legacy.error.message : null,
    loading: configuration.isLoading || signed.isLoading || legacy.isLoading,
    refresh,
  };
}
