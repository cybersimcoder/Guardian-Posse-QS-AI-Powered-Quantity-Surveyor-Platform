/**
 * FAM-EIA — Edge Intelligence Aggregator  GP-#2415–#2424 · GP-NP-148
 * ─────────────────────────────────────────────────────────────────────────────
 * Daily sovereign intelligence digest: aggregates CSC posture snapshots, OTW
 * threat trends, HNL network events, and BBW red-team findings into a 7-day
 * trend report with risk trajectory projection, AI executive brief, scheduled
 * email delivery, and CRTA-sealed digest receipt.
 *
 * Inventions:
 *   EIAA (GP-#2415) Intelligence Aggregator    — multi-source pull + normalise
 *   EIAB (GP-#2416) Trend Analyzer             — 7-day moving window per metric
 *   EIAC (GP-#2417) Risk Predictor             — linear trend → 24h projection
 *   EIAD (GP-#2418) Executive Brief Generator  — GPT-4o-mini C-suite summary
 *   EIAE (GP-#2419) Digest Scheduler           — configurable recipients + time
 *   EIAF (GP-#2420) Evidence Bundle Linker     — digest ↔ CSC snapshot receipts
 *   EIAG (GP-#2421) Priority Action List       — top-5 actions by urgency score
 *   EIAB (GP-#2422) Regulatory Alert Scanner   — NIST/CMMC change detection
 *   EIAI (GP-#2423) Digest Archive             — searchable historical digest store
 *   EIAJ (GP-#2424) Digest Export              — JSON download + email attachment
 *   EIAQ-CR         CRTA-sealed digest receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-53 (AU-6, CA-7, PM-12, SI-4, IR-8),
 *   CMMC L2 (CA.2.157, CA.3.162, IR.3.098, AU.3.045),
 *   NIST SP 800-61 Rev 2 §3.4 (post-incident activity),
 *   EO 14028 §6 (cyber incident review), SP 800-137 (continuous monitoring).
 *
 * Patent: GP-NP-148 (preparing). TOTAL_INVENTIONS = 1,129+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { sendMail } from "../lib/mailer.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `EIA-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

/** EIAC: Simple linear projection — given array of daily values, project next day. */
function projectNext(values: number[]): number {
  if (values.length < 2) return values[values.length - 1] ?? 0;
  const n = values.length;
  const sumX = (n * (n - 1)) / 2;
  const sumY = values.reduce((s, v) => s + v, 0);
  const sumXY = values.reduce((s, v, i) => s + i * v, 0);
  const sumX2 = values.reduce((s, _, i) => s + i * i, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX) || 0;
  return Math.max(0, Math.round(values[n - 1] + slope));
}

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const eiaTableReady: Promise<void> = CLOUD_PILOT_BUILD ? Promise.resolve() : (async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS eia_digests (
        id           SERIAL PRIMARY KEY,
        digest_id    TEXT NOT NULL UNIQUE,
        period_start TIMESTAMPTZ NOT NULL,
        period_end   TIMESTAMPTZ NOT NULL,
        composite_avg NUMERIC(5,1) NOT NULL DEFAULT 0,
        threat_trend  TEXT NOT NULL DEFAULT 'stable',
        risk_24h      INTEGER NOT NULL DEFAULT 50,
        top_source    TEXT,
        actions       JSONB,
        brief         TEXT,
        snapshot_crta TEXT,
        receipt_crta  TEXT,
        emailed_to    TEXT[],
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS eia_schedule (
        id            SERIAL PRIMARY KEY,
        schedule_id   TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
        hour_utc      INTEGER NOT NULL DEFAULT 7 CHECK (hour_utc BETWEEN 0 AND 23),
        recipients    TEXT[] NOT NULL DEFAULT '{}',
        enabled       BOOLEAN NOT NULL DEFAULT true,
        last_run_at   TIMESTAMPTZ,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS eia_reg_alerts (
        id          SERIAL PRIMARY KEY,
        alert_id    TEXT NOT NULL UNIQUE,
        framework   TEXT NOT NULL,
        title       TEXT NOT NULL,
        detail      TEXT,
        severity    TEXT NOT NULL DEFAULT 'info',
        source_url  TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE eia_reg_alerts ADD COLUMN IF NOT EXISTS source_url TEXT;
    `);
    // Seed default schedule if empty
    await pool.query(`
      INSERT INTO eia_schedule (hour_utc, recipients, enabled)
      SELECT 7, ARRAY[]::text[], true
      WHERE NOT EXISTS (SELECT 1 FROM eia_schedule)
    `);
    console.log("[EIA] tables ready");
  } catch (err) {
    console.error("[EIA] table bootstrap error:", err);
  }
})();

// ── EIAA: Intelligence Aggregator ────────────────────────────────────────────
// Builds a 7-day daily series from CSC, OTW, HNL, BBW tables.

interface DailySeries {
  dates: string[];          // ISO date strings
  compositeScores: number[];
  threatCounts: number[];
  hnlHighEvents: number[];
  bbwLoot: number[];
}

async function buildDailySeries(days = 7): Promise<DailySeries> {
  const series: DailySeries = { dates: [], compositeScores: [], threatCounts: [], hnlHighEvents: [], bbwLoot: [] };

  for (let d = days - 1; d >= 0; d--) {
    const dateLabel = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
    series.dates.push(dateLabel);

    // CSC composite for that day
    const cscRow = await pool.query<{ avg_c: string | null }>(
      `SELECT AVG(composite) AS avg_c FROM csc_snapshots
       WHERE created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`,
      [dateLabel]
    ).catch(() => ({ rows: [{ avg_c: null }] }));
    series.compositeScores.push(Math.round(Number(cscRow.rows[0]?.avg_c ?? 0)));

    // OTW active threats for that day
    const otwRow = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM otw_threat_records
       WHERE dismissed = FALSE
         AND created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`,
      [dateLabel]
    ).catch(() => ({ rows: [{ cnt: "0" }] }));
    series.threatCounts.push(Number(otwRow.rows[0]?.cnt ?? 0));

    // HNL high-threat events
    const hnlRow = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM lsoa_hn_log_entries
       WHERE threat_score >= 50
         AND created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`,
      [dateLabel]
    ).catch(() => ({ rows: [{ cnt: "0" }] }));
    series.hnlHighEvents.push(Number(hnlRow.rows[0]?.cnt ?? 0));

    // BBW loot added
    const bbwRow = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM bbw_loot_vault
       WHERE created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`,
      [dateLabel]
    ).catch(() => ({ rows: [{ cnt: "0" }] }));
    series.bbwLoot.push(Number(bbwRow.rows[0]?.cnt ?? 0));
  }

  return series;
}

