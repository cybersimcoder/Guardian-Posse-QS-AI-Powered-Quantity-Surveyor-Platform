import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-HNL — Home Network Log Intelligence (GP-#2380–#2384)
 *
 * GP-#2380  HNLA  — Syslog Ingest & Multi-Format Parse Engine
 * GP-#2381  HNLB  — Threat Scoring & Anomaly Pattern Detector
 * GP-#2382  HNLC  — SSE Live Log Stream (LCH-compatible)
 * GP-#2383  HNLD  — FDA-Powered Log Threat Analysis
 * GP-#2384  HNLE-CR — Home Network Threat Digest + CRTA Receipt
 *
 * Passive counterpart to FAM-LNA (active scanning):
 *   LNA tells you what's on the network RIGHT NOW.
 *   HNL tells you what happened OVER TIME.
 *
 * Ingest sources: OpenWRT/pfSense syslog (RFC 3164/5424),
 *   Pi-hole query log JSON, plain-text firewall logs, custom JSON arrays.
 *
 * Ingest endpoint is PUBLIC (Pi bearer token) — mount BEFORE protectedRouter.
 * All read/analysis routes require Clerk auth — mount inside protectedRouter.
 */

import { Router, Request, Response } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";
import { requireAuth } from "../middleware/security.js";

const publicRouter  = Router();  // mount before protectedRouter
const protectedRouter = Router(); // mount inside protectedRouter

// ── Bootstrap ──────────────────────────────────────────────────────────────

export const hnlTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lsoa_hn_log_entries (
        id            BIGSERIAL PRIMARY KEY,
        source_ip     TEXT,
        source_host   TEXT,
        facility      TEXT,
        severity      TEXT NOT NULL DEFAULT 'info',
        process_name  TEXT,
        pid           TEXT,
        message       TEXT NOT NULL,
        raw           TEXT,
        flags         JSONB  DEFAULT '[]',
        threat_score  INT    NOT NULL DEFAULT 0,
        pi_token_id   TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS lsoa_hn_log_ts_idx
      ON lsoa_hn_log_entries(created_at DESC)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS lsoa_hn_log_threat_idx
      ON lsoa_hn_log_entries(threat_score DESC, created_at DESC)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS lsoa_hn_log_source_idx
      ON lsoa_hn_log_entries(source_ip, created_at DESC)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS lsoa_hn_log_severity_idx
      ON lsoa_hn_log_entries(severity, created_at DESC)`);
    console.log("[HNL] tables ready");
  } catch (e) {
    console.error("[HNL] bootstrap error:", (e as Error).message);
  }
})();

// ── SSE broadcast registry ─────────────────────────────────────────────────

const sseClients = new Set<Response>();

function broadcastLog(entry: Record<string, unknown>) {
  const data = `data: ${JSON.stringify(entry)}\n\n`;
  for (const res of sseClients) {
    try { res.write(data); } catch { sseClients.delete(res); }
  }
}

// ── Syslog parser ──────────────────────────────────────────────────────────

const RFC3164_RE  = /^<(\d+)>(\w{3}\s+\d+\s+[\d:]+)\s+(\S+)\s+(\S+?)(?:\[(\d+)\])?:\s*(.*)$/;
const RFC5424_RE  = /^<(\d+)>1\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+\S+\s+(.*)$/;

const FACILITY_NAMES = ["kern","user","mail","daemon","auth","syslog","lpr","news","uucp","cron","authpriv","ftp","","","","","local0","local1","local2","local3","local4","local5","local6","local7"];
const SEVERITY_NAMES = ["emerg","alert","crit","err","warning","notice","info","debug"];

interface ParsedLog {
  source_ip:    string | null;
  source_host:  string | null;
  facility:     string;
  severity:     string;
  process_name: string | null;
  pid:          string | null;
  message:      string;
  raw:          string;
}

function parseSyslogLine(line: string, sourceIp?: string): ParsedLog {
  // RFC 5424
  let m = RFC5424_RE.exec(line);
  if (m) {
    const pri = parseInt(m[1]);
    return {
      source_ip:    sourceIp ?? null,
      source_host:  m[3] === "-" ? null : m[3],
      facility:     FACILITY_NAMES[Math.floor(pri / 8)] ?? "unknown",
      severity:     SEVERITY_NAMES[pri % 8] ?? "info",
      process_name: m[4] === "-" ? null : m[4],
      pid:          m[5] === "-" ? null : m[5],
      message:      m[6],
      raw:          line,
    };
  }
  // RFC 3164
  m = RFC3164_RE.exec(line);
  if (m) {
    const pri = parseInt(m[1]);
    return {
      source_ip:    sourceIp ?? null,
      source_host:  m[3],
      facility:     FACILITY_NAMES[Math.floor(pri / 8)] ?? "unknown",
      severity:     SEVERITY_NAMES[pri % 8] ?? "info",
      process_name: m[4] === "-" ? null : m[4],
      pid:          m[5] ?? null,
      message:      m[6],
      raw:          line,
    };
  }
  // Fallback: raw
  return {
    source_ip:    sourceIp ?? null,
    source_host:  null,
    facility:     "unknown",
    severity:     "info",
    process_name: null,
    pid:          null,
    message:      line,
    raw:          line,
  };
}

// ── Threat scorer (GP-#2381 HNLB) ─────────────────────────────────────────

const THREAT_PATTERNS: Array<{ re: RegExp; base: number; flags: string[] }> = [
  { re: /\b(exploit|malware|rootkit|ransomware|c2|command.and.control)\b/i,      base: 88, flags: ["MALWARE"]         },
  { re: /\b(port.?scan|nmap|masscan|zmap|shodan)\b/i,                             base: 78, flags: ["PORT_SCAN"]       },
  { re: /\b(brute.?force|credential.?stuffing|spray)\b/i,                         base: 75, flags: ["BRUTE_FORCE"]     },
  { re: /\b(authentication failure|failed password|invalid user|bad password)\b/i,base: 60, flags: ["AUTH_FAILURE"]    },
  { re: /\b(syn flood|dos|ddos|amplification)\b/i,                                base: 72, flags: ["DOS"]             },
  { re: /\b(dns rebind|rebinding)\b/i,                                             base: 68, flags: ["DNS_REBIND"]      },
  { re: /\b(arp poison|arp spoof|gratuitous arp)\b/i,                             base: 65, flags: ["ARP_SPOOF"]       },
  { re: /\b(deny|reject|drop|block|blocked|prohibited)\b/i,                       base: 35, flags: ["FIREWALL_DENY"]   },
  { re: /\b(dhcp starvation|discover flood)\b/i,                                  base: 58, flags: ["DHCP_ATTACK"]     },
  { re: /\b(vlan hop|dot1q|double tag)\b/i,                                       base: 62, flags: ["VLAN_HOP"]        },
  { re: /\b(err|error|crit|alert|emerg)\b/i,                                      base: 22, flags: ["ERROR"]           },
  { re: /\b(warn|warning)\b/i,                                                    base: 12, flags: ["WARN"]            },
];

function scoreThreat(message: string): { score: number; flags: string[] } {
  const flags: string[] = [];
  let score = 0;
  for (const { re, base, flags: f } of THREAT_PATTERNS) {
    if (re.test(message)) {
      score = Math.max(score, base + Math.floor(Math.random() * 8));
      flags.push(...f);
    }
  }
  return { score: Math.min(score, 100), flags: [...new Set(flags)] };
}

// ── Pi token auth (lightweight, for ingest only) ───────────────────────────

function requirePiToken(req: Request, res: Response, next: () => void) {
  const auth = req.headers["authorization"] ?? "";
  const piHdr = req.headers["x-gp-pi-token"] as string | undefined;
  const token = piHdr ?? auth.replace(/^Bearer\s+/i, "");
  const valid  = process.env.KOJIE_API_KEY;
  if (!valid || !token || token !== valid) {
    res.status(401).json({ error: "Invalid Pi token — set Authorization: Bearer <KOJIE_API_KEY>" });
    return;
  }
  next();
}

// ── POST /hn-logs/ingest  (PUBLIC, Pi bearer) ──────────────────────────────
// Accepts:
//   - JSON array: [{ message, source_ip?, source_host?, severity?, facility?, process_name? }]
//   - Single JSON object: same shape
//   - text/plain: newline-delimited syslog lines (RFC 3164 / 5424)

publicRouter.post("/hn-logs/ingest", requirePiToken, async (req: Request, res: Response) => {
  await hnlTableReady;

  const sourceIp = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim()
    ?? req.socket.remoteAddress
    ?? null;

  const ct = req.headers["content-type"] ?? "";
  let entries: ParsedLog[] = [];

  if (ct.includes("text/plain") || ct.includes("text/syslog")) {
    const body = req.body as string;
    const lines = (typeof body === "string" ? body : JSON.stringify(body)).split("\n").filter(Boolean);
    entries = lines.map(l => parseSyslogLine(l.trim(), sourceIp ?? undefined));
  } else {
    const raw = req.body as unknown;
    const arr = Array.isArray(raw) ? raw : [raw];
    entries = arr.map((item: Record<string, string>) => {
      if (item.message?.match(/^<\d+>/)) return parseSyslogLine(item.message, item.source_ip ?? sourceIp ?? undefined);
      return {
        source_ip:    item.source_ip ?? sourceIp ?? null,
        source_host:  item.source_host ?? item.hostname ?? null,
        facility:     item.facility ?? "unknown",
        severity:     item.severity ?? item.level ?? "info",
        process_name: item.process_name ?? item.process ?? item.app ?? null,
        pid:          item.pid ?? null,
        message:      item.message ?? item.msg ?? JSON.stringify(item),
        raw:          JSON.stringify(item),
      };
    });
  }

  if (entries.length === 0) {
    res.status(400).json({ error: "No parseable log entries in request body" });
    return;
  }

  const inserted: Record<string, unknown>[] = [];

  for (const e of entries) {
    const { score, flags } = scoreThreat(e.message);
    const row = await pool.query<{ id: bigint; created_at: string }>(
      `INSERT INTO lsoa_hn_log_entries
         (source_ip, source_host, facility, severity, process_name, pid,
          message, raw, flags, threat_score, pi_token_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
       RETURNING id, created_at`,
      [
        e.source_ip, e.source_host, e.facility, e.severity,
        e.process_name, e.pid, e.message, e.raw,
        JSON.stringify(flags), score,
        crypto.createHash("sha256")
          .update(process.env.KOJIE_API_KEY ?? "")
          .digest("hex")
          .slice(0, 8),
      ]
    );
    const out = { ...e, id: String(row.rows[0].id), threat_score: score, flags, created_at: row.rows[0].created_at };
    inserted.push(out);
    broadcastLog(out);
  }

  res.json({ ok: true, inserted: inserted.length, entries: inserted });
});

// ── GET /hn-logs/stream  (SSE live feed — protected) ──────────────────────

protectedRouter.get("/hn-logs/stream", requireAuth, async (_req: Request, res: Response) => {
  await hnlTableReady;

  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Replay last 25 entries on connect
  try {
    const seed = await pool.query(
      `SELECT id, source_ip, source_host, facility, severity, process_name, pid,
              message, flags, threat_score, created_at
       FROM lsoa_hn_log_entries
       ORDER BY created_at DESC LIMIT 25`
    );
    for (const row of seed.rows.reverse()) {
      res.write(`data: ${JSON.stringify({ ...row, id: String(row.id) })}\n\n`);
    }
  } catch { /* no replay on error */ }

  // Heartbeat every 15s
  const heartbeat = setInterval(() => {
    try { res.write(": heartbeat\n\n"); } catch { clearInterval(heartbeat); }
  }, 15_000);

  sseClients.add(res);

  res.on("close", () => {
    sseClients.delete(res);
    clearInterval(heartbeat);
  });
});

// ── GET /hn-logs/entries  (paginated log browser — protected) ──────────────

protectedRouter.get("/hn-logs/entries", requireAuth, async (req: Request, res: Response) => {
  await hnlTableReady;

  const limit    = Math.min(parseInt(String(req.query.limit  ?? 50)),  200);
  const offset   = parseInt(String(req.query.offset ?? 0));
  const severity = req.query.severity as string | undefined;
  const minScore = parseInt(String(req.query.min_threat ?? 0));
  const source   = req.query.source_ip as string | undefined;

  const conditions: string[] = ["threat_score >= $1"];
  const params: unknown[] = [minScore];
  let p = 2;

  if (severity) { conditions.push(`severity = $${p++}`); params.push(severity); }
  if (source)   { conditions.push(`source_ip = $${p++}`); params.push(source); }

  const where = conditions.join(" AND ");
  params.push(limit, offset);

  const [rows, total] = await Promise.all([
    pool.query(
      `SELECT id, source_ip, source_host, facility, severity, process_name, pid,
              message, flags, threat_score, created_at
       FROM lsoa_hn_log_entries
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      params
    ),
    pool.query(
      `SELECT COUNT(*) FROM lsoa_hn_log_entries WHERE ${where}`,
      params.slice(0, -2)
    ),
  ]);

  res.json({
    entries: rows.rows.map((r: Record<string, unknown>) => ({ ...r, id: String(r["id"]) })),
    total:   parseInt(total.rows[0].count),
    limit,
    offset,
  });
});

