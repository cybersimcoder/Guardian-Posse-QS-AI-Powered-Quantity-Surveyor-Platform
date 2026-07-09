/**
 * Single source of truth for admin emails across all kojie.works apps.
 * Add/remove emails HERE ONLY — consumers import this constant.
 *
 * Consumers (must import, never redeclare):
 *   - api-server: middleware/security, routes/auth, routes/stripe, routes/worldsocial
 *   - guardian-qs: PaywallGate, Sidebar, admin, command-log, community
 *   - kojie-tools: DownloadGate
 */
export const ADMIN_EMAILS: readonly string[] = Object.freeze([
  // ── Guardian Posse team (@guardianposse.com) ───────────────────────────────
  "kojie@guardianposse.com",
  "chris@guardianposse.com",
  "christopher@guardianposse.com",
  "greg@guardianposse.com",
  "travis@guardianposse.com",
  "jeremy@guardianposse.com",
  // ── Existing admins ────────────────────────────────────────────────────────
  "racollins@nls.solutions",
  "kojie@kojie.works",
  "cpweaeo@gmail.com",
  "stephens.christopher@gmail.com",
  "jason.brown@brownfederalservices.com",
  "casey.williams@brownfederalservices.com",
  "aimee.nichols@brownfederalservices.com",
  "bwright@consiliumpm.com",
  "matt.teeple@ports.pppo.gov",
  "travisataylor36@gmail.com",
  "arnie@energration.com",
  "lou@energration.com",
  "vhsimple@gmail.com",
  "evan@vimanasearch.com",
  "ivan@virtuocfo.com",
  "melanielgrayson@gmail.com",
  "jubal.collins@yahoo.com",
]);

const ADMIN_SET = new Set(ADMIN_EMAILS.map((e) => e.toLowerCase()));

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_SET.has(email.trim().toLowerCase());
}