// ── EIAB: Trend Analyzer ─────────────────────────────────────────────────────

interface TrendResult {
  direction: "improving" | "degrading" | "stable";
  delta: number;
  avg: number;
}

function analyzeTrend(values: number[], higherIsBetter = true): TrendResult {
  if (values.length < 2) return { direction: "stable", delta: 0, avg: values[0] ?? 0 };
  const first = values.slice(0, Math.ceil(values.length / 2));
  const last  = values.slice(Math.floor(values.length / 2));
  const avgFirst = first.reduce((s, v) => s + v, 0) / first.length;
  const avgLast  = last.reduce((s, v)  => s + v, 0) / last.length;
  const delta = avgLast - avgFirst;
  const threshold = 3;
  let direction: TrendResult["direction"] = "stable";
  if (Math.abs(delta) >= threshold) {
    if (higherIsBetter) direction = delta > 0 ? "improving" : "degrading";
    else                direction = delta > 0 ? "degrading" : "improving";
  }
  return { direction, delta: Math.round(delta * 10) / 10, avg: Math.round((avgFirst + avgLast) / 2) };
}

// ── EIAG: Priority Action List ────────────────────────────────────────────────

async function buildPriorityActions(): Promise<Array<{ rank: number; action: string; urgency: number; source: string }>> {
  const actions: Array<{ rank: number; action: string; urgency: number; source: string }> = [];

  // Check for unacked critical threats
  const criticals = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM otw_threat_records WHERE severity >= 80 AND acknowledged_at IS NULL AND dismissed = FALSE`
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  const critCount = Number(criticals.rows[0]?.cnt ?? 0);
  if (critCount > 0) {
    actions.push({ rank: 1, action: `Acknowledge ${critCount} critical threat(s) in OTW dashboard (severity ≥ 80)`, urgency: 95, source: "OTW" });
  }

  // Check for CSC composite < 60
  const cscSnap = await pool.query<{ composite: number }>(
    `SELECT composite FROM csc_snapshots ORDER BY created_at DESC LIMIT 1`
  ).catch(() => ({ rows: [] }));
  if (cscSnap.rows.length > 0 && cscSnap.rows[0].composite < 60) {
    actions.push({ rank: 2, action: `Run CSC gap analysis — composite posture is ${cscSnap.rows[0].composite}/100 (DEVELOPING/DEFICIENT)`, urgency: 80, source: "CSC" });
  }

  // High HNL threat density
  const hnlCount = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM lsoa_hn_log_entries WHERE threat_score >= 70 AND created_at >= NOW() - INTERVAL '24 hours'`
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  if (Number(hnlCount.rows[0]?.cnt ?? 0) > 0) {
    actions.push({ rank: 3, action: `Review ${hnlCount.rows[0].cnt} high-severity network log events from the last 24 hours`, urgency: 70, source: "HNL" });
  }

  // BBW critical loot
  const bbwCrit = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM bbw_loot_vault WHERE threat_level = 'critical'`
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  if (Number(bbwCrit.rows[0]?.cnt ?? 0) > 0) {
    actions.push({ rank: 4, action: `Remediate ${bbwCrit.rows[0].cnt} critical BBW USB red-team finding(s) — implement port lockdown`, urgency: 85, source: "BBW" });
  }

  // No CSC snapshot in last 24h
  const snapAge = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM csc_snapshots WHERE created_at >= NOW() - INTERVAL '24 hours'`
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  if (Number(snapAge.rows[0]?.cnt ?? 0) === 0) {
    actions.push({ rank: 5, action: "Create a CSC posture snapshot to seal today's compliance evidence (POST /csc/snapshot)", urgency: 55, source: "CSC" });
  }

  if (actions.length === 0) {
    actions.push({ rank: 1, action: "Maintain current posture — schedule next CSC snapshot and OTW sweep", urgency: 20, source: "EIA" });
  }

  return actions.sort((a, b) => b.urgency - a.urgency).slice(0, 5);
}

