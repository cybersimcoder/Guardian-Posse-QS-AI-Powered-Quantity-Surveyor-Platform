export interface MeetingIcePolicy {
  profile: "local-only" | "on-prem" | "self-hosted-turn";
  iceServers: RTCIceServer[];
  iceTransportPolicy: RTCIceTransportPolicy;
  expiresAt?: number;
}

/** Reconstruct only allowed fields. Missing/old-server policy must fail closed. */
export function parseMeetingIcePolicy(value: unknown): MeetingIcePolicy {
  const fail = () => new Error("Call network policy is unavailable. Ask the Hub operator to check the ICE configuration, then return to preview and rejoin.");
  if (!value || typeof value !== "object") throw fail();
  const p = value as Record<string, unknown>;
  if ((p.profile === "local-only" || p.profile === "on-prem") &&
      p.iceTransportPolicy === "all" && Array.isArray(p.iceServers) && !p.iceServers.length) {
    return { profile: p.profile, iceTransportPolicy: "all", iceServers: [] };
  }
  if (p.profile !== "self-hosted-turn" || p.iceTransportPolicy !== "relay" ||
      typeof p.expiresAt !== "number" || !Number.isFinite(p.expiresAt) ||
      p.expiresAt * 1000 <= Date.now() || !Array.isArray(p.iceServers) ||
      p.iceServers.length !== 1) throw fail();
  const s = p.iceServers[0];
  if (!s || !Array.isArray(s.urls) || !s.urls.length || s.urls.length > 6 ||
      !s.urls.every((u: unknown) => typeof u === "string" && u.length < 256 &&
        /^turns?:[a-zA-Z0-9.-]+:\d{1,5}\?transport=(udp|tcp)$/.test(u) &&
        Number(u.split("?")[0].split(":").at(-1)) >= 1 &&
        Number(u.split("?")[0].split(":").at(-1)) <= 65535 &&
        (!u.startsWith("turns:") || u.endsWith("transport=tcp"))) ||
      !s.urls.some((u: string) => u.startsWith("turns:") && u.endsWith("transport=tcp")) ||
      typeof s.username !== "string" || !s.username || s.username.length > 256 ||
      typeof s.credential !== "string" || !s.credential || s.credential.length > 256) throw fail();
  return { profile: p.profile, iceTransportPolicy: "relay", expiresAt: p.expiresAt,
    iceServers: [{ urls: [...s.urls], username: s.username, credential: s.credential }] };
}

export function icePolicyDescription(profile?: MeetingIcePolicy["profile"]) {
  if (profile === "self-hosted-turn") return "Operator-configured self-hosted TURN; relay-only routing. Configuration is not proof of cross-network qualification.";
  if (profile === "local-only" || profile === "on-prem") return "Local/on-prem ICE only; no STUN or TURN provider is configured. Separate-network calls may not connect.";
  return "Waiting for the Hub's network policy. No public ICE provider is used by default.";
}

export function iceRecovery(profile?: MeetingIcePolicy["profile"]) {
  return profile === "self-hosted-turn"
    ? "Return to preview and rejoin for fresh relay credentials. Ask the operator to check TURN reachability, TLS certificate and TCP/TLS firewall rules. Do not disable your firewall."
    : "Return to preview and rejoin on an approved reachable network, or ask the operator to configure the approved self-hosted TURN relay. Do not disable your firewall.";
}
