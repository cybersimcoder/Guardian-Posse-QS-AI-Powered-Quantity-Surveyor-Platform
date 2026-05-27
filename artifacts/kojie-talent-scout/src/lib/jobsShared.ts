import type { CSSProperties } from "react";

// Locked palette tokens — same hex used across the Kojie products so the
// migrated Jobs UI keeps its visual continuity inside Talent Scout.
// Brand teal — toned down from the original neon mint (#00c8a0) to a
// slightly desaturated, demo-friendly tone that doesn't compete with text
// or pull the eye on every accent. Same hue family so all existing UI
// (pills, buttons, status indicators) stays cohesive.
export const teal = "#2da58a";
export const gold = "#d4a843";
// Page surfaces — slightly green-tinted near-black so the mood board reads
// as the same product family as atombeam-grid, with the card layer lifted
// just enough to separate from page bg under the lighter text.
// Lifted 2026-05-27 to track the global dark palette refresh in index.css:
// bg matches `--background` (204 22% 7% ≈ #0e1518) and card matches
// `--card` (206 17% 12% ≈ #1a2228) so the inline-styled in-app screens
// (Pipeline, Finder, Calls, MoodBoard) sit on the same surface ladder as
// the Tailwind-tokened screens instead of looking a shade muddier.
export const bg = "#0e1518";
export const card = "#1a2228";
export const border = "rgba(255,255,255,0.18)";
// Text contrast bumped: muted 0.55 → 0.72 → 0.78 for readable secondary
// copy against the lifted card surface; body stays at 0.97.
export const muted = "rgba(255,255,255,0.78)";
export const text = "rgba(255,255,255,0.97)";

// Bridge payload sent from public Jobs (Job Board) → auth-gated Lead Finder.
// Because the two pages now live behind different auth walls, we hand off
// via sessionStorage instead of in-memory React state.
export type LeadFinderPrefill = {
  companyName: string;
  domainHint: string;
  source: string;
  jobTitle?: string;
  ts: number;
};

export const FINDER_PREFILL_KEY = "ts_finder_prefill";

// Bridge payload sent from Lead Finder (or Job Board) → Mood Boards. Carries
// just enough to spin up a persistent brief without a second click — the
// consumer auto-fires POST /recruiting/mood-boards/generate if no board
// already exists for (ownerKey, lower(companyName)).
export type MoodBoardPrefill = {
  companyName: string;
  domain?: string;
  contactId?: number;        // optional pivot to the saved contact this came from
  source: string;            // "finder" | "job-board" | "manual"
  ts: number;
};

export const MOODBOARD_PREFILL_KEY = "ts_moodboard_prefill";

// Build a LinkedIn people-search deep-link for an Apollo-obfuscated row.
// We CANNOT claim to have found the person — Apollo Search redacts last
// names and never returns linkedin_url for discovery records. Honest
// fallback: hand the user a pre-filled LinkedIn search to confirm manually.
export function linkedInSearchUrl(firstName?: string, companyName?: string, title?: string): string {
  const parts = [firstName, companyName, title].map((p) => String(p || "").trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const q = encodeURIComponent(parts.join(" "));
  return `https://www.linkedin.com/search/results/people/?keywords=${q}&origin=GLOBAL_SEARCH_HEADER`;
}

// Best-effort domain guess from a job's boardToken / applyUrl.
export function guessDomainFromJob(job: any): string {
  const ats = /(greenhouse|lever|workable|smartrecruiters|ashbyhq|myworkdayjobs)\./i;
  if (job?.applyUrl) {
    try {
      const host = new URL(job.applyUrl).hostname.replace(/^www\./, "");
      if (host && !ats.test(host)) return host;
    } catch {}
  }
  const tok = String(job?.boardToken || "").trim().toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-(careers|jobs|hr|talent)$/i, "");
  if (tok) return `${tok}.com`;
  const name = String(job?.companyName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return name ? `${name}.com` : "";
}

export const inpStyle: CSSProperties = {
  padding: "8px 10px", borderRadius: 8, border: `1px solid ${border}`,
  background: bg, color: text, fontSize: 13, outline: "none",
};
export const selStyle: CSSProperties = { ...inpStyle, cursor: "pointer" };
export const btnPrimary: CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "8px 14px", borderRadius: 8,
  background: teal, color: "#001310", border: "none",
  fontWeight: 600, fontSize: 12.5, cursor: "pointer",
};
export const btnSecondary: CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "8px 14px", borderRadius: 8,
  background: "transparent", color: text, border: `1px solid ${border}`,
  fontWeight: 600, fontSize: 12.5, cursor: "pointer",
};

export function StatusPillProps(name: string, ok: boolean, openApi?: boolean) {
  return { name, ok, openApi };
}
