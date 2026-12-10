import { createHmac } from "node:crypto";

/** Signaling-only configuration; never log this object or the source environment. */
export interface MeetingIcePolicy {
  profile: "local-only" | "on-prem" | "self-hosted-turn";
  iceServers: { urls: string[]; username?: string; credential?: string }[];
  iceTransportPolicy: "all" | "relay";
  expiresAt?: number;
}

const invalid = () => new Error("Meeting ICE policy is unavailable");

export function meetingIcePolicy(
  participantId: string,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): MeetingIcePolicy {
  const profile = env.MEETING_ICE_PROFILE ?? "local-only";
  if (profile === "local-only" || profile === "on-prem") {
    // Deliberately ignore leftover relay settings in these profiles.
    return { profile, iceServers: [], iceTransportPolicy: "all" };
  }
  if (profile !== "self-hosted-turn" || env.ENCLAVE_OFFLINE === "1") throw invalid();
  // An explicit operator change record is required, not inferred from topology.
  if (!env.MEETING_TURN_APPROVAL_ID?.trim() || !env.MEETING_TURN_SHARED_SECRET ||
      env.MEETING_TURN_SHARED_SECRET.length < 32) throw invalid();
  let urls: unknown;
  try { urls = JSON.parse(env.MEETING_TURN_URLS ?? ""); } catch { throw invalid(); }
  if (!Array.isArray(urls) || !urls.length || urls.length > 6 ||
      !urls.every(u => typeof u === "string" && u.length < 256 &&
        /^turns?:[a-zA-Z0-9.-]+:\d{1,5}\?transport=(udp|tcp)$/.test(u) &&
        Number(u.split("?")[0].split(":").at(-1)) >= 1 &&
        Number(u.split("?")[0].split(":").at(-1)) <= 65535 &&
        (!u.startsWith("turns:") || u.endsWith("transport=tcp"))) ||
      !urls.some(u => u.startsWith("turns:") && u.endsWith("transport=tcp"))) throw invalid();
  const expiresAt = Math.floor(now / 1000) + 900;
  // coturn REST authentication: only this short-lived password leaves the API.
  const username = `${expiresAt}:${participantId}`;
  const credential = createHmac("sha1", env.MEETING_TURN_SHARED_SECRET).update(username).digest("base64");
  return {
    profile, iceServers: [{ urls, username, credential }],
    iceTransportPolicy: "relay", expiresAt,
  };
}
