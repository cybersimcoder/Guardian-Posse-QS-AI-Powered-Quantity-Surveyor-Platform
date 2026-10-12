import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";
import { gpGovernanceSchema, gpTelemetrySchema } from "@/lib/gp-relay-telemetry";

export function useGpRelayTelemetry() {
  const auth = useAuth(), base = getApiBase();
  const enabled = auth.isLoaded && auth.isSignedIn && !!auth.userId &&
    auth.apiSessionStatus === "ready";
  const source = operatorAuthSource(auth);
  const options = { enabled, retry: false as const, staleTime: 5000, refetchInterval: 15000 };
  const read = (service: string, signal: AbortSignal) => readHubOperatorJSON(
    base, `/relay/gp/${service}`, auth.getApiToken, signal, false,
    source === "platform" ? "omit" : "include",
  );
  const telemetry = useQuery({
    ...options, queryKey: ["gp-relay-read", base, source, auth.userId ?? "", enabled, "pcm"],
    queryFn: async ({ signal }) => gpTelemetrySchema.parse(await read("pcm-telemetry", signal)),
  });
  const governance = useQuery({
    ...options, queryKey: ["gp-relay-read", base, source, auth.userId ?? "", enabled, "governance"],
    queryFn: async ({ signal }) => gpGovernanceSchema.parse(await read("governance", signal)),
  });
  return {
    telemetry, governance, enabled,
    refresh: () => { if (enabled) { void telemetry.refetch(); void governance.refetch(); } },
  };
}
