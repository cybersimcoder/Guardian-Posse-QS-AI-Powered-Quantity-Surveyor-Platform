/** Cloud device reporting identity; not a redirect, auth domain, or LAN override. */
export const PRIMARY_REPORTING_ORIGIN = "https://guardianposse.com";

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
  return parsed.pathname === "/" && !parsed.search && !parsed.hash &&
    !parsed.username && !parsed.password && CLOUD_REPORTING_ALIASES.has(parsed.origin)
    ? PRIMARY_REPORTING_ORIGIN
    : base;
}
