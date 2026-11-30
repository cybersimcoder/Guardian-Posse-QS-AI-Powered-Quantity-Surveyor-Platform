import { useGpAuthState } from "@/lib/gp-auth";
// Cache keys include the verified subject so one signed-in identity never reads another's cache.
export function useCandidateIdentity() {
  const a = useGpAuthState();
  return { ready: a.status === "ready", scope: a.subject ?? (a.token ? `token:${a.token.slice(-16)}` : "local") };
}
