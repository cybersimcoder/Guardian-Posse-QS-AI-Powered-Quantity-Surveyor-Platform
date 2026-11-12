import type { LocalHubSession } from "./localHubSession";

type CaptureIdentity = {
  authSource?: "platform" | "clerk"; isSignedIn: boolean; userId?: string;
  localHub?: Pick<LocalHubSession, "loaded" | "user" | "error">;
};
/** Compatibility for older native providers, never an upgrade of hosted identity. */
export function hasNucleusLocalSession(auth: CaptureIdentity, explicitLocalMode: boolean): boolean {
  if (!auth.isSignedIn || !auth.userId || auth.authSource === "clerk") return false;
  if (auth.authSource === "platform") return true;
  return explicitLocalMode && auth.localHub?.loaded === true && !auth.localHub.error &&
    auth.localHub.user?.id === auth.userId;
}
