/**
 * regUpdateTracker.ts — Checks authoritative sources for regulation updates.
 *
 * Frameworks tracked and HOW:
 *  ┌─────────────────────────┬─────────────────────────────────────────────┐
 *  │ NIST SP 800-53 r5       │ NIST CPRT REST API (public, no key)        │
 *  │ NIST SP 800-171 r3      │ NIST CPRT REST API                         │
 *  │ NIST SP 800-82 r3       │ NIST CPRT REST API                         │
 *  │ NIST CSF 2.0            │ NIST CPRT REST API                         │
 *  │ NIST AI RMF 1.0         │ NIST CPRT REST API                         │
 *  │ ISO/IEC 27001:2022      │ ISO public page fingerprint (SHA-256 delta) │
 *  │ ISO/IEC 27002:2022      │ ISO public page fingerprint                 │
 *  │ FedRAMP                 │ FedRAMP updates page fingerprint            │
 *  │ CMMC 2.0                │ DoD CMMC page fingerprint                   │
 *  │ IEC 62443               │ ISO/IEC page fingerprint                    │
 *  │ NERC CIP                │ NERC standards page fingerprint             │
 *  └─────────────────────────┴─────────────────────────────────────────────┘
 *
 * "Fingerprint" means: fetch the page, SHA-256 hash a stable text region,
 * compare to stored hash — any delta is flagged for review. The first run
 * seeds the baseline; subsequent runs detect deltas.
 *
 * All checks are non-blocking, best-effort, with 10 s timeout.
 */

import * as crypto from "node:crypto";
import { pool } from "@workspace/db";

// ── Types ─────────────────────────────────────────────────────────────────────

export type ChangeType = "new_version" | "content_update" | "new_publication" | "baseline_set";

export interface RegUpdateEvent {
  id: number;
  frameworkId: string;
  frameworkName: string;
  detectedAt: Date;
  changeType: ChangeType;
  previousValue: string | null;
  currentValue: string;
  summary: string;
  url: string;
  notifiedAt: Date | null;
}

export interface FrameworkCheck {
  id: string;
  name: string;
  category: "NIST" | "ISO" | "FedRAMP" | "CMMC" | "IEC" | "NERC";
  checkFn: () => Promise<CheckResult>;
  url: string;
}

interface CheckResult {
  version: string;     // human-readable version / date string detected
  fingerprint: string; // SHA-256 hash used for delta comparison
  summary: string;     // one line describing what was found
  url: string;
}

// ── NIST CPRT API checker ─────────────────────────────────────────────────────
// Public REST API — https://csrc.nist.gov/CSRC/api/publications/search
// Returns JSON with publication metadata including lastUpdated date.

async function checkNistCprt(
  keyword: string,
  expectedId: string, // partial match on docIdentifier, e.g. "800-53"
  url: string,
): Promise<CheckResult> {
  const apiUrl =
    `https://csrc.nist.gov/CSRC/api/publications/search` +
    `?keywords=${encodeURIComponent(keyword)}&startIndex=0&count=10&sortBy=publishDate&sortDir=desc`;

  const res = await fetchWithTimeout(apiUrl, 10_000);
  if (!res.ok) throw new Error(`NIST API ${res.status}`);
  const data = (await res.json()) as any;

  const pubs: any[] = data?.response?.publications ?? [];
  const match = pubs.find((p: any) =>
    (p.docIdentifier ?? "").toLowerCase().includes(expectedId.toLowerCase()),
  );

  if (!match) throw new Error(`No publication matching '${expectedId}' found`);

  const version = `${match.docIdentifier ?? expectedId} — updated ${match.lastUpdated ?? match.publishDate ?? "unknown"}`;
  const fingerprint = sha256(`${match.docIdentifier}|${match.lastUpdated ?? match.publishDate}|${match.doi ?? ""}`);

  return {
    version,
    fingerprint,
    summary: `${match.title ?? expectedId} — last updated ${match.lastUpdated ?? match.publishDate ?? "unknown"}`,
    url: match.doi ?? url,
  };
}

// ── Page fingerprint checker ──────────────────────────────────────────────────
// Fetch a public page, extract a stable text region, and SHA-256 hash it.
// Suitable for ISO, FedRAMP, CMMC, NERC — sources without a JSON API.