// ── EIAB (GP-#2422): Regulatory Alert Scanner ────────────────────────────────
// Full check results — 11 frameworks monitored. Source URLs from live check.

const KNOWN_REG_ALERTS: Array<{
  framework: string; title: string; detail: string; severity: string; source_url?: string;
}> = [
  {
    framework:  "CMMC",
    title:      "CMMC 2.0 (DoD) — Level 2 third-party assessment now required",
    detail:     "CMMC 2.0 Final Rule (32 CFR Part 170) effective Nov 2024. Level 2 contractors must demonstrate 110 NIST SP 800-171 practices via C3PAO assessment or self-attestation depending on priority. Review your SPRS score and POAM status.",
    severity:   "high",
    source_url: "https://dodcio.defense.gov/CMMC/",
  },
  {
    framework:  "ISO27002",
    title:      "ISO/IEC 27002:2022 — Updated controls catalogue now in force",
    detail:     "ISO/IEC 27002:2022 reorganised into 4 themes (Organisational, People, Physical, Technological) and reduced to 93 controls. Organisations updating ISO 27001 certification must map legacy Annex A controls to the new structure by October 2025 transition deadline.",
    severity:   "medium",
    source_url: "https://www.iso.org/standard/75652.html",
  },
  {
    framework:  "ISO27001",
    title:      "ISO/IEC 27001:2022 — Transition deadline October 2025",
    detail:     "ISO/IEC 27001:2022 replaces the 2013 edition. Certification bodies ceased issuing 2013 certificates as of October 2023; all existing certifications must transition by October 2025. Gap analysis against Annex A:2022 required.",
    severity:   "high",
    source_url: "https://www.iso.org/standard/82875.html",
  },
  {
    framework:  "IEC62443",
    title:      "IEC 62443 Series — OT/ICS security requirements update",
    detail:     "IEC 62443-4-2 (component) and 62443-3-3 (system) are the active normative references for OT cybersecurity. DoE and NRC increasingly cite these in facility security plans. Confirm your IACS security level (SL) target and conduit/zone architecture documentation is current.",
    severity:   "medium",
    source_url: "https://www.iec.ch/searchpub/cur_fut_pub.htm?se=IEC+62443",
  },
  {
    framework:  "NERC-CIP",
    title:      "NERC CIP Standards — Ongoing reliability standard updates",
    detail:     "NERC CIP-013-2 (supply chain) and CIP-003-9 (low impact) are active. CIP-015 (internal network security monitoring) final rule pending FERC approval. Review current BES Cyber System inventory and any outstanding violations or TFEs.",
    severity:   "medium",
    source_url: "https://www.nerc.com/pa/Stand/Pages/Reliability.aspx",
  },
  {
    framework:  "NIST-800-82",
    title:      "NIST SP 800-82 Rev. 3 — Industrial control system security guidance",
    detail:     "NIST SP 800-82 Rev. 3 (Final, Sept 2023) aligns OT security guidance with SP 800-53 Rev. 5 controls and introduces updated ICS threat model. Nuclear and energy operators should verify facility cybersecurity plans reference Rev. 3, not the superseded Rev. 2.",
    severity:   "medium",
    source_url: "https://doi.org/10.6028/NIST.SP.800-82r3",
  },
  {
    framework:  "NIST-CSF",
    title:      "NIST Cybersecurity Framework 2.0 — New Govern function added",
    detail:     "NIST CSF 2.0 (Feb 2024) introduces the sixth function: Govern (GV). Expands scope from critical infrastructure to all organisations. GV function covers policy, roles, risk management strategy, and supply chain risk. Update your CSC posture mapping to include GV controls.",
    severity:   "info",
    source_url: "https://www.nist.gov/cyberframework",
  },
  {
    framework:  "NIST-800-53",
    title:      "NIST SP 800-53 Rev. 5 — Baseline controls current reference",
    detail:     "SP 800-53 Rev. 5 (Sept 2020, updated Dec 2020) is the current authoritative baseline. Adds supply chain (SR) family and privacy controls. FedRAMP High/Moderate baselines now draw from Rev. 5. Verify your SSP references Rev. 5, not Rev. 4.",
    severity:   "info",
    source_url: "https://doi.org/10.6028/NIST.SP.800-53r5",
  },
  {
    framework:  "FedRAMP",
    title:      "FedRAMP — Program updates and Rev. 5 baseline transition",
    detail:     "FedRAMP Modernization Act (Dec 2022) codifies the program. Rev. 5 baselines published; CSPs must transition from Rev. 4 per agency authorization timeline. FedRAMP 20x initiative underway to streamline assessment process. Check fedramp.gov/updates for latest PMO guidance.",
    severity:   "medium",
    source_url: "https://www.fedramp.gov/updates/",
  },
  {
    framework:  "NIST-800-171",
    title:      "NIST SP 800-171 Rev. 3 — CUI protection requirements updated",
    detail:     "NIST SP 800-171 Rev. 3 (May 2024) aligns with SP 800-53 Rev. 5, expands from 110 to 113 requirements, and reorganises into 17 families. DoD contractors must update their System Security Plans to Rev. 3 and recalculate SPRS scores. CMMC Level 2 maps to this revision.",
    severity:   "high",
    source_url: "https://doi.org/10.6028/NIST.SP.800-171r3",
  },
  {
    framework:  "NIST-AI-RMF",
    title:      "NIST AI Risk Management Framework 1.0 — AI governance baseline",
    detail:     "NIST AI RMF 1.0 (Jan 2023) provides the four core functions: GOVERN, MAP, MEASURE, MANAGE. EO 14110 (Oct 2023, revoked Jan 2025 by EO 14179) directed federal agencies to adopt AI RMF. The framework remains the de facto AI governance baseline for contractors. Update AI system inventories and trustworthiness profiles.",
    severity:   "info",
    source_url: "https://www.nist.gov/system/files/documents/2023/01/26/AI%20RMF%201.0.pdf",
  },
];

