import { useSyncExternalStore } from "react";
import { getGpSessionToken, subscribeGpAuth } from "@/lib/gp-auth";

/** Read the one canonical API-session token; exchange ownership stays in App. */
export function useGpToken(): string | null {
  return useSyncExternalStore(subscribeGpAuth, getGpSessionToken, () => null);
}