async function checkPageFingerprint(
  pageUrl: string,
  extractFn: (body: string) => string, // extract the stable region to hash
  describeFn: (body: string) => string, // human-readable summary from body
): Promise<CheckResult> {
  const res = await fetchWithTimeout(pageUrl, 15_000);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${pageUrl}`);
  const body = await res.text();

  const region = extractFn(body).trim().slice(0, 4000);
  const fingerprint = sha256(region);
  const summary = describeFn(body);

  return {
    version: `fingerprint:${fingerprint.slice(0, 16)}`,
    fingerprint,
    summary,
    url: pageUrl,
  };
}

// ── Framework definitions ─────────────────────────────────────────────────────

export const TRACKED_FRAMEWORKS: FrameworkCheck[] = [
  // ── NIST ──────────────────────────────────────────────────────────────────
  {
    id: "nist-sp-800-53",
    name: "NIST SP 800-53 Rev. 5",
    category: "NIST",
    url: "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
    checkFn: () => checkNistCprt("SP 800-53", "800-53", "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final"),
  },
  {
    id: "nist-sp-800-171",
    name: "NIST SP 800-171 Rev. 3",
    category: "NIST",
    url: "https://csrc.nist.gov/publications/detail/sp/800-171/rev-3/final",
    checkFn: () => checkNistCprt("SP 800-171", "800-171", "https://csrc.nist.gov/publications/detail/sp/800-171/rev-3/final"),
  },
  {
    id: "nist-sp-800-82",
    name: "NIST SP 800-82 Rev. 3",
    category: "NIST",
    url: "https://csrc.nist.gov/publications/detail/sp/800-82/rev-3/final",
    checkFn: () => checkNistCprt("SP 800-82", "800-82", "https://csrc.nist.gov/publications/detail/sp/800-82/rev-3/final"),
  },
  {
    id: "nist-csf-20",
    name: "NIST Cybersecurity Framework 2.0",
    category: "NIST",
    url: "https://www.nist.gov/cyberframework",
    checkFn: () => checkNistCprt("Cybersecurity Framework", "CSWP 29", "https://www.nist.gov/cyberframework"),
  },
  {
    id: "nist-ai-rmf",
    name: "NIST AI Risk Management Framework 1.0",
    category: "NIST",
    url: "https://airc.nist.gov/Home",
    checkFn: () => checkNistCprt("AI Risk Management", "AI 100-1", "https://airc.nist.gov/Home"),
  },

  // ── ISO/IEC ───────────────────────────────────────────────────────────────
  {
    id: "iso-iec-27001-2022",
    name: "ISO/IEC 27001:2022",
    category: "ISO",
    url: "https://www.iso.org/standard/82875.html",
    checkFn: () =>
      checkPageFingerprint(
        "https://www.iso.org/standard/82875.html",
        (body) => {
          // Extract the "Status" + "Publication date" block — stable region that
          // changes when a new edition is published.
          const statusMatch = body.match(/(?:Published|Under review|Withdrawn).{0,500}?(?:Stage|Edition)/s);
          return statusMatch?.[0] ?? body.slice(5000, 9000);
        },
        (body) => {
          const stage = body.match(/(?:Published|Under review|Withdrawn)/)?.[0] ?? "Unknown";
          const date = body.match(/\d{4}-\d{2}/)?.[0] ?? "";
          return `ISO/IEC 27001:2022 — Status: ${stage}${date ? ` (${date})` : ""}`;
        },
      ),
  },
  {
    id: "iso-iec-27002-2022",
    name: "ISO/IEC 27002:2022",
    category: "ISO",
    url: "https://www.iso.org/standard/75652.html",
    checkFn: () =>
      checkPageFingerprint(
        "https://www.iso.org/standard/75652.html",
        (body) => {
          const statusMatch = body.match(/(?:Published|Under review|Withdrawn).{0,500}?(?:Stage|Edition)/s);
          return statusMatch?.[0] ?? body.slice(5000, 9000);
        },
        (body) => {
          const stage = body.match(/(?:Published|Under review|Withdrawn)/)?.[0] ?? "Unknown";
          const date = body.match(/\d{4}-\d{2}/)?.[0] ?? "";
          return `ISO/IEC 27002:2022 — Status: ${stage}${date ? ` (${date})` : ""}`;
        },
      ),
  },

  // ── FedRAMP ───────────────────────────────────────────────────────────────
  {
    id: "fedramp",
    name: "FedRAMP Program Updates",
    category: "FedRAMP",
    url: "https://www.fedramp.gov/updates/",
    checkFn: () =>
      checkPageFingerprint(
        "https://www.fedramp.gov/updates/",
        (body) => {
          // Latest 3 article titles/dates — changes when a new post is published
          const articles = [...body.matchAll(/<h\d[^>]*>(.{0,200}?)<\/h\d>/g)]
            .slice(0, 5)
            .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
            .join(" | ");
          return articles || body.slice(2000, 6000);
        },
        (body) => {
          const first = body.match(/<h[23][^>]*>([^<]{10,150})<\/h[23]>/)?.[1]?.trim() ?? "Latest updates";
          return `FedRAMP: most recent update — "${first.slice(0, 100)}"`;
        },
      ),
  },

  // ── CMMC ─────────────────────────────────────────────────────────────────
  {
    id: "cmmc-20",
    name: "CMMC 2.0 (DoD)",
    category: "CMMC",
    url: "https://dodcio.defense.gov/CMMC/",
    checkFn: () =>
      checkPageFingerprint(
        "https://dodcio.defense.gov/CMMC/",
        (body) => {
          // Look for version references or news section
          const versionMatch = body.match(/(?:Version|v)\s*\d+\.\d+[\s\S]{0,800}/i);
          return versionMatch?.[0] ?? body.slice(3000, 7000);
        },
        (body) => {
          const ver = body.match(/(?:Version|v)\s*(\d+\.\d+)/i)?.[0] ?? "CMMC 2.0";
          return `CMMC — ${ver} (DoD CMMC page)`;
        },
      ),
  },

  // ── IEC 62443 ────────────────────────────────────────────────────────────
  {
    id: "iec-62443",
    name: "IEC 62443 Series",
    category: "IEC",
    url: "https://www.iec.ch/searchpub/cur_fut_pub.htm?searchvalue=62443",
    checkFn: () =>
      checkPageFingerprint(
        "https://www.iec.ch/searchpub/cur_fut_pub.htm?searchvalue=62443",
        (body) => body.slice(1000, 6000),
        (_body) => "IEC 62443 — series publication listing checked",
      ),
  },

  // ── NERC CIP ─────────────────────────────────────────────────────────────
  {
    id: "nerc-cip",
    name: "NERC CIP Standards",
    category: "NERC",
    url: "https://www.nerc.com/pa/Stand/Pages/ReliabilityStandardsAll.aspx",
    checkFn: () =>
      checkPageFingerprint(
        "https://www.nerc.com/pa/Stand/Pages/ReliabilityStandardsAll.aspx",
        (body) => {
          // Stable table region listing CIP standards with dates
          const cipSection = body.match(/CIP-[\s\S]{0,3000}/)?.[0] ?? body.slice(2000, 6000);
          return cipSection;
        },
        (body) => {
          const cipCount = (body.match(/CIP-\d{3}/g) ?? []).length;
          return `NERC CIP — ${cipCount} CIP standard references on page`;
        },
      ),
  },
];

// ── Core run function ─────────────────────────────────────────────────────────

export interface CheckRunResult {
  frameworkId: string;
  frameworkName: string;
  status: "ok" | "updated" | "baseline_set" | "error";
  changeType?: ChangeType;
  summary: string;
  url: string;
  previousValue?: string;
  currentValue?: string;
  error?: string;
}

/**
 * Run checks for all (or a subset of) tracked frameworks.
 * Compares against DB-stored fingerprints; inserts reg_update_events on delta.
 * Returns a result summary array (never throws).
 */
export async function runRegChecks(frameworkIds?: string[]): Promise<CheckRunResult[]> {
  const targets = frameworkIds
    ? TRACKED_FRAMEWORKS.filter((f) => frameworkIds.includes(f.id))
    : TRACKED_FRAMEWORKS;

  const results: CheckRunResult[] = [];

  await Promise.allSettled(
    targets.map(async (fw) => {
      try {
        const result = await fw.checkFn();

        // Load stored state for this framework
        const stateRow = await pool.query<{
          last_fingerprint: string;
          last_version: string;
        }>(
          `SELECT last_fingerprint, last_version
           FROM reg_tracker_state
           WHERE framework_id = $1`,
          [fw.id],
        );

        const stored = stateRow.rows[0];

        if (!stored) {
          // First run — seed the baseline, emit a baseline_set event
          await pool.query(
            `INSERT INTO reg_tracker_state
               (framework_id, framework_name, last_fingerprint, last_version, last_checked_at, url)
             VALUES ($1, $2, $3, $4, NOW(), $5)
             ON CONFLICT (framework_id) DO UPDATE
               SET last_fingerprint = EXCLUDED.last_fingerprint,
                   last_version = EXCLUDED.last_version,
                   last_checked_at = NOW()`,
            [fw.id, fw.name, result.fingerprint, result.version, result.url],
          );
          await pool.query(
            `INSERT INTO reg_update_events
               (framework_id, framework_name, change_type, previous_value, current_value, summary, url)
             VALUES ($1, $2, $3, NULL, $4, $5, $6)`,
            [fw.id, fw.name, "baseline_set", result.version, result.summary, result.url],
          );
          results.push({
            frameworkId: fw.id,
            frameworkName: fw.name,
            status: "baseline_set",
            changeType: "baseline_set",
            summary: `Baseline recorded: ${result.version}`,
            url: result.url,
            currentValue: result.version,
          });
        } else if (stored.last_fingerprint !== result.fingerprint) {
          // Fingerprint changed — update stored state and log event
          const changeType: ChangeType =
            result.version !== stored.last_version ? "new_version" : "content_update";

          await pool.query(
            `UPDATE reg_tracker_state
             SET last_fingerprint = $2, last_version = $3, last_checked_at = NOW()
             WHERE framework_id = $1`,
            [fw.id, result.fingerprint, result.version],
          );
          await pool.query(
            `INSERT INTO reg_update_events
               (framework_id, framework_name, change_type, previous_value, current_value, summary, url)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              fw.id,
              fw.name,
              changeType,
              stored.last_version,
              result.version,
              result.summary,
              result.url,
            ],
          );
          results.push({
            frameworkId: fw.id,
            frameworkName: fw.name,
            status: "updated",
            changeType,
            summary: result.summary,
            url: result.url,
            previousValue: stored.last_version,
            currentValue: result.version,
          });
        } else {
          // No change
          await pool.query(
            `UPDATE reg_tracker_state SET last_checked_at = NOW() WHERE framework_id = $1`,
            [fw.id],
          );
          results.push({
            frameworkId: fw.id,
            frameworkName: fw.name,
            status: "ok",
            summary: `No change — ${result.version}`,
            url: result.url,
            currentValue: result.version,
          });
        }
      } catch (err) {
        results.push({
          frameworkId: fw.id,
          frameworkName: fw.name,
          status: "error",
          summary: `Check failed: ${(err as Error).message}`,
          url: fw.url,
          error: (err as Error).message,
        });
      }
    }),
  );

  return results;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "GuardianPosse-RegTracker/1.0 (+https://gpcybersecurity.com; compliance-monitoring-bot)",
        "Accept": "application/json, text/html",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

