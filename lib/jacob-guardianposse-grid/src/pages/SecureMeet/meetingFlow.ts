/** Navigation and local preferences only: none of these values grant identity or CUI authority. */
import { isPrivateMeeting, meetingWorkspace } from "./privateMeetingApi";
export function newMeetingCode(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID is secure-context-only in some browsers; getRandomValues also
  // supports LAN entry pages. Preserve cryptographic entropy, never Math.random.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64; bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function parseMeetingCode(input: string): string | null {
  let code = input.trim();
  if (/^https?:\/\//i.test(code)) {
    try {
      const url = new URL(code);
      if (url.origin !== window.location.origin || url.hash) return null;
      const match = url.pathname.match(/\/secure-meet\/(?:prejoin|room)\/([^/]+)\/?$/);
      if (!match) return null;
      code = decodeURIComponent(match[1]);
      if (url.search && (!isPrivateMeeting(code) || !meetingWorkspace(input) ||
        [...url.searchParams.keys()].some(k => k !== "workspace") || url.searchParams.getAll("workspace").length !== 1)) return null;
    } catch { return null; }
  }
  return /^[a-z0-9][a-z0-9-]{6,126}[a-z0-9]$/i.test(code) ? code.toLowerCase() : null;
}
export function meetingLocalPath(id: string, phase: "prejoin" | "room", workspace = meetingWorkspace()): string {
  if (parseMeetingCode(id) !== id) throw new Error("Invalid meeting code");
  return `/secure-meet/${phase}/${id}${isPrivateMeeting(id) && workspace ? `?workspace=${encodeURIComponent(workspace)}` : ""}`;
}
export function meetingJoinLink(id: string): string {
  const marker = "/guardianposse-grid/";
  const position = window.location.pathname.indexOf(marker);
  const base = position >= 0
    ? window.location.pathname.slice(0, position + marker.length)
    : import.meta.env.BASE_URL.replace(/\/?$/, "/");
  return new URL(`${base}${meetingLocalPath(id, "prejoin").replace(/^\//, "")}`, window.location.origin).href;
}
export function meetingCalendar(id: string, link: string, attendees: string[] = []) {
  const start = new Date(Date.now() + 30 * 60_000), end = new Date(start.getTime() + 60 * 60_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const text = "Jacob video meeting";
  const description = "Non-CUI link-access meeting. Browser WebRTC; participant identity and post-quantum media protection are not verified.";
  const safeAttendees = attendees.filter(a => /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(a)).slice(0, 20);
  // Code and link are generated from validated identifiers, never arbitrary ICS content.
  const safeLink = meetingJoinLink(id);
  if (link !== safeLink) throw new Error("Unexpected meeting link");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Guardian Posse//Jacob//EN", "BEGIN:VEVENT",
    `UID:${id}@jacob`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${text}`, `DESCRIPTION:${description}`, `URL:${safeLink}`,
    ...safeAttendees.map(a => `ATTENDEE:mailto:${a}`), "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  return { ics,
    googleUrl: `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text, details: `${description}\n${safeLink}`, dates: `${fmt(start)}/${fmt(end)}`, location: safeLink })}`,
    outlookUrl: `https://outlook.live.com/calendar/0/deeplink/compose?${new URLSearchParams({ subject: text, body: `${description}\n${safeLink}`, startdt: start.toISOString(), enddt: end.toISOString(), path: "/calendar/action/compose", rru: "addevent" })}` };
}
export interface MeetingPreferences { mic: boolean; cam: boolean; name: string }
const prefKey = (id: string) => `jacob-meet-devices:${id}`;
export function saveMeetingPreferences(id: string, prefs: MeetingPreferences) {
  sessionStorage.setItem(prefKey(id), JSON.stringify({ ...prefs, name: prefs.name.trim().slice(0, 80) || "You", savedAt: Date.now() }));
}
export function readMeetingPreferences(id: string): MeetingPreferences | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(prefKey(id)) || "null");
    if (!p || typeof p.mic !== "boolean" || typeof p.cam !== "boolean" || typeof p.name !== "string" ||
      !Number.isFinite(p.savedAt) || p.savedAt > Date.now() || Date.now() - p.savedAt > 30 * 60_000) return null;
    return { mic: p.mic, cam: p.cam, name: p.name.trim().slice(0, 80) || "You" };
  } catch { return null; }
}
export function clearMeetingPreferences(id: string) { sessionStorage.removeItem(prefKey(id)); }
