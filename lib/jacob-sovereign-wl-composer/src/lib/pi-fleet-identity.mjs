// Presentation invalidation only. Never decode a browser token to establish
// identity or authority: Clerk cookies and local credentials are server-verified.
export function fleetScopeKey(kind, subject, workspace, source, loaded) {
  return JSON.stringify([kind, subject, workspace, source, loaded]);
}
