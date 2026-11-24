/** Preferred cloud reporting base for newly generated operator scripts only. */
export const PRIMARY_REPORTING_ORIGIN = "https://guardianposse.com";
export function preferredCloudReportingBase(base: string): string {
  const url = new URL(base);
  const aliases = ["guardianposse.com", "www.guardianposse.com", "kojie.works",
    "www.kojie.works", "kojieai.com", "www.kojieai.com"];
  return url.protocol === "https:" && !url.port && url.pathname === "/" &&
    !url.username && !url.password && !url.search && !url.hash && aliases.includes(url.hostname)
    ? PRIMARY_REPORTING_ORIGIN : base;
}
