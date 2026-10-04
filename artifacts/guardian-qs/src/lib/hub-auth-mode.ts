/** A native build must not select hosted identity merely because a key is present. */
export function resolveHubAuth(mode: string | undefined, key: string | undefined) {
  const selected = mode?.trim() || "auto";
  if (!["auto", "local", "clerk"].includes(selected)) {
    return { local: false, error: "Invalid login configuration. Select local or clerk authentication." };
  }
  if (selected === "clerk" && !key) {
    return { local: false, error: "Cloud login is not configured. Ask the application administrator to restore Clerk configuration." };
  }
  return { local: selected === "local" || (selected === "auto" && !key), error: null };
}

export const hubAuth = resolveHubAuth(import.meta.env.VITE_GP_AUTH_MODE, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);