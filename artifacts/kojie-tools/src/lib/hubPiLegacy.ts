const PI_TOOLS = new Set([
  "/pentest-pi", "/pentest-hub", "/pi-enclave", "/pi-calculator-bridge",
  "/pcap-analyzer", "/sovereign-pi-demo", "/guardian-qs/sovereign-pi-demo",
]);

/** Only the legacy artifact can redirect; root Hub paths never match. */
export function legacyPiDestination(pathname: string, base: string): string | null {
  const prefix = base.replace(/\/$/, "");
  if (!prefix || !pathname.startsWith(`${prefix}/`)) return null;
  const local = pathname.slice(prefix.length).replace(/\/+$/, "");
  if (!PI_TOOLS.has(local)) return null;
  return local === "/guardian-qs/sovereign-pi-demo" ? "/sovereign-pi-demo" : local;
}
