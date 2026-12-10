/** Cloud device reporting identity; not a redirect, auth domain, or LAN override. */
export const PRIMARY_REPORTING_ORIGIN = "https://guardianposse.com";
export const JACOB_REPORTING_ORIGIN = "https://gpjacob.com";
export const APPROVED_PI_REPORTING_ORIGINS = [
  PRIMARY_REPORTING_ORIGIN, JACOB_REPORTING_ORIGIN, "https://kojie.works", "https://kojieai.com",
] as const;

const CLOUD_REPORTING_ALIASES = new Set([
  PRIMARY_REPORTING_ORIGIN, "https://www.guardianposse.com",
  "https://kojie.works", "https://www.kojie.works",
  "https://kojieai.com", "https://www.kojieai.com",
]);

/**
 * Normalize only our verified cloud aliases at their root API mount.
 * Customer hosts, native listeners, preview paths and explicit overrides are
 * not a cloud migration and must remain unchanged.
 */
export function preferredCloudReportingBase(base: string): string {
  const parsed = new URL(base);
  if (parsed.origin === JACOB_REPORTING_ORIGIN && parsed.pathname === "/" &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash) return JACOB_REPORTING_ORIGIN;
  return parsed.pathname === "/" && !parsed.search && !parsed.hash &&
    !parsed.username && !parsed.password && CLOUD_REPORTING_ALIASES.has(parsed.origin)
    ? PRIMARY_REPORTING_ORIGIN
    : base;
}
