import { isAdminEmail } from "@workspace/admin-emails";

interface NavigationIdentity {
  authSource?: "clerk" | "platform";
  userEmail: string;
  userId?: string;
  isLoaded: boolean;
  isSignedIn: boolean;
  apiSessionStatus: "loading" | "ready" | "error";
  localHub?: {
    loaded: boolean;
    error: string | null;
    user: { id: string; role: string } | null;
  };
}

/** Only the server-verified local session can supply a native navigation role. */
export function verifiedLocalNavigationRole(auth: NavigationIdentity): string | null {
  const session = auth.localHub;
  const user = session?.user;
  if (auth.authSource !== "platform" || !auth.isLoaded || !auth.isSignedIn ||
      auth.apiSessionStatus !== "ready" || !session?.loaded || session.error ||
      !user?.id || auth.userId !== user.id ||
      !["viewer", "operator", "admin", "superAdmin"].includes(user.role)) return null;
  return user.role;
}

/** Navigation visibility only; every destination retains its own authorization. */
export function canSeeCommandMenu(auth: NavigationIdentity, nativeMode: boolean): boolean {
  if (nativeMode || auth.authSource === "platform") {
    const role = verifiedLocalNavigationRole(auth);
    return role === "admin" || role === "superAdmin";
  }
  // Preserve the existing hosted policy; a local role cannot grant cloud access.
  return auth.isLoaded && auth.isSignedIn && auth.apiSessionStatus === "ready" &&
    isAdminEmail(auth.userEmail);
}
