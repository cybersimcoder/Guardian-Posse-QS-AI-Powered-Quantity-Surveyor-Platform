/**
 * Single source of truth for admin emails across all kojie.works apps.
 * Add/remove emails HERE ONLY — consumers import this constant.
 *
 * Permission tiers:
 *   SUPER_ADMINS — Platform owners. Elevated governance receipt signing,
 *                  cross-vertical delegation, field-server control.
 *                  GP-#1139 (NSAD — Nucleus Super Admin Delegation)
 *   ADMIN_EMAILS — Full admin team. OTP gate, project management, AI tools.
 *
 * Consumers (must import, never redeclare):
 *   - api-server: middleware/security, routes/auth, routes/stripe, routes/worldsocial
 *   - guardian-qs: PaywallGate, Sidebar, admin, command-log, community
 *   - kojie-tools: DownloadGate
 */

// ── Super Admin Tier (GP-#1139 NSAD) ─────────────────────────────────────────
// Platform founders with elevated permission authority.
export const SUPER_ADMINS: readonly string[] = Object.freeze([
  "kojie@guardianposse.com",  // James "Kojie" Collins — Platform Super Admin
  "kojie@kojie.works",
  "cpweaeo@gmail.com",        // Chris — co-founder, field operations super-admin
]);

const SUPER_ADMIN_SET = new Set(SUPER_ADMINS.map((e) => e.toLowerCase()));

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return SUPER_ADMIN_SET.has(email.trim().toLowerCase());
}

// ── Admin Tier ────────────────────────────────────────────────────────────────
export const ADMIN_EMAILS: readonly string[] = Object.freeze([
  // ── Guardian Posse team (@guardianposse.com) ───────────────────────────────
  "kojie@guardianposse.com",
  "greg@guardianposse.com",
  "travis@guardianposse.com",
  "jeremy@guardianposse.com",
  // ── Existing admins ────────────────────────────────────────────────────────
  "cpweaeo@gmail.com",
  "racollins@nls.solutions",
  "kojie@kojie.works",
  "jason.brown@brownfederalservices.com",
  "casey.williams@brownfederalservices.com",
  "aimee.nichols@brownfederalservices.com",
  "shane.price@brownfederalservices.com",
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
  "jubal.collins@gmail.com",
  // ── Power users ────────────────────────────────────────────────────────────
  "teeple9@yahoo.com",
]);

const ADMIN_SET = new Set(ADMIN_EMAILS.map((e) => e.toLowerCase()));

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_SET.has(email.trim().toLowerCase());
}