// ── Email digest builder ──────────────────────────────────────────────────────

export function buildDigestEmail(
  events: Array<{
    framework_name: string;
    change_type: string;
    previous_value: string | null;
    current_value: string;
    summary: string;
    url: string;
    detected_at: Date;
  }>,
  runResults: CheckRunResult[],
): { subject: string; text: string; html: string } {
  const updates = events.filter((e) => e.change_type !== "baseline_set");
  const date = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const hasUpdates = updates.length > 0;

  const subject = hasUpdates
    ? `⚡ GP Reg Tracker: ${updates.length} framework update(s) detected — ${date}`
    : `✅ GP Reg Tracker: All frameworks unchanged — ${date}`;

  const errored = runResults.filter((r) => r.status === "error");
  const ok      = runResults.filter((r) => r.status === "ok");
  const changed = runResults.filter((r) => r.status === "updated");

  const text = [
    `GUARDIAN POSSE™ — WEEKLY REGULATION UPDATE DIGEST`,
    `${date}`,
    ``,
    hasUpdates
      ? `⚡ ${updates.length} framework(s) detected a change this week:`
      : `✅ All ${ok.length} tracked frameworks are unchanged.`,
    ``,
    ...(updates.length > 0
      ? [
          `CHANGES DETECTED:`,
          ...updates.map((e) =>
            [
              `  • ${e.framework_name}`,
              `    Type: ${e.change_type}`,
              `    Was:  ${e.previous_value ?? "—"}`,
              `    Now:  ${e.current_value}`,
              `    Note: ${e.summary}`,
              `    Link: ${e.url}`,
            ].join("\n"),
          ),
          ``,
        ]
      : []),
    `CHECKED THIS WEEK (${runResults.length} frameworks):`,
    ...runResults.map(
      (r) =>
        `  ${r.status === "ok" ? "✓" : r.status === "updated" ? "⚡" : r.status === "error" ? "✗" : "◎"} ${r.frameworkName}${r.status === "error" ? ` [ERROR: ${r.error}]` : ""}`,
    ),
    ``,
    ...(errored.length > 0
      ? [
          `⚠ ${errored.length} source(s) could not be reached (network or format change):`,
          ...errored.map((r) => `  - ${r.frameworkName}: ${r.error}`),
          ``,
        ]
      : []),
    `Powered by Guardian Posse™ Regulation Update Tracker`,
    `Review all history: <platform>/reg-tracker`,
  ].join("\n");

  const html = `
<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body{font-family:'Inter',system-ui,sans-serif;background:#06192D;color:rgba(255,255,255,0.9);padding:32px;margin:0}
  h1{color:#10B981;font-size:18px;margin:0 0 4px}
  .date{color:rgba(255,255,255,0.5);font-size:12px;margin-bottom:24px}
  .section{margin-bottom:24px}
  .section-title{font-size:11px;font-weight:700;color:#10B981;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;font-family:'JetBrains Mono',monospace}
  .card{background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:14px 16px;margin-bottom:8px}
  .card.update{border-color:rgba(245,158,11,0.4);background:rgba(245,158,11,0.06)}
  .fw-name{font-weight:600;color:rgba(255,255,255,0.9);font-size:14px}
  .change-badge{display:inline-block;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:700;font-family:monospace;letter-spacing:0.05em;margin-left:8px}
  .new_version{background:rgba(245,158,11,0.2);color:#F59E0B;border:1px solid rgba(245,158,11,0.4)}
  .content_update{background:rgba(59,130,246,0.2);color:#60A5FA;border:1px solid rgba(59,130,246,0.4)}
  .detail{color:rgba(255,255,255,0.5);font-size:12px;margin-top:6px;font-family:monospace}
  .summary{color:rgba(255,255,255,0.7);font-size:13px;margin-top:4px}
  .row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px}
  .row:last-child{border-bottom:none}
  .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
  .dot.ok{background:#10B981}.dot.updated{background:#F59E0B}.dot.error{background:#EF4444}.dot.baseline_set{background:#6366F1}
  a{color:#10B981}
  .footer{margin-top:32px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:rgba(255,255,255,0.3);font-family:monospace}
</style></head><body>
<h1>🛡 Guardian Posse™ — Weekly Regulation Update Digest</h1>
<div class="date">${date}</div>

${
  updates.length > 0
    ? `<div class="section">
  <div class="section-title">⚡ Changes Detected This Week</div>
  ${updates
    .map(
      (e) => `
  <div class="card update">
    <div><span class="fw-name">${e.framework_name}</span>
      <span class="change-badge ${e.change_type}">${e.change_type.replace("_", " ").toUpperCase()}</span>
    </div>
    <div class="summary">${e.summary}</div>
    <div class="detail">Was: ${e.previous_value ?? "—"}<br>Now: ${e.current_value}</div>
    <div style="margin-top:8px"><a href="${e.url}" style="font-size:12px">${e.url}</a></div>
  </div>`,
    )
    .join("")}
</div>`
    : `<div class="section">
  <div class="section-title">All Frameworks Unchanged</div>
  <div class="card" style="color:rgba(255,255,255,0.6);font-size:13px">
    ✅ ${ok.length} tracked frameworks checked — no changes detected this week.
  </div>
</div>`
}

<div class="section">
  <div class="section-title">Full Check Results (${runResults.length} frameworks)</div>
  <div class="card">
    ${runResults
      .map(
        (r) =>
          `<div class="row">
            <div class="dot ${r.status}"></div>
            <div style="flex:1">${r.frameworkName}</div>
            <div style="color:rgba(255,255,255,0.4);font-size:11px;font-family:monospace">${
              r.status === "error" ? `ERROR: ${r.error?.slice(0, 60)}` : r.status.toUpperCase()
            }</div>
          </div>`,
      )
      .join("")}
  </div>
</div>

<div class="footer">
  Guardian Posse™ Regulation Update Tracker · Automated weekly digest<br>
  ${TRACKED_FRAMEWORKS.length} frameworks monitored: NIST · ISO/IEC · FedRAMP · CMMC · IEC · NERC
</div>
</body></html>`.trim();

  return { subject, text, html };
}