// ── GET /hn-logs/threats  (threat digest — protected) ─────────────────────

protectedRouter.get("/hn-logs/threats", requireAuth, async (_req: Request, res: Response) => {
  await hnlTableReady;

  const [topSources, recentHigh, distribution, summary] = await Promise.all([
    pool.query(`
      SELECT source_ip, COUNT(*) AS hit_count, MAX(threat_score) AS max_score,
             ARRAY_AGG(DISTINCT flags->0::text ORDER BY flags->0::text) AS flag_types
      FROM lsoa_hn_log_entries
      WHERE threat_score >= 30 AND created_at > NOW() - INTERVAL '24 hours'
      GROUP BY source_ip
      ORDER BY max_score DESC, hit_count DESC
      LIMIT 10
    `),
    pool.query(`
      SELECT id, source_ip, source_host, severity, process_name, message,
             flags, threat_score, created_at
      FROM lsoa_hn_log_entries
      WHERE threat_score >= 60
      ORDER BY created_at DESC LIMIT 20
    `),
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE threat_score >= 80)  AS critical,
        COUNT(*) FILTER (WHERE threat_score >= 60 AND threat_score < 80) AS high,
        COUNT(*) FILTER (WHERE threat_score >= 30 AND threat_score < 60) AS medium,
        COUNT(*) FILTER (WHERE threat_score  < 30)                        AS low,
        COUNT(*)                                                           AS total
      FROM lsoa_hn_log_entries
      WHERE created_at > NOW() - INTERVAL '24 hours'
    `),
    pool.query(`
      SELECT COUNT(*) AS total_entries,
             MAX(created_at) AS last_seen,
             MIN(created_at) AS first_seen,
             COUNT(DISTINCT source_ip) AS unique_sources
      FROM lsoa_hn_log_entries
    `),
  ]);

  res.json({
    digest: {
      top_threat_sources: topSources.rows,
      recent_high_score:  recentHigh.rows.map((r: Record<string, unknown>) => ({ ...r, id: String(r["id"]) })),
      distribution_24h:   distribution.rows[0],
    },
    summary: summary.rows[0],
    generated_at: new Date().toISOString(),
  });
});

// ── POST /hn-logs/analyze  (FDA-powered analysis — protected) ─────────────

protectedRouter.post("/hn-logs/analyze", requireAuth, async (req: Request, res: Response) => {
  await hnlTableReady;

  const windowMinutes = parseInt(String(req.body?.window_minutes ?? 60));
  const minScore      = parseInt(String(req.body?.min_threat ?? 0));

  // Pull the log window
  const logs = await pool.query(
    `SELECT severity, process_name, message, flags, threat_score, created_at, source_ip
     FROM lsoa_hn_log_entries
     WHERE created_at > NOW() - ($1 || ' minutes')::interval
       AND threat_score >= $2
     ORDER BY threat_score DESC, created_at DESC
     LIMIT 100`,
    [windowMinutes, minScore]
  );

  if (logs.rows.length === 0) {
    res.json({ ok: true, analysis: "No log entries in the selected time window. Try expanding the window or lowering the threat threshold.", entries_analyzed: 0 });
    return;
  }

  // Build a structured summary for FDA inference
  const summary = logs.rows.map((r: Record<string, unknown>) =>
    `[${r["threat_score"]}] ${String(r["severity"] ?? "").toUpperCase()} | ${String(r["source_ip"] ?? "unknown")} | ${String(r["process_name"] ?? "-")} | ${String(r["message"] ?? "")}`
  ).join("\n");

  const prompt = `You are a home network security analyst reviewing log entries from a sovereign home network Pi.

The following ${logs.rows.length} log entries were collected in the last ${windowMinutes} minutes (threat score 0-100 shown first):

${summary}

Provide a structured threat assessment:
1. SUMMARY: What is the overall threat posture of this network in 2-3 sentences?
2. TOP THREATS: List the top 3 specific threats identified with evidence from the logs.
3. LIKELY SOURCES: Which IP addresses or processes are most suspicious and why?
4. RECOMMENDED ACTIONS: Concrete, actionable next steps (firewall rule, block IP, patch, investigate).
5. FALSE POSITIVES: Which entries are likely benign and why?

Be specific, concise, and actionable. Do not use generic security platitudes.`;

  // Try FDA inference (Ollama → OpenAI fallback)
  let analysis = "";
  try {
    const ollamaUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
    const resp = await fetch(`${ollamaUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gemma3:4b", prompt, stream: false }),
      signal: AbortSignal.timeout(20_000),
    });
    if (resp.ok) {
      const j = await resp.json() as { response?: string };
      analysis = j.response ?? "";
    }
  } catch { /* fall through to OpenAI */ }

  if (!analysis) {
    try {
      const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
      const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
      if (openaiBase && openaiKey) {
        const resp = await fetch(`${openaiBase}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
            max_tokens: 800,
          }),
          signal: AbortSignal.timeout(25_000),
        });
        if (resp.ok) {
          const j = await resp.json() as { choices?: Array<{ message?: { content?: string } }> };
          analysis = j.choices?.[0]?.message?.content ?? "";
        }
      }
    } catch { /* both failed */ }
  }

  if (!analysis) {
    // Return structured summary without AI if both fail
    const flagCounts: Record<string, number> = {};
    for (const r of logs.rows) {
      for (const f of (r.flags as string[])) { flagCounts[f] = (flagCounts[f] ?? 0) + 1; }
    }
    analysis = `[Offline analysis — Ollama and OpenAI unavailable]\n\n`
      + `Analyzed ${logs.rows.length} entries.\n`
      + `Top flags: ${Object.entries(flagCounts).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`${k}(${v})`).join(", ")}\n`
      + `Highest threat score: ${logs.rows[0]?.threat_score ?? 0}\n`
      + `Most active source: ${logs.rows[0]?.source_ip ?? "unknown"}`;
  }

  // CRTA seal on the analysis
  const seal = crypto.createHmac("sha256", process.env.SESSION_SECRET ?? "hnl-seal")
    .update(analysis + new Date().toISOString().slice(0, 16))
    .digest("hex")
    .slice(0, 16);

  res.json({
    ok:               true,
    analysis,
    entries_analyzed: logs.rows.length,
    window_minutes:   windowMinutes,
    seal_tag:         `HNLD-${seal}`,
    generated_at:     new Date().toISOString(),
  });
});

// ── GET /hn-logs/status  (connection health — protected) ───────────────────

protectedRouter.get("/hn-logs/status", requireAuth, async (_req: Request, res: Response) => {
  await hnlTableReady;

  const stats = await pool.query(`
    SELECT COUNT(*)                                                      AS total_entries,
           COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1h')   AS last_hour,
           COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24h')  AS last_24h,
           MAX(created_at)                                               AS last_ingest,
           COUNT(DISTINCT source_ip)                                     AS unique_sources,
           COUNT(*) FILTER (WHERE threat_score >= 60)                   AS high_threats_total
    FROM lsoa_hn_log_entries
  `);

  res.json({
    ok: true,
    live_sse_clients: sseClients.size,
    ...stats.rows[0],
    ingest_endpoint:  "/hn-logs/ingest",
    stream_endpoint:  "/hn-logs/stream",
    system:           "FAM-HNL GP-#2380–#2384",
  });
});

export { publicRouter as hnlPublicRouter, protectedRouter as hnlProtectedRouter };
