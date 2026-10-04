import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/authContext";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { getApiBase } from "@/lib/api";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";
import { hubHealthSchema } from "@/lib/hub-governance-telemetry";
import {
  nucleusOwnerSnapshotSchema, nucleusRuntimeSnapshotSchema, lsoaRuntimeSnapshotSchema,
} from "@/lib/nucleus-operator-telemetry";

export function useNucleusOperatorTelemetry() {
  const auth = useAuth();
  const apiBase = getApiBase();
  const enabled = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const identity = [operatorAuthSource(auth), auth.userId ?? "", enabled];
  const options = { enabled, staleTime: 5000, refetchInterval: 15000, retry: false as const };
  const read = (path: string, signal: AbortSignal, allow503 = false) =>
    readHubOperatorJSON(apiBase, path, auth.getApiToken, signal, allow503,
      operatorAuthSource(auth) === "platform" ? "omit" : "include");
  const field = useQuery({
    ...options, queryKey: ["hub-operator", apiBase, ...identity, "owner-compression"],
    queryFn: async ({ signal }) => nucleusOwnerSnapshotSchema.parse(await read("/nucleus/field/telemetry-mine", signal)),
  });
  const nucleus = useQuery({
    ...options, queryKey: ["hub-operator", apiBase, ...identity, "codec-runtime"],
    queryFn: async ({ signal }) => nucleusRuntimeSnapshotSchema.parse(await read("/nucleus/status", signal)),
  });
  const local = useQuery({
    ...options, queryKey: ["hub-operator", apiBase, ...identity, "local-lsoa"],
    queryFn: async ({ signal }) => lsoaRuntimeSnapshotSchema.parse(await read("/lsoa/compression/status", signal)),
  });
  // Share health cache with the existing governance console.
  const health = useQuery({
    ...options, queryKey: ["hub-governance", apiBase, ...identity, "health"],
    queryFn: async ({ signal }) => hubHealthSchema.parse(await read("/hub/health", signal, true)),
  });
  return {
    field, nucleus, local, health,
    authState: !auth.isLoaded || auth.apiSessionStatus === "loading" ? "loading" :
      !auth.isSignedIn ? "signed-out" : auth.apiSessionStatus === "error" || !auth.userId ? "session-error" : "ready",
    refresh: () => {
      if (!enabled) return;
      void field.refetch(); void nucleus.refetch(); void local.refetch(); void health.refetch();
    },
  };
}