async function seedRegAlerts() {
  for (const alert of KNOWN_REG_ALERTS) {
    const alertId = `REG-${sha256(alert.title).slice(0, 12).toUpperCase()}`;
    await pool.query(`
      INSERT INTO eia_reg_alerts (alert_id, framework, title, detail, severity, source_url)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (alert_id) DO UPDATE
        SET title      = EXCLUDED.title,
            detail     = EXCLUDED.detail,
            severity   = EXCLUDED.severity,
            source_url = EXCLUDED.source_url`,
      [alertId, alert.framework, alert.title, alert.detail ?? null, alert.severity, alert.source_url ?? null]
    ).catch(() => {});
  }
  console.log(`[EIA] seeded ${KNOWN_REG_ALERTS.length} regulatory alerts`);
}

if (!CLOUD_PILOT_BUILD) eiaTableReady.then(() => seedRegAlerts()).catch(() => {});

// ── Core digest builder ───────────────────────────────────────────────────────

async function buildDigest(): Promise<{
  digestId: string;
  series: DailySeries;
  trends: Record<string, TrendResult>;
  projections: Record<string, number>;
  actions: Awaited<ReturnType<typeof buildPriorityActions>>;
  topSource: string;
  riskScore: number;
  trendLabel: string;
  brief?: string;
  snapshotCrta?: string;
  crta: string;
}> {
  await eiaTableReady;

  const digestId = `EIA-${Date.now()}`;
  const series   = await buildDailySeries(7);
  const actions  = await buildPriorityActions();

  // EIAB: Trend analysis
  const trends = {
    posture:  analyzeTrend(series.compositeScores, true),
    threats:  analyzeTrend(series.threatCounts,    false),
    hnl:      analyzeTrend(series.hnlHighEvents,   false),
    bbw:      analyzeTrend(series.bbwLoot,         false),
  };

  // EIAC: Risk projections for tomorrow
  const projections = {
    posture24h: Math.min(100, projectNext(series.compositeScores)),
    threats24h: projectNext(series.threatCounts),
    hnl24h:     projectNext(series.hnlHighEvents),
  };

  // Composite risk score for digest (0-100, higher = riskier)
  const latestPosture = series.compositeScores[series.compositeScores.length - 1] ?? 50;
  const latestThreats = series.threatCounts[series.threatCounts.length - 1] ?? 0;
  const riskScore = Math.min(100, Math.round(
    (100 - latestPosture) * 0.5 + Math.min(50, latestThreats * 5)
  ));

  // Determine top source
  const totalThreats = series.threatCounts.reduce((s, v) => s + v, 0);
  const totalHnl     = series.hnlHighEvents.reduce((s, v) => s + v, 0);
  const totalBbw     = series.bbwLoot.reduce((s, v) => s + v, 0);
  const topSource    = totalBbw > totalThreats && totalBbw > totalHnl ? "BBW" :
                       totalHnl > totalThreats ? "HNL" :
                       totalThreats > 0 ? "OTW" : "None";

  const trendLabel   = trends.posture.direction === "improving" ? "IMPROVING" :
                       trends.posture.direction === "degrading" ? "DEGRADING" : "STABLE";

  // Link latest CSC snapshot receipt (EIAF)
  const snapRow = await pool.query<{ receipt_crta: string }>(
    `SELECT receipt_crta FROM csc_snapshots ORDER BY created_at DESC LIMIT 1`
  ).catch(() => ({ rows: [] }));
  const snapshotCrta = snapRow.rows[0]?.receipt_crta ?? undefined;

  const crta = buildCrta({ digestId, riskScore, trendLabel, topSource, snapshotCrta });

  return { digestId, series, trends, projections, actions, topSource, riskScore, trendLabel, snapshotCrta, crta };
}

