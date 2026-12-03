/** Preferred cloud reporting base for newly generated operator scripts only. */
export const PRIMARY_REPORTING_ORIGIN = "https://guardianposse.com";
/** Jacob's receiver is separately approved; approval does not share custody. */
export const JACOB_REPORTING_ORIGIN = "https://gpjacob.com";
export const APPROVED_PI_REPORTING_ORIGINS = [
  PRIMARY_REPORTING_ORIGIN, JACOB_REPORTING_ORIGIN, "https://kojie.works", "https://kojieai.com",
] as const;
export function preferredCloudReportingBase(base: string): string {
  const url = new URL(base);
  if (url.origin === JACOB_REPORTING_ORIGIN && url.pathname === "/" &&
      !url.username && !url.password && !url.search && !url.hash) return JACOB_REPORTING_ORIGIN;
  const aliases = ["guardianposse.com", "www.guardianposse.com", "kojie.works",
    "www.kojie.works", "kojieai.com", "www.kojieai.com"];
  return url.protocol === "https:" && !url.port && url.pathname === "/" &&
    !url.username && !url.password && !url.search && !url.hash && aliases.includes(url.hostname)
    ? PRIMARY_REPORTING_ORIGIN : base;
}
