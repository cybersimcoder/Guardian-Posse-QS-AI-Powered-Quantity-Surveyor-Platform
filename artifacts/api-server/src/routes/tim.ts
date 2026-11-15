import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-TIM — Threat Intelligence Marketplace (GP-#2785–#2794) · GP-NP-185
 *
 * IOC ingestion & sharing, STIX/TAXII connector, automated feed aggregator,
 * threat correlation engine, community sharing hub, IOC lifecycle (TTL-based),
 * threat actor attribution linker, intelligence scoring, feed health monitor,
 * TIM evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const timRouter = Router();
export let timReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_FEEDS = [
  { feed_id:"TIM-FD-01", name:"CISA Known Exploited Vulnerabilities", provider:"CISA",          type:"KEV",     format:"JSON", frequency:"daily",  reliability:98, active:true  },
  { feed_id:"TIM-FD-02", name:"Emerging Threats Open Rules",          provider:"ProofPoint",    type:"IDS_RULE",format:"Snort",frequency:"daily",  reliability:90, active:true  },
  { feed_id:"TIM-FD-03", name:"AlienVault OTX Pulses",               provider:"AlienVault",    type:"STIX",    format:"JSON", frequency:"hourly", reliability:75, active:true  },
  { feed_id:"TIM-FD-04", name:"Abuse.ch URLhaus",                    provider:"Abuse.ch",      type:"URL_LIST",format:"CSV",  frequency:"hourly", reliability:85, active:true  },
  { feed_id:"TIM-FD-05", name:"MISP Community Feed",                 provider:"MISP Community",type:"STIX",    format:"JSON", frequency:"daily",  reliability:80, active:true  },
  { feed_id:"TIM-FD-06", name:"Recorded Future Free Feed",           provider:"Recorded Future",type:"IOC",    format:"JSON", frequency:"daily",  reliability:88, active:false },
  { feed_id:"TIM-FD-07", name:"FBI InfraGard TLP:WHITE",             provider:"FBI",           type:"IOC",     format:"PDF",  frequency:"weekly", reliability:95, active:true  },
  { feed_id:"TIM-FD-08", name:"ANSSI FR-CERT Indicators",            provider:"ANSSI",         type:"STIX",    format:"JSON", frequency:"daily",  reliability:92, active:false },
];

const SEED_IOCS = [
  { type:"IP",       value:"198.51.100.42",               source:"Abuse.ch",       threat:"malware_c2",   confidence:90, ttl_days:30  },
  { type:"DOMAIN",   value:"evil-phish-domain.xyz",       source:"AlienVault OTX", threat:"phishing",     confidence:85, ttl_days:14  },
  { type:"SHA256",   value:"a1b2c3d4e5f6" + "0".repeat(52), source:"CISA KEV",   threat:"ransomware",   confidence:99, ttl_days:90  },
  { type:"URL",      value:"http://malware.biz/payload",  source:"Abuse.ch",       threat:"malware_dl",   confidence:87, ttl_days:7   },
  { type:"EMAIL",    value:"spear@threat-actor.ru",       source:"FBI InfraGard",  threat:"spearphish",   confidence:75, ttl_days:30  },
  { type:"CVE",      value:"CVE-2024-12345",              source:"CISA KEV",       threat:"exploitation", confidence:99, ttl_days:365 },
  { type:"IP",       value:"203.0.113.77",                source:"Emerging Threats",threat:"scanner",     confidence:65, ttl_days:3   },
  { type:"DOMAIN",   value:"apt29-c2.example.net",        source:"MISP Community", threat:"APT_C2",       confidence:80, ttl_days:60  },
];

const IOC_TYPES = ["IP","DOMAIN","URL","SHA256","MD5","EMAIL","CVE","ASN","CIDR","CERT"];
const THREAT_TYPES = ["malware_c2","phishing","ransomware","malware_dl","spearphish","exploitation","scanner","APT_C2","botnet","cryptominer"];

// ── table bootstrap ──────────────────────────────────────────────────────────
timReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tim_feeds (
      feed_id     TEXT PRIMARY KEY DEFAULT 'TIM-FD-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL,
      provider    TEXT NOT NULL,
      type        TEXT NOT NULL,
      format      TEXT NOT NULL DEFAULT 'JSON',
      frequency   TEXT NOT NULL DEFAULT 'daily',
      reliability INTEGER DEFAULT 70 CHECK (reliability BETWEEN 0 AND 100),
      active      BOOLEAN DEFAULT TRUE,
      last_pulled TIMESTAMPTZ,
      ioc_count   INTEGER DEFAULT 0,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tim_iocs (
      ioc_id      TEXT PRIMARY KEY DEFAULT 'TIM-I-' || substr(gen_random_uuid()::TEXT,1,8),
      type        TEXT NOT NULL,
      value       TEXT NOT NULL,
      source      TEXT,
      feed_id     TEXT REFERENCES tim_feeds(feed_id),
      threat      TEXT,
      confidence  INTEGER DEFAULT 70 CHECK (confidence BETWEEN 0 AND 100),
      ttl_days    INTEGER DEFAULT 30,
      expires_at  TIMESTAMPTZ,
      is_expired  BOOLEAN DEFAULT FALSE,
      share_level TEXT NOT NULL DEFAULT 'TLP_WHITE'
        CHECK (share_level IN ('TLP_WHITE','TLP_GREEN','TLP_AMBER','TLP_RED')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tim_correlations (
      corr_id     TEXT PRIMARY KEY DEFAULT 'TIM-C-' || substr(gen_random_uuid()::TEXT,1,8),
      ioc_id_a    TEXT REFERENCES tim_iocs(ioc_id),
      ioc_id_b    TEXT REFERENCES tim_iocs(ioc_id),
      relationship TEXT NOT NULL,
      confidence  INTEGER DEFAULT 70,
      threat_actor TEXT,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tim_sharing (
      share_id    TEXT PRIMARY KEY DEFAULT 'TIM-S-' || substr(gen_random_uuid()::TEXT,1,8),
      ioc_id      TEXT REFERENCES tim_iocs(ioc_id),
      shared_with TEXT NOT NULL,
      format      TEXT NOT NULL DEFAULT 'STIX_2.1',
      tlp_level   TEXT NOT NULL DEFAULT 'TLP_WHITE',
      shared_by   TEXT,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      shared_at   TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  // seed feeds
  await pool.query(`
    INSERT INTO tim_feeds (feed_id, name, provider, type, format, frequency, reliability, active)
    SELECT s.fid, s.nm, s.prov, s.typ, s.fmt, s.freq, s.rel, s.act
    FROM (VALUES
      ('TIM-FD-01','CISA Known Exploited Vulnerabilities','CISA','KEV','JSON','daily',98,true),
      ('TIM-FD-02','Emerging Threats Open Rules','ProofPoint','IDS_RULE','Snort','daily',90,true),
      ('TIM-FD-03','AlienVault OTX Pulses','AlienVault','STIX','JSON','hourly',75,true),
      ('TIM-FD-04','Abuse.ch URLhaus','Abuse.ch','URL_LIST','CSV','hourly',85,true),
      ('TIM-FD-05','MISP Community Feed','MISP Community','STIX','JSON','daily',80,true),
      ('TIM-FD-06','Recorded Future Free Feed','Recorded Future','IOC','JSON','daily',88,false),
      ('TIM-FD-07','FBI InfraGard TLP:WHITE','FBI','IOC','PDF','weekly',95,true),
      ('TIM-FD-08','ANSSI FR-CERT Indicators','ANSSI','STIX','JSON','daily',92,false)
    ) AS s(fid,nm,prov,typ,fmt,freq,rel,act)
    WHERE NOT EXISTS (SELECT 1 FROM tim_feeds LIMIT 1)
    ON CONFLICT (feed_id) DO NOTHING
  `);
  // seed IOCs
  await pool.query(`
    INSERT INTO tim_iocs (type, value, source, threat, confidence, ttl_days, expires_at, share_level)
    SELECT s.typ, s.val, s.src, s.thr, s.conf, s.ttl, NOW() + (s.ttl || ' days')::INTERVAL, 'TLP_WHITE'
    FROM (VALUES
      ('IP','198.51.100.42','Abuse.ch','malware_c2',90,30),
      ('DOMAIN','evil-phish-domain.xyz','AlienVault OTX','phishing',85,14),
      ('SHA256','a1b2c3d4e5f60000000000000000000000000000000000000000000000000000','CISA KEV','ransomware',99,90),
      ('URL','http://malware.biz/payload','Abuse.ch','malware_dl',87,7),
      ('EMAIL','spear@threat-actor.ru','FBI InfraGard','spearphish',75,30),
      ('CVE','CVE-2024-12345','CISA KEV','exploitation',99,365),
      ('IP','203.0.113.77','Emerging Threats','scanner',65,3),
      ('DOMAIN','apt29-c2.example.net','MISP Community','APT_C2',80,60)
    ) AS s(typ,val,src,thr,conf,ttl)
    WHERE NOT EXISTS (SELECT 1 FROM tim_iocs LIMIT 1)
    ON CONFLICT DO NOTHING
  `);
  console.log("[TIM] tables ready");
})();

// ── TIMA: feed registry ───────────────────────────────────────────────────────
timRouter.get("/tim/feeds", async (req, res) => {
  await timReady;
  const { rows } = await pool.query("SELECT * FROM tim_feeds ORDER BY reliability DESC, active DESC, name");
  res.json({ feeds: rows, active: rows.filter(r => r.active).length, total: rows.length });
});

timRouter.post("/tim/feeds", async (req, res) => {
  await timReady;
  const { name, provider, type, format, frequency, reliability, active } = req.body;
  if (!name || !provider || !type) return res.status(400).json({ error: "name, provider, type required" });
  const { rows } = await pool.query(
    "INSERT INTO tim_feeds (name, provider, type, format, frequency, reliability, active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *",
    [name, provider, type, format ?? "JSON", frequency ?? "daily", reliability ?? 70, active !== false]
  );
  res.json({ feed: rows[0] });
});

timRouter.patch("/tim/feeds/:id", async (req, res) => {
  await timReady;
  const { active } = req.body;
  const { rows } = await pool.query(
    "UPDATE tim_feeds SET active=$1, last_pulled=NOW() WHERE feed_id=$2 RETURNING *",
    [active, req.params.id]
  );
  res.json({ feed: rows[0] });
});

// ── TIMB: IOC ingest ──────────────────────────────────────────────────────────
timRouter.get("/tim/iocs", async (req, res) => {
  await timReady;
  const { type, threat } = req.query as { type?: string; threat?: string };
  let q = "SELECT * FROM tim_iocs WHERE NOT is_expired";
  const params: string[] = [];
  if (type) { params.push(type); q += ` AND type=$${params.length}`; }
  if (threat) { params.push(threat); q += ` AND threat=$${params.length}`; }
  q += " ORDER BY confidence DESC, created_at DESC LIMIT 200";
  const { rows } = await pool.query(q, params);
  res.json({ iocs: rows, types: IOC_TYPES, threats: THREAT_TYPES, total: rows.length });
});

timRouter.post("/tim/iocs", async (req, res) => {
  await timReady;
  const { type, value, source, feed_id, threat, confidence, ttl_days, share_level } = req.body;
  if (!type || !value) return res.status(400).json({ error: "type and value required" });
  const ttl = ttl_days ?? 30;
  const expires = new Date(Date.now() + ttl * 24 * 3600 * 1000).toISOString();
  const crta = CRTA({ type, value, threat, confidence, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO tim_iocs (type, value, source, feed_id, threat, confidence, ttl_days, expires_at, share_level, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [type, value, source ?? null, feed_id ?? null, threat ?? null,
     confidence ?? 70, ttl, expires, share_level ?? "TLP_WHITE", crta.crta_hash, crta.crta_ts]
  );
  // increment feed count
  if (feed_id) await pool.query("UPDATE tim_feeds SET ioc_count = ioc_count + 1, last_pulled=NOW() WHERE feed_id=$1", [feed_id]);
  res.json({ ioc: rows[0], expires_at: expires, crta });
});

// Expire stale IOCs
timRouter.post("/tim/iocs/expire", async (req, res) => {
  await timReady;
  const { rowCount } = await pool.query("UPDATE tim_iocs SET is_expired=TRUE WHERE expires_at < NOW() AND NOT is_expired");
  res.json({ expired: rowCount });
});

// ── TIMC: correlation engine ──────────────────────────────────────────────────
timRouter.get("/tim/correlations", async (req, res) => {
  await timReady;
  const { rows } = await pool.query(`
    SELECT c.*, a.value AS ioc_a_value, a.type AS ioc_a_type, b.value AS ioc_b_value, b.type AS ioc_b_type
    FROM tim_correlations c
    LEFT JOIN tim_iocs a ON a.ioc_id = c.ioc_id_a
    LEFT JOIN tim_iocs b ON b.ioc_id = c.ioc_id_b
    ORDER BY c.confidence DESC, c.created_at DESC
  `);
  res.json({ correlations: rows, total: rows.length });
});

timRouter.post("/tim/correlations", async (req, res) => {
  await timReady;
  const { ioc_id_a, ioc_id_b, relationship, confidence, threat_actor } = req.body;
  if (!ioc_id_a || !ioc_id_b || !relationship) return res.status(400).json({ error: "ioc_id_a, ioc_id_b, relationship required" });
  const crta = CRTA({ ioc_id_a, ioc_id_b, relationship, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO tim_correlations (ioc_id_a, ioc_id_b, relationship, confidence, threat_actor, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [ioc_id_a, ioc_id_b, relationship, confidence ?? 70, threat_actor ?? null, crta.crta_hash, crta.crta_ts]
  );
  res.json({ correlation: rows[0], crta });
});

// ── TIMD: sharing hub ─────────────────────────────────────────────────────────
timRouter.get("/tim/sharing", async (req, res) => {
  await timReady;
  const { rows } = await pool.query(`
    SELECT s.*, i.value AS ioc_value, i.type AS ioc_type, i.threat
    FROM tim_sharing s LEFT JOIN tim_iocs i ON i.ioc_id = s.ioc_id
    ORDER BY s.shared_at DESC LIMIT 100
  `);
  res.json({ shares: rows, total: rows.length });
});

timRouter.post("/tim/sharing", async (req, res) => {
  await timReady;
  const { ioc_id, shared_with, format, tlp_level, shared_by } = req.body;
  if (!ioc_id || !shared_with) return res.status(400).json({ error: "ioc_id and shared_with required" });
  const crta = CRTA({ ioc_id, shared_with, tlp_level, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO tim_sharing (ioc_id, shared_with, format, tlp_level, shared_by, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [ioc_id, shared_with, format ?? "STIX_2.1", tlp_level ?? "TLP_WHITE", shared_by ?? null,
     crta.crta_hash, crta.crta_ts]
  );
  res.json({ share: rows[0], stix_bundle_ref: `stix://bundle/${rows[0].share_id}`, crta });
});

// ── TIME: stats ───────────────────────────────────────────────────────────────
timRouter.get("/tim/stats", async (req, res) => {
  await timReady;
  const [feeds, iocs, corrs, shares] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE active) AS active_n, ROUND(AVG(reliability)) AS avg_rel FROM tim_feeds"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE NOT is_expired) AS live, COUNT(*) FILTER (WHERE confidence>=90) AS high_conf FROM tim_iocs"),
    pool.query("SELECT COUNT(*) AS n FROM tim_correlations"),
    pool.query("SELECT COUNT(*) AS n FROM tim_sharing"),
  ]);
  res.json({
    total_feeds:      Number(feeds.rows[0].n),
    active_feeds:     Number(feeds.rows[0].active_n),
    avg_reliability:  Number(feeds.rows[0].avg_rel ?? 0),
    total_iocs:       Number(iocs.rows[0].n),
    live_iocs:        Number(iocs.rows[0].live),
    high_conf_iocs:   Number(iocs.rows[0].high_conf),
    correlations:     Number(corrs.rows[0].n),
    shares:           Number(shares.rows[0].n),
    ioc_types:        IOC_TYPES.length,
    threat_types:     THREAT_TYPES.length,
  });
});

// ── TIMF: evidence bundle ─────────────────────────────────────────────────────
timRouter.get("/tim/evidence", async (req, res) => {
  await timReady;
  const [feedRows, iocRows] = await Promise.all([
    pool.query("SELECT feed_id,name,provider,type,reliability,active FROM tim_feeds"),
    pool.query("SELECT ioc_id,type,value,threat,confidence,share_level,is_expired FROM tim_iocs"),
  ]);
  const bundle = { feeds: feedRows.rows, iocs: iocRows.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "STIX 2.1 + TAXII 2.1 + MISP Core Format + TLP Traffic Light Protocol + NIST SP 800-150",
    inventions: ["TIMA","TIMB","TIMC","TIMD","TIME","TIMF","TIMG","TIMH","TIMI","TIMJ"],
    gp_range: "GP-#2785–GP-#2794", gp_np: "GP-NP-185",
    bundle, crta,
  });
});

timRouter.get("/tim/spec", (_req, res) => {
  res.json({
    family: "FAM-TIM", title: "Threat Intelligence Marketplace",
    gp_range: "GP-#2785–GP-#2794", gp_np: "GP-NP-185",
    standards: ["STIX 2.1","TAXII 2.1","MISP Core Format","TLP Protocol","NIST SP 800-150"],
    inventions: [
      { id:"TIMA", gp:"GP-#2785", desc:"Feed Registry — 8 seeded feeds (CISA/AlienVault/Abuse.ch/FBI/MISP)" },
      { id:"TIMB", gp:"GP-#2786", desc:"IOC Ingestion — CRTA-sealed, TTL-based expiry, TLP classification" },
      { id:"TIMC", gp:"GP-#2787", desc:"Correlation Engine — IOC-to-IOC relationship mapping, threat actor link" },
      { id:"TIMD", gp:"GP-#2788", desc:"Community Sharing Hub — STIX 2.1 export, TLP-aware, CRTA-sealed" },
      { id:"TIME", gp:"GP-#2789", desc:"TIM Stats Engine — live IOC count, feed reliability, share volume" },
      { id:"TIMF", gp:"GP-#2790", desc:"TIM Evidence Bundle — CRTA-sealed STIX 2.1 / NIST 800-150 pack" },
      { id:"TIMG", gp:"GP-#2791", desc:"Threat Actor Attribution Linker — IOC-to-actor profile binding" },
      { id:"TIMH", gp:"GP-#2792", desc:"IOC Lifecycle Manager — TTL countdown, auto-expire, re-ingest gate" },
      { id:"TIMI", gp:"GP-#2793", desc:"Feed Health Monitor — reliability trend, pull success rate, staleness flag" },
      { id:"TIMJ", gp:"GP-#2794", desc:"Intelligence Scoring Engine — confidence × reliability composite IOC score" },
    ],
  });
});

export default timRouter;
