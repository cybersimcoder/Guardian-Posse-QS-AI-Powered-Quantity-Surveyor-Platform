import crypto from "node:crypto";
import { pool } from "@workspace/db";

const CISA_KEV_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";

interface CisaVuln {
  cveID: string;
  vendorProject: string;
  product: string;
  vulnerabilityName: string;
  dateAdded: string;
  shortDescription: string;
  requiredAction: string;
  dueDate: string;
  knownRansomwareCampaignUse: string;
  notes: string;
}

interface CisaKevResponse {
  vulnerabilities: CisaVuln[];
}

interface ControlMapping {
  framework: string;
  control_id: string;
  control_name: string;
  severity: string;
}

export function mapVulnToControls(vuln: CisaVuln): ControlMapping[] {
  const maps: ControlMapping[] = [];
  const desc = (vuln.shortDescription + " " + vuln.vulnerabilityName).toLowerCase();
  const isRansomware = vuln.knownRansomwareCampaignUse?.toLowerCase() === "known";

  maps.push({ framework: "CMMC",       control_id: "SI.L2-3.14.1", control_name: "Flaw Remediation",                       severity: "high" });
  maps.push({ framework: "FedRAMP",    control_id: "SI-2",     control_name: "Flaw Remediation",                       severity: "high" });
  // IEC candidates are withheld until an exact authoritative crosswalk is reviewed.
  maps.push({ framework: "NIST800-53", control_id: "RA-5",     control_name: "Vulnerability Monitoring and Scanning",  severity: "high" });

  if (isRansomware) {
    maps.push({ framework: "CMMC",       control_id: "IR.L2-3.6.2", control_name: "Incident Reporting",                  severity: "critical" });
    maps.push({ framework: "FedRAMP",    control_id: "IR-4",     control_name: "Incident Handling",                   severity: "critical" });
    maps.push({ framework: "NIST800-53", control_id: "CP-10",    control_name: "System Recovery and Reconstitution",  severity: "critical" });
  }

  if (/remote code exec|rce|arbitrary code/i.test(desc)) {
    maps.push({ framework: "CMMC",     control_id: "AC.L2-3.1.1", control_name: "Limit System Access",      severity: "critical" });
    maps.push({ framework: "FedRAMP",  control_id: "AC-3",     control_name: "Access Enforcement",       severity: "critical" });
  }

  if (/privilege escalat|local privilege|elevation of privilege/i.test(desc)) {
    maps.push({ framework: "CMMC",    control_id: "AC.L2-3.1.5", control_name: "Least Privilege", severity: "high" });
    maps.push({ framework: "FedRAMP", control_id: "AC-6",     control_name: "Least Privilege",  severity: "high" });
  }

  if (/authentication bypass|auth bypass|improper auth/i.test(desc)) {
    maps.push({ framework: "CMMC",     control_id: "IA.L2-3.5.2", control_name: "Authenticate Users",               severity: "critical" });
    maps.push({ framework: "FedRAMP",  control_id: "IA-2",     control_name: "Identification and Authentication",severity: "critical" });
  }

  if (/sql injection|sqli/i.test(desc)) {
    maps.push({ framework: "FedRAMP", control_id: "SI-10",    control_name: "Information Input Validation",severity: "high" });
  }

  if (/cross.site|xss|script inject/i.test(desc)) {
    maps.push({ framework: "FedRAMP", control_id: "SC-18", control_name: "Mobile Code", severity: "medium" });
  }

  if (/information disclosure|sensitive data|data leak/i.test(desc)) {
    maps.push({ framework: "CMMC",    control_id: "SC.L2-3.13.8", control_name: "Protect CUI During Transmission",         severity: "high" });
    maps.push({ framework: "FedRAMP", control_id: "SC-8",     control_name: "Transmission Confidentiality and Integrity",severity: "high" });
  }

  if (/denial.of.service|\bdos\b|ddos/i.test(desc)) {
    maps.push({ framework: "FedRAMP",  control_id: "SC-5",  control_name: "Denial of Service Protection", severity: "high" });
  }

  const seen = new Set<string>();
  return maps.filter(m => {
    const key = `${m.framework}:${m.control_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Current suggestions are recomputed, not read from legacy cached crosswalk rows. */
export async function getKevControls(cveId: string): Promise<ControlMapping[]> {
  const r = await pool.query("SELECT * FROM kev_catalog WHERE cve_id=$1", [cveId]);
  return r.rows[0] ? controlsForRow(r.rows[0]) : [];
}

function controlsForRow(row: any): ControlMapping[] {
  return mapVulnToControls({
    ...row, shortDescription: row.short_description ?? "", vulnerabilityName: row.vuln_name ?? "",
    knownRansomwareCampaignUse: row.known_ransomware ? "Known" : "Unknown",
  });
}

export async function ingestCisaKev(): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;

  const res = await fetch(CISA_KEV_URL, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`CISA KEV fetch failed: ${res.status}`);
  const data = (await res.json()) as CisaKevResponse;
  if (!Array.isArray(data.vulnerabilities) || data.vulnerabilities.length === 0 ||
      data.vulnerabilities.some(v => !/^CVE-\d{4}-\d{4,}$/.test(v.cveID) ||
        typeof v.shortDescription !== "string" || typeof v.vulnerabilityName !== "string"))
    throw new Error("Invalid or empty CISA KEV snapshot; no catalogue refresh performed");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const vuln of data.vulnerabilities) {
      const r = await client.query(
        `INSERT INTO kev_catalog (cve_id, vendor_project, product, vuln_name, date_added, short_description, required_action, due_date, known_ransomware, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (cve_id) DO UPDATE SET
           vendor_project    = EXCLUDED.vendor_project,
           product           = EXCLUDED.product,
           notes             = EXCLUDED.notes,
           date_added        = EXCLUDED.date_added,
           vuln_name         = EXCLUDED.vuln_name,
           short_description = EXCLUDED.short_description,
           required_action   = EXCLUDED.required_action,
           due_date          = EXCLUDED.due_date,
           known_ransomware  = EXCLUDED.known_ransomware,
           fetched_at        = NOW()
         RETURNING (xmax = 0) AS was_inserted`,
        [
          vuln.cveID, vuln.vendorProject, vuln.product, vuln.vulnerabilityName,
          vuln.dateAdded || null, vuln.shortDescription, vuln.requiredAction,
          vuln.dueDate || null, vuln.knownRansomwareCampaignUse?.toLowerCase() === "known",
          vuln.notes || null,
        ]
      );

      if (r.rows[0]?.was_inserted === true) {
        inserted++;
      } else {
        skipped++;
      }
        // Recompute suggestions on updates too. Saved POAMs/receipts are not rewritten.
        const controls = mapVulnToControls(vuln);
        for (const ctrl of controls) {
          await client.query(
            `INSERT INTO kev_control_map (cve_id, framework, control_id, control_name, severity)
             VALUES ($1,$2,$3,$4,$5) ON CONFLICT (cve_id, framework, control_id) DO UPDATE SET control_name=EXCLUDED.control_name, severity=EXCLUDED.severity`,
            [vuln.cveID, ctrl.framework, ctrl.control_id, ctrl.control_name, ctrl.severity]
          );
        }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return { inserted, skipped };
}

export async function getKevStats(): Promise<{
  total: number; recent_7d: number; ransomware: number; critical_controls: number;
}> {
  const client = await pool.connect();
  try {
    const r = await client.query(`
      SELECT
        COUNT(*)                                                              AS total,
        COUNT(*) FILTER (WHERE date_added >= NOW() - INTERVAL '7 days')     AS recent_7d,
        COUNT(*) FILTER (WHERE known_ransomware = true)                      AS ransomware,
        (SELECT COUNT(DISTINCT cve_id) FROM kev_control_map WHERE severity = 'critical') AS critical_controls
      FROM kev_catalog
    `);
    const row = r.rows[0];
    return {
      total:             parseInt(row.total),
      recent_7d:         parseInt(row.recent_7d),
      ransomware:        parseInt(row.ransomware),
      critical_controls: parseInt(row.critical_controls),
    };
  } finally {
    client.release();
  }
}

export async function draftPoam(
  projectId: number, cveId: string
): Promise<{ id: number; receipt: string }> {
  const client = await pool.connect();
  try {
    const kevRes = await client.query(
      `SELECT * FROM kev_catalog WHERE cve_id = $1`,
      [cveId]
    );
    if (!kevRes.rows[0]) throw new Error(`CVE ${cveId} not found in KEV catalog`);
    const kev = kevRes.rows[0];

    const controls = controlsForRow(kev);
    const receiptPayload = { cve_id: cveId, project_id: projectId, controls };
    const receiptHash = crypto.createHash("sha256").update(JSON.stringify(receiptPayload)).digest("hex");

    const ins = await client.query(
      `INSERT INTO kev_poam_drafts
         (project_id, cve_id, title, description, controls_affected, cvss_score, required_action, due_date, receipt_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [
        projectId, cveId,
        `POA&M: ${kev.vuln_name} (${cveId})`,
        `${kev.short_description}\n\nRequired Action: ${kev.required_action}`,
        JSON.stringify(controls), kev.cvss_score ?? null,
        kev.required_action, kev.due_date ?? null, receiptHash,
      ]
    );
    return { id: ins.rows[0].id, receipt: receiptHash };
  } finally {
    client.release();
  }
}

export async function getNuclearThreatFeed(): Promise<{ items: object[] }> {
  const items: object[] = [];
  try {
    const res = await fetch(
      "https://www.cisa.gov/cybersecurity-advisories/ics-advisories.xml",
      { signal: AbortSignal.timeout(12_000), headers: { "User-Agent": "GuardianPosse/1.0" } }
    );
    if (res.ok) {
      const xml = await res.text();
      const iter = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
      for (const m of iter) {
        const block = m[1];
        const title   = block.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/)?.[1]?.trim() ?? "";
        const link    = block.match(/<link>(.*?)<\/link>/)?.[1]?.trim() ?? "";
        const pubDate = block.match(/<pubDate>(.*?)<\/pubDate>/)?.[1]?.trim() ?? "";
        const desc    = (block.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/)?.[1] ?? "")
                          .replace(/<[^>]+>/g, "").substring(0, 300).trim();
        if (!title) continue;
        items.push({
          id: link || title,
          source: "CISA-ICS",
          title,
          summary: desc,
          url: link,
          published_at: pubDate ? new Date(pubDate).toISOString() : null,
          severity: /critical/i.test(title + desc) ? "critical" : /high/i.test(title + desc) ? "high" : "medium",
          sector_tags: ["ICS", "OT", "SCADA"],
        });
        if (items.length >= 20) break;
      }
    }
  } catch (_) {
    // Non-fatal
  }
  return { items };
}

export function sealScorecardReceipt(token: string, snapshot: object): string {
  return crypto.createHash("sha256")
    .update(JSON.stringify({ token, snapshot, ts: new Date().toISOString() }))
    .digest("hex");
}

export function sealAttestationReceipt(receiptId: string, userId: string, gates: string[]): string {
  return crypto.createHash("sha256")
    .update(JSON.stringify({ receiptId, userId, gates, issuedAt: new Date().toISOString() }))
    .digest("hex");
}
