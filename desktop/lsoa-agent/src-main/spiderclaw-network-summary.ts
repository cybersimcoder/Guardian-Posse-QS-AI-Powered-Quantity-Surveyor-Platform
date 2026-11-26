import { createHash } from "node:crypto";

const exact = (v: any, keys: string[]) => v && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const hex = (s: unknown) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const time = (v: unknown) => typeof v === "string" ? Date.parse(v) : NaN;
const gaps = ["Source signature not provided.",
  "No reachability, attack-prevention, Pi identity, or physical hardware acceptance established.",
  "PCM acceptance not established; no device-change authority."];

export function checkNetworkOffer(offered: any, id: string, digest: string, recipient: string, scope: string, now: number) {
  const p = offered?.payload, s = p?.summary, f = s?.findings;
  if (offered?.status !== "offered-not-acknowledged" || offered.payloadDigest !== digest ||
      createHash("sha256").update(JSON.stringify(p) ?? "").digest("hex") !== digest ||
      !exact(p, ["schema", "handoffId", "workspaceScope", "recipientFingerprint", "approvalId", "expiresAt", "authority", "summary"]) ||
      p.schema !== "spiderclaw-jacob-network-summary/1" || p.handoffId !== id ||
      !hex(scope) || p.workspaceScope !== scope || p.recipientFingerprint !== recipient ||
      !/^[0-9a-f-]{36}$/.test(p.approvalId) || p.authority !== "advisory-only" ||
      !exact(s, ["source", "hubId", "deviceScope", "recordId", "sourceDigest", "observedAt", "freshUntil", "verification", "findings", "gaps"]) ||
      s.source !== "local-hub-retained-network-observation" || !/^[A-Za-z0-9._:-]{1,128}$/.test(s.hubId) ||
      s.deviceScope !== "Hub host only; no Pi identity or whole-network verification" ||
      !/^[0-9a-f-]{36}$/.test(s.recordId) || !hex(s.sourceDigest) ||
      !(time(s.observedAt) <= now && time(s.freshUntil) > now) ||
      time(s.freshUntil) !== time(s.observedAt) + 120_000 || p.expiresAt !== s.freshUntil ||
      s.verification !== "retained-bytes-verified; source-unsigned" ||
      !exact(f, ["defaultRoute", "defaultInterface", "wiredInterfacesObserved"]) ||
      !["observed", "unavailable"].includes(f.defaultRoute) ||
      !(f.defaultRoute === "unavailable" ? f.defaultInterface === null : typeof f.defaultInterface === "string" && /^[A-Za-z0-9._:-]{1,32}$/.test(f.defaultInterface)) ||
      !(f.wiredInterfacesObserved === null || Number.isInteger(f.wiredInterfacesObserved) && f.wiredInterfacesObserved >= 0 && f.wiredInterfacesObserved <= 8) ||
      JSON.stringify(s.gaps) !== JSON.stringify(gaps)) throw new Error("Network approval, recipient, workspace, shape or freshness invalid.");
  return p;
}

export function localNetworkApi(base: string) {
  const url = new URL(base);
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname) ||
      url.username || url.password || url.search || url.hash || !/^\/api\/?$/.test(url.pathname))
    throw new Error("Network reports require the existing loopback HTTP Hub /api endpoint; no remote or cloud fallback.");
  return url.toString().replace(/\/$/, "");
}