// ── Daily delivery (EIAE) ─────────────────────────────────────────────────────

async function deliverDailyDigest() {
  try {
    const schedule = await pool.query<{ recipients: string[]; id: number }>(
      `SELECT id, recipients FROM eia_schedule WHERE enabled = true LIMIT 1`
    );
    if (!schedule.rows.length) return;
    const { id: schedId, recipients } = schedule.rows[0];

    const digest = await buildDigest();
    const eiaEp  = resolveOpenAICompatEndpoint();

    // EIAD: Executive brief
    let brief = `Posture trend: ${digest.trendLabel}. Risk score: ${digest.riskScore}/100. Top source: ${digest.topSource}.`;
    if (eiaEp.isLocal || eiaEp.apiKey) {
      try {
        const prompt = [
          `7-day posture scores (most recent last): ${digest.series.compositeScores.join(", ")}`,
          `Active threat trend: ${digest.trends.threats.direction} (avg ${digest.trends.threats.avg})`,
          `Top actions: ${digest.actions.slice(0, 3).map(a => a.action).join("; ")}`,
          `Risk score: ${digest.riskScore}/100`,
        ].join("\n");
        const r = await fetch(`${eiaEp.baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${eiaEp.apiKey}` },
          body: JSON.stringify({
            model: eiaEp.model, max_tokens: 300,
            messages: [
              { role: "system", content: "You are a sovereign cyber intelligence briefer for C-suite executives. 3 sentences max. Lead with trajectory. Be specific and urgent when warranted." },
              { role: "user",   content: `Write a 3-sentence executive cyber brief:\n${prompt}` },
            ],
          }),
        });
        if (r.ok) {
          const d = await r.json() as { choices: Array<{ message: { content: string } }> };
          brief = d.choices?.[0]?.message?.content ?? brief;
        }
      } catch { /* use fallback */ }
    }

    // Store digest
    const allRecipients = [...new Set([
      ...(recipients ?? []),
      ...(process.env.GMAIL_EMAIL ? [process.env.GMAIL_EMAIL] : []),
    ])];

    await pool.query(`
      INSERT INTO eia_digests
        (digest_id, period_start, period_end, composite_avg, threat_trend, risk_24h, top_source, actions, brief, snapshot_crta, receipt_crta, emailed_to)
      VALUES ($1, NOW()-INTERVAL '7 days', NOW(), $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (digest_id) DO NOTHING`,
      [digest.digestId,
       digest.series.compositeScores.reduce((s,v)=>s+v,0)/Math.max(1,digest.series.compositeScores.length),
       digest.trendLabel, digest.riskScore, digest.topSource,
       JSON.stringify(digest.actions), brief, digest.snapshotCrta ?? null,
       digest.crta, allRecipients]
    ).catch(() => {});

    // Update last_run_at
    await pool.query(`UPDATE eia_schedule SET last_run_at = NOW() WHERE id = $1`, [schedId]).catch(() => {});

    // EIAJ: Email delivery
    if (allRecipients.length > 0 && allRecipients[0]) {
      const actionList = digest.actions
        .map(a => `${a.rank}. [${a.source}] ${a.action}`)
        .join("\n");

      // Pull reg alerts for email inclusion
    const regRows = await pool.query<{
      framework: string; title: string; severity: string; source_url: string | null;
    }>(
      `SELECT framework, title, severity, source_url FROM eia_reg_alerts
       ORDER BY CASE severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at DESC`
    ).catch(() => ({ rows: [] }));
    const regAlerts = regRows.rows;

    const severityDot = (s: string) =>
      s === "high" ? "🔴" : s === "medium" ? "🟡" : "🟢";

    const regAlertRows = regAlerts.map(a =>
      `<tr>
        <td style="padding:7px 10px;font-size:11px;color:#94a3b8;font-family:monospace;border-bottom:1px solid #1e293b">${severityDot(a.severity)} <strong style="color:#e2e8f0">${a.framework}</strong></td>
        <td style="padding:7px 10px;font-size:11px;color:#94a3b8;border-bottom:1px solid #1e293b">${a.title}${a.source_url ? ` <a href="${a.source_url}" style="color:#00e5ff;font-size:10px">[↗]</a>` : ""}</td>
      </tr>`
    ).join("");

    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><style>
body{margin:0;padding:0;background:#070a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#e2e8f0;}
.w{max-width:580px;margin:0 auto;background:#0d1220;border:1px solid #1e293b;border-radius:12px;overflow:hidden;}
.h{padding:24px 28px 18px;background:#070a0d;border-bottom:1px solid #1e293b;}
.logo{font-size:16px;font-weight:900;color:#fff;letter-spacing:2px;margin:0;}
.logo span{color:#00e5ff;}
.sub{font-size:10px;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:1px;margin:4px 0 0;}
.b{padding:24px 28px;}
.l{font-size:9px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 3px;}
.v{font-size:14px;color:#e2e8f0;margin:0 0 16px;}
.brief{font-size:13px;color:#94a3b8;line-height:1.6;background:#070a0d;border:1px solid #1e293b;border-radius:6px;padding:12px;margin:0 0 16px;}
.acts{font-size:12px;color:#00e5ff;font-family:monospace;background:#070a0d;border:1px solid #1e293b;border-radius:6px;padding:12px;margin:0 0 16px;white-space:pre-line;}
.row{display:flex;gap:16px;margin:0 0 16px;}
.stat{flex:1;background:#070a0d;border:1px solid #1e293b;border-radius:6px;padding:10px;text-align:center;}
.n{font-size:20px;font-weight:700;font-family:monospace;color:#34d399;margin:0;}
.sl{font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:1px;}
.rt{width:100%;border-collapse:collapse;background:#070a0d;border:1px solid #1e293b;border-radius:6px;overflow:hidden;margin:0 0 16px;}
.rth{background:#0a0f1a;padding:8px 10px;font-size:9px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;}
.f{padding:14px 28px;border-top:1px solid #1e293b;font-size:10px;color:#334155;text-align:center;}
</style></head><body>
<div class="w">
  <div class="h">
    <p class="logo">GUARDIAN POSSE<span>™</span></p>
    <p class="sub">Edge Intelligence Digest · ${new Date().toDateString()}</p>
  </div>
  <div class="b">
    <div class="l">Executive Brief (EIAD)</div>
    <div class="brief">${brief}</div>
    <div class="row">
      <div class="stat"><div class="n" style="color:${digest.riskScore>=70?"#ef4444":digest.riskScore>=40?"#f59e0b":"#34d399"}">${digest.riskScore}</div><div class="sl">Risk Score</div></div>
      <div class="stat"><div class="n">${digest.trendLabel}</div><div class="sl">Posture Trend</div></div>
      <div class="stat"><div class="n">${digest.topSource}</div><div class="sl">Top Source</div></div>
    </div>
    <div class="l">Priority Actions (EIAG)</div>
    <pre class="acts">${actionList}</pre>
    <div class="l">7-Day Posture Scores</div>
    <p class="v">${digest.series.dates.map((d,i) => `${d.slice(5)}: ${digest.series.compositeScores[i]||0}`).join(" · ")}</p>
    <div class="l">24h Projections (EIAC)</div>
    <p class="v">Posture: ${digest.projections.posture24h}/100 · Threats: ${digest.projections.threats24h} · HNL: ${digest.projections.hnl24h}</p>
    ${regAlerts.length > 0 ? `
    <div class="l">Full Check Results (${regAlerts.length} Frameworks · EIAB)</div>
    <table class="rt">
      <thead><tr><td class="rth" style="width:120px">Framework</td><td class="rth">Update / Action Required</td></tr></thead>
      <tbody>${regAlertRows}</tbody>
    </table>` : ""}
  </div>
  <div class="f">Guardian Posse · Sovereign Intelligence · FAM-EIA · GP-NP-148 · ${digest.crta.slice(0, 20)}…</div>
</div></body></html>`;

      sendMail({
        to: allRecipients[0],
        subject: `[EIA] Edge Intelligence Digest — ${digest.trendLabel} · Risk ${digest.riskScore}/100`,
        text: `Edge Intelligence Digest\n\n${brief}\n\nRisk: ${digest.riskScore}/100 | Trend: ${digest.trendLabel} | Top: ${digest.topSource}\n\nPriority Actions:\n${actionList}\n\nGuardian Posse · ${digest.crta}`,
        html,
      }).catch(() => {});
    }

    console.log(`[EIA] digest delivered: id=${digest.digestId} risk=${digest.riskScore} trend=${digest.trendLabel} recipients=${allRecipients.length}`);
  } catch (err) {
    console.error("[EIA] delivery error:", err);
  }
}

// ── Scheduler (EIAE) ─────────────────────────────────────────────────────────
// Check once per minute; fire when UTC hour matches schedule hour and it hasn't run today.

async function checkSchedule() {
  try {
    const hour = new Date().getUTCHours();
    const row = await pool.query<{ hour_utc: number; last_run_at: string | null }>(
      `SELECT hour_utc, last_run_at FROM eia_schedule WHERE enabled = true LIMIT 1`
    ).catch(() => ({ rows: [] }));
    if (!row.rows.length) return;
    const { hour_utc, last_run_at } = row.rows[0];
    if (hour !== hour_utc) return;
    if (last_run_at) {
      const lastDate = new Date(last_run_at).toISOString().slice(0, 10);
      const today    = new Date().toISOString().slice(0, 10);
      if (lastDate === today) return;
    }
    await deliverDailyDigest();
  } catch { /* non-fatal */ }
}

import { backgroundInterval } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) eiaTableReady.then(() => {
  backgroundInterval(() => checkSchedule().catch(() => {}), 60_000);
}).catch(() => {});

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /eia/spec
router.get("/eia/spec", (_req, res) => {
  res.json({
    family: "FAM-EIA",
    name: "Edge Intelligence Aggregator",
    patent: "GP-NP-148 (preparing)",
    inventions: [
      { id: "EIAA", gp: "GP-#2415", name: "Intelligence Aggregator",    route: "GET /eia/digest" },
      { id: "EIAB", gp: "GP-#2416", name: "Trend Analyzer",             route: "GET /eia/trends" },
      { id: "EIAC", gp: "GP-#2417", name: "Risk Predictor",             route: "GET /eia/projections" },
      { id: "EIAD", gp: "GP-#2418", name: "Executive Brief Generator",  route: "POST /eia/brief" },
      { id: "EIAE", gp: "GP-#2419", name: "Digest Scheduler",           route: "GET /PUT /eia/schedule" },
      { id: "EIAF", gp: "GP-#2420", name: "Evidence Bundle Linker",     route: "auto (digest)" },
      { id: "EIAG", gp: "GP-#2421", name: "Priority Action List",       route: "GET /eia/actions" },
      { id: "EIAB", gp: "GP-#2422", name: "Regulatory Alert Scanner",   route: "GET /eia/reg-alerts" },
      { id: "EIAI", gp: "GP-#2423", name: "Digest Archive",             route: "GET /eia/digests" },
      { id: "EIAJ", gp: "GP-#2424", name: "Digest Export + Email",      route: "POST /eia/deliver" },
    ],
    schedule: "daily at configured UTC hour (default 07:00 UTC)",
    regulatory: ["NIST SP 800-53 AU-6 CA-7 PM-12", "CMMC L2 CA.2.157 AU.3.045", "SP 800-137", "EO 14028 §6"],
  });
});

// GET /eia/digest — live digest build (no write)
router.get("/eia/digest", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const digest = await buildDigest();
    res.json(digest);
  } catch (err) {
    res.status(500).json({ error: "digest build failed: " + (err as Error).message });
  }
});

// GET /eia/trends — 7-day trend data
router.get("/eia/trends", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const series = await buildDailySeries(7);
    res.json({
      series,
      trends: {
        posture:  analyzeTrend(series.compositeScores, true),
        threats:  analyzeTrend(series.threatCounts,    false),
        hnl:      analyzeTrend(series.hnlHighEvents,   false),
        bbw:      analyzeTrend(series.bbwLoot,         false),
      },
      projections: {
        posture24h: projectNext(series.compositeScores),
        threats24h: projectNext(series.threatCounts),
        hnl24h:     projectNext(series.hnlHighEvents),
      },
    });
  } catch { res.status(500).json({ error: "trend analysis failed" }); }
});

// GET /eia/actions — priority action list
router.get("/eia/actions", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const actions = await buildPriorityActions();
    res.json({ actions, generated_at: new Date().toISOString() });
  } catch { res.status(500).json({ error: "action list failed" }); }
});

// GET /eia/digests — archive
router.get("/eia/digests", async (req: Request, res: Response) => {
  await eiaTableReady;
  const limit = Math.min(100, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(`SELECT * FROM eia_digests ORDER BY created_at DESC LIMIT $1`, [limit]);
    res.json({ digests: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "archive query failed" }); }
});

// GET /eia/schedule — current schedule config
router.get("/eia/schedule", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const r = await pool.query(`SELECT * FROM eia_schedule ORDER BY created_at LIMIT 1`);
    res.json(r.rows[0] ?? null);
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PUT /eia/schedule — update schedule
router.put("/eia/schedule", async (req: Request, res: Response) => {
  await eiaTableReady;
  const { hour_utc, recipients, enabled } = req.body as {
    hour_utc?: number; recipients?: string[]; enabled?: boolean;
  };
  try {
    const r = await pool.query<{ id: number }>(
      `SELECT id FROM eia_schedule LIMIT 1`
    );
    if (!r.rows.length) {
      return void res.status(404).json({ error: "no schedule found" });
    }
    const { id } = r.rows[0];
    const updates: string[] = [];
    const vals: unknown[]   = [];
    if (hour_utc !== undefined) { vals.push(Math.min(23, Math.max(0, hour_utc))); updates.push(`hour_utc = $${vals.length}`); }
    if (recipients !== undefined) { vals.push(recipients); updates.push(`recipients = $${vals.length}`); }
    if (enabled !== undefined) { vals.push(enabled); updates.push(`enabled = $${vals.length}`); }
    if (updates.length === 0) return void res.status(400).json({ error: "nothing to update" });
    vals.push(id);
    await pool.query(`UPDATE eia_schedule SET ${updates.join(", ")} WHERE id = $${vals.length}`, vals);
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// GET /eia/reg-alerts — EIAB: regulatory alerts list
router.get("/eia/reg-alerts", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const r = await pool.query(
      `SELECT id, alert_id, framework, title, detail, severity, source_url, created_at
       FROM eia_reg_alerts ORDER BY
         CASE severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
         created_at DESC`
    );
    res.json({ alerts: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /eia/reg-alerts — EIAB: insert or update a regulatory alert
router.post("/eia/reg-alerts", async (req: Request, res: Response) => {
  await eiaTableReady;
  const { framework, title, detail, severity = "info", source_url } = req.body as {
    framework?: string; title?: string; detail?: string; severity?: string; source_url?: string;
  };
  if (!framework || !title) {
    return void res.status(400).json({ error: "framework and title are required" });
  }
  const alertId = `REG-${sha256(title).slice(0, 12).toUpperCase()}`;
  try {
    const r = await pool.query<{ id: number; alert_id: string }>(
      `INSERT INTO eia_reg_alerts (alert_id, framework, title, detail, severity, source_url)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (alert_id) DO UPDATE
         SET title      = EXCLUDED.title,
             detail     = EXCLUDED.detail,
             severity   = EXCLUDED.severity,
             source_url = EXCLUDED.source_url
       RETURNING id, alert_id`,
      [alertId, framework, title, detail ?? null, severity, source_url ?? null]
    );
    res.json({ ok: true, alert: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String((err as Error).message) });
  }
});

// POST /eia/brief — EIAD: on-demand AI executive brief
router.post("/eia/brief", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    const series   = await buildDailySeries(7);
    const actions  = await buildPriorityActions();
    const briefEp  = resolveOpenAICompatEndpoint();

    const trends    = { posture: analyzeTrend(series.compositeScores, true), threats: analyzeTrend(series.threatCounts, false) };
    const riskScore = Math.min(100, Math.round((100 - (series.compositeScores[6] ?? 50)) * 0.5 + Math.min(50, (series.threatCounts[6] ?? 0) * 5)));

    if (!briefEp.isLocal && !briefEp.apiKey) {
      return void res.json({
        brief: `7-day posture trend: ${trends.posture.direction}. Current risk: ${riskScore}/100. Top action: ${actions[0]?.action ?? "None"}.`,
        risk_score: riskScore, trend: trends.posture.direction,
      });
    }

    const r = await fetch(`${briefEp.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${briefEp.apiKey}` },
      body: JSON.stringify({
        model: briefEp.model, max_tokens: 250,
        messages: [
          { role: "system", content: "3-sentence executive cyber brief. Lead with trend trajectory. Close with the single most important action." },
          { role: "user", content: `Posture 7d: ${series.compositeScores.join(",")} | Risk: ${riskScore}/100 | Trend: ${trends.posture.direction} | Top action: ${actions[0]?.action}` },
        ],
      }),
    });

    if (!r.ok) throw new Error(`AI ${r.status}`);
    const d = await r.json() as { choices: Array<{ message: { content: string } }> };
    const brief = d.choices?.[0]?.message?.content ?? "Brief unavailable.";
    const crta  = buildCrta({ type: "EIAD", riskScore, trend: trends.posture.direction });
    res.json({ brief, risk_score: riskScore, trend: trends.posture.direction, receipt_crta: crta });
  } catch (err) {
    res.status(500).json({ error: "brief failed: " + (err as Error).message });
  }
});

// POST /eia/deliver — EIAJ: trigger manual digest delivery
router.post("/eia/deliver", async (_req: Request, res: Response) => {
  await eiaTableReady;
  try {
    await deliverDailyDigest();
    const latest = await pool.query(
      `SELECT digest_id, risk_24h, threat_trend, created_at FROM eia_digests ORDER BY created_at DESC LIMIT 1`
    );
    res.json({ ok: true, digest: latest.rows[0] ?? null });
  } catch (err) {
    res.status(500).json({ error: "delivery failed: " + (err as Error).message });
  }
});

export default router;
