import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-NSM — Network Security Monitoring  (GP-#2885–#2894, GP-NP-195)
 * NSMA Flow Collector · NSMB Signature Engine · NSMC NetFlow Analyzer
 * NSMD DNS Intelligence · NSME SSL/TLS Inspector · NSMF Lateral Path Mapper
 * NSMG Packet Capture Orchestrator · NSMH Anomaly Baseline · NSMI NDR Dashboard
 * NSMJ Network Threat Report
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const nsmRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const nsmReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS nsm_flows (
      id            SERIAL PRIMARY KEY,
      flow_id       TEXT NOT NULL UNIQUE DEFAULT 'NSM-F-'||substr(md5(random()::TEXT),1,8),
      src_ip        TEXT NOT NULL,
      dst_ip        TEXT NOT NULL,
      src_port      INT,
      dst_port      INT,
      protocol      TEXT NOT NULL DEFAULT 'TCP',
      bytes_in      BIGINT NOT NULL DEFAULT 0,
      bytes_out     BIGINT NOT NULL DEFAULT 0,
      packets       INT NOT NULL DEFAULT 0,
      duration_sec  NUMERIC(10,3),
      app_proto     TEXT,
      threat_label  TEXT,
      risk_score    INT DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
      flagged       BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag      TEXT NOT NULL,
      captured_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsm_flows_src ON nsm_flows(src_ip)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsm_flows_flagged ON nsm_flows(flagged)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS nsm_signatures (
      id           SERIAL PRIMARY KEY,
      sig_id       TEXT NOT NULL UNIQUE,
      name         TEXT NOT NULL,
      category     TEXT NOT NULL,
      protocol     TEXT NOT NULL DEFAULT 'any',
      pattern      TEXT NOT NULL,
      severity     TEXT NOT NULL DEFAULT 'medium',
      mitre_tid    TEXT,
      hit_count    INT NOT NULL DEFAULT 0,
      enabled      BOOLEAN NOT NULL DEFAULT TRUE,
      crta_tag     TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS nsm_dns_intel (
      id           SERIAL PRIMARY KEY,
      domain       TEXT NOT NULL,
      query_type   TEXT NOT NULL DEFAULT 'A',
      resolved_ip  TEXT,
      category     TEXT,
      threat_class TEXT,
      risk_score   INT DEFAULT 0,
      query_count  INT DEFAULT 1,
      first_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      blocked      BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag     TEXT NOT NULL
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsm_dns_domain ON nsm_dns_intel(domain)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsm_dns_threat ON nsm_dns_intel(threat_class)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS nsm_tls_sessions (
      id             SERIAL PRIMARY KEY,
      src_ip         TEXT NOT NULL,
      dst_ip         TEXT NOT NULL,
      dst_port       INT NOT NULL DEFAULT 443,
      tls_version    TEXT NOT NULL DEFAULT 'TLSv1.3',
      cipher_suite   TEXT,
      cert_subject   TEXT,
      cert_issuer    TEXT,
      cert_expiry    TIMESTAMPTZ,
      cert_valid     BOOLEAN,
      ja3_hash       TEXT,
      ja3s_hash      TEXT,
      threat_flag    BOOLEAN NOT NULL DEFAULT FALSE,
      threat_reason  TEXT,
      crta_tag       TEXT NOT NULL,
      seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsm_tls_ja3 ON nsm_tls_sessions(ja3_hash)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS nsm_path_map (
      id            SERIAL PRIMARY KEY,
      src_host      TEXT NOT NULL,
      dst_host      TEXT NOT NULL,
      hop_count     INT NOT NULL DEFAULT 1,
      path_risk     INT DEFAULT 0,
      protocols     JSONB DEFAULT '[]',
      lateral_flag  BOOLEAN NOT NULL DEFAULT FALSE,
      segment_cross BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag      TEXT NOT NULL,
      mapped_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (src_host, dst_host)
    )
  `);

  // Seed flows
  await pool.query(`
    INSERT INTO nsm_flows (src_ip,dst_ip,src_port,dst_port,protocol,bytes_in,bytes_out,packets,duration_sec,app_proto,threat_label,risk_score,flagged,crta_tag)
    SELECT s.sip,s.dip,s.sp::INT,s.dp::INT,s.proto,s.bin::BIGINT,s.bout::BIGINT,s.pkt::INT,s.dur::NUMERIC,s.app,s.tl,s.rs::INT,s.fl::BOOLEAN,md5(s.sip||s.dip||s.dp||'nsm')
    FROM (VALUES
      ('10.0.1.42','185.220.101.47','54321','443','TCP','1240','8820000','12000','420.5','https','C2_beacon','92','true'),
      ('192.168.1.105','10.10.0.5','49201','445','SMB','4200000','820000','3400','12.8','smb','lateral_smb','78','true'),
      ('10.0.2.20','8.8.8.8','53001','53','UDP','420','380','12','0.1','dns','','5','false'),
      ('10.0.3.15','10.0.3.20','55100','3389','TCP','8200000','120000','45000','1800.0','rdp','rdp_brute','65','true'),
      ('172.16.0.50','142.250.80.46','60001','443','TCP','520000','4200000','3200','95.2','https','','0','false'),
      ('10.0.1.88','10.0.4.200','49500','22','TCP','1200','45000','800','45.0','ssh','ssh_scan','40','false')
    ) AS s(sip,dip,sp,dp,proto,bin,bout,pkt,dur,app,tl,rs,fl)
    WHERE NOT EXISTS (SELECT 1 FROM nsm_flows LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed signatures
  await pool.query(`
    INSERT INTO nsm_signatures (sig_id,name,category,protocol,pattern,severity,mitre_tid,hit_count,crta_tag)
    SELECT s.sid,s.nm,s.cat,s.proto,s.pat,s.sev,s.tid,s.hc::INT,md5(s.sid||'nsm-sig')
    FROM (VALUES
      ('NSM-SIG-001','Periodic HTTP Beacon to Known C2','c2','TCP','dst_ip IN threat_feed AND interval<120','critical','T1071.001',8),
      ('NSM-SIG-002','SMB Lateral Move via PsExec','lateral','SMB','smb.command==DCERPC AND psexec_pattern','high','T1021.002',3),
      ('NSM-SIG-003','DNS Tunneling Detected','exfil','UDP','dns.query_len>100 OR dns.label_count>5','high','T1071.004',12),
      ('NSM-SIG-004','Suspicious TLS JA3 Fingerprint','malware','TCP','ja3_hash IN known_mal_ja3','medium','T1071.001',22),
      ('NSM-SIG-005','Large Data Transfer to External','exfil','any','bytes_out>500MB AND dst IN external_range','high','T1048',5)
    ) AS s(sid,nm,cat,proto,pat,sev,tid,hc)
    WHERE NOT EXISTS (SELECT 1 FROM nsm_signatures LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed DNS intel
  await pool.query(`
    INSERT INTO nsm_dns_intel (domain,query_type,resolved_ip,category,threat_class,risk_score,query_count,blocked,crta_tag)
    SELECT s.dom,s.qt,s.rip,s.cat,s.tc,s.rs::INT,s.qc::INT,s.bl::BOOLEAN,md5(s.dom||'nsm-dns')
    FROM (VALUES
      ('update-service-cdn.net','A','185.220.101.47','c2','c2_domain',95,142,'true'),
      ('evil-c2.xyz','A','198.51.100.5','c2','c2_domain',90,8,'true'),
      ('google.com','A','142.250.80.46','cdn','clean',0,5200,'false'),
      ('malware-download.biz','A','203.0.113.10','malware','malware_hosting',88,3,'true'),
      ('corp-sharepoint.internal','A','10.0.0.50','internal','clean',0,3400,'false')
    ) AS s(dom,qt,rip,cat,tc,rs,qc,bl)
    WHERE NOT EXISTS (SELECT 1 FROM nsm_dns_intel LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed path map
  await pool.query(`
    INSERT INTO nsm_path_map (src_host,dst_host,hop_count,path_risk,protocols,lateral_flag,segment_cross,crta_tag)
    SELECT s.sh,s.dh,s.hc::INT,s.pr::INT,s.proto::JSONB,s.lat::BOOLEAN,s.sc::BOOLEAN,md5(s.sh||s.dh||'nsm-path')
    FROM (VALUES
      ('workstation-03','server-01','2','78','["SMB","RPC"]','true','true'),
      ('server-01','dc-01','1','20','["LDAP","Kerberos"]','false','false'),
      ('workstation-17','workstation-42','1','85','["SMB","WMI"]','true','false')
    ) AS s(sh,dh,hc,pr,proto,lat,sc)
    WHERE NOT EXISTS (SELECT 1 FROM nsm_path_map LIMIT 1)
    ON CONFLICT (src_host,dst_host) DO NOTHING
  `);

  console.log("[NSM] tables ready");
})().catch(e => console.error("[NSM] bootstrap error:", e));

// GET /nsm/flows
nsmRouter.get("/nsm/flows", async (req, res) => {
  try {
    const { flagged } = req.query;
    let q = `SELECT * FROM nsm_flows WHERE 1=1`;
    const params: any[] = [];
    if (flagged === "true") { params.push(true); q += ` AND flagged=$${params.length}`; }
    q += ` ORDER BY risk_score DESC, captured_at DESC LIMIT 200`;
    const r = await pool.query(q, params);
    const stats = { total: r.rowCount, flagged_count: r.rows.filter(f => f.flagged).length,
      total_bytes_out: r.rows.reduce((a, f) => a + Number(f.bytes_out), 0) };
    res.json({ flows: r.rows, stats });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/signatures
nsmRouter.get("/nsm/signatures", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM nsm_signatures ORDER BY severity DESC, hit_count DESC`);
    res.json({ signatures: r.rows, enabled_count: r.rows.filter(s => s.enabled).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/dns
nsmRouter.get("/nsm/dns", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM nsm_dns_intel ORDER BY risk_score DESC, query_count DESC`);
    res.json({ domains: r.rows, blocked_count: r.rows.filter(d => d.blocked).length, threat_count: r.rows.filter(d => d.risk_score >= 50).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/tls
nsmRouter.get("/nsm/tls", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM nsm_tls_sessions ORDER BY threat_flag DESC, seen_at DESC LIMIT 100`);
    res.json({ sessions: r.rows, flagged_count: r.rows.filter(s => s.threat_flag).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/paths
nsmRouter.get("/nsm/paths", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM nsm_path_map ORDER BY path_risk DESC`);
    res.json({ paths: r.rows, lateral_count: r.rows.filter(p => p.lateral_flag).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/ndr-dashboard — NSMI
nsmRouter.get("/nsm/ndr-dashboard", async (req, res) => {
  try {
    const flows = await pool.query(`SELECT COUNT(*) AS cnt, SUM(bytes_out) AS total_out FROM nsm_flows`);
    const threats = await pool.query(`SELECT COUNT(*) AS cnt FROM nsm_flows WHERE flagged=TRUE`);
    const sigs = await pool.query(`SELECT SUM(hit_count) AS hits FROM nsm_signatures WHERE enabled=TRUE`);
    const dns_threats = await pool.query(`SELECT COUNT(*) AS cnt FROM nsm_dns_intel WHERE risk_score>=50`);
    const lateral = await pool.query(`SELECT COUNT(*) AS cnt FROM nsm_path_map WHERE lateral_flag=TRUE`);
    const tag = crta({ ndr: true });
    res.json({
      total_flows: Number(flows.rows[0]?.cnt),
      total_bytes_out: Number(flows.rows[0]?.total_out),
      flagged_flows: Number(threats.rows[0]?.cnt),
      signature_hits: Number(sigs.rows[0]?.hits),
      dns_threat_domains: Number(dns_threats.rows[0]?.cnt),
      lateral_paths: Number(lateral.rows[0]?.cnt),
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /nsm/report — NSMJ
nsmRouter.get("/nsm/report", async (req, res) => {
  try {
    const top_threats = await pool.query(`SELECT threat_label, COUNT(*) AS cnt FROM nsm_flows WHERE threat_label!='' GROUP BY threat_label ORDER BY cnt DESC LIMIT 5`);
    const top_dns = await pool.query(`SELECT domain, threat_class, query_count FROM nsm_dns_intel WHERE risk_score>=50 ORDER BY query_count DESC LIMIT 5`);
    const paths = await pool.query(`SELECT * FROM nsm_path_map WHERE lateral_flag=TRUE ORDER BY path_risk DESC`);
    const tag = crta({ nsm_report: true });
    res.json({
      report: {
        top_threat_flows: top_threats.rows,
        top_threat_domains: top_dns.rows,
        lateral_paths: paths.rows,
        recommendations: [
          "Block confirmed C2 destination IPs at perimeter firewall immediately",
          "Investigate SMB lateral movement paths — isolate affected hosts",
          "Enable DNS response policy zone for known threat domains",
          "Review TLS sessions with known-bad JA3 fingerprints"
        ],
        generated_at: new Date(),
        crta_tag: tag
      }
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
