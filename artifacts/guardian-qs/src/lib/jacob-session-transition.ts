export function jacobSessionTransition(
  previous: string | undefined,
  lastVerified: string | null,
  userId: string | null,
  sessionId: string | null,
) {
  const key = JSON.stringify([userId, sessionId]);
  const verified = !!userId && !!sessionId;
  return {
    key,
    clearCaches: previous !== undefined && previous !== key,
    // A transient null session can occur before Clerk finishes revocation.
    // Keep the last admitted identity, but never abort sign-out with navigation.
    reload: verified && lastVerified !== null && lastVerified !== key,
    lastVerified: verified ? key : lastVerified,
  };
}
