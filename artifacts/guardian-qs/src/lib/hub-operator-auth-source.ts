/**
 * Cache partition only, never an identity/authorization assertion.
 * Older native Hub providers do not expose authSource. Keep their existing
 * verified token flow rather than replacing the provider or guessing by email.
 */
export function operatorAuthSource(auth: unknown): "clerk" | "platform" | "unknown" {
  if (!auth || typeof auth !== "object" || !("authSource" in auth)) return "unknown";
  return auth.authSource === "clerk" || auth.authSource === "platform"
    ? auth.authSource : "unknown";
}