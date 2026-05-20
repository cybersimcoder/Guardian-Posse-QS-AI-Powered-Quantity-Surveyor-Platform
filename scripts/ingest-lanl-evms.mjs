#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const EXPECTED_OWNER = "kojie@kojie.works";
const TOKEN = (await fs.readFile("/tmp/kojie_token.txt", "utf8")).trim();
const BASE = "http://localhost:8080/api";
const H = {
  "Content-Type": "application/json",
  "Authorization": `Bearer ${TOKEN}`,
  "X-User-Email": EXPECTED_OWNER,
};

async function j(method, url, body) {
  const r = await fetch(`${BASE}${url}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

// Preflight: decode JWT subject (no signature check needed — server will reject
// invalid tokens) and assert it matches the expected owner. Prevents accidentally
// seeding a demo project under the wrong account if the token file was swapped.
function jwtSubject(tok) {
  const parts = tok.split(".");
  if (parts.length !== 3) throw new Error("Token in /tmp/kojie_token.txt is not a JWT");
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  return payload.email;
}
const tokenEmail = jwtSubject(TOKEN);
if (tokenEmail !== EXPECTED_OWNER) {
  throw new Error(`Token identity mismatch: token=${tokenEmail} expected=${EXPECTED_OWNER}. Refusing to seed.`);
}
console.log(`✓ Token identity verified: ${tokenEmail}`);

const DOCS = [
  { file: "AP-354-01_Project_Organization_1779287149514.pdf",            ciNumber: "CI-PROC-AP-354-01", title: "AP-354-01 — Project Organization",                       desc: "LANL EVMS administrative procedure governing project organization, OBS↔WBS integration, and RAM construction." },
  { file: "AP-354-02_Planning_&_Scheduling_1779287149514.pdf",           ciNumber: "CI-PROC-AP-354-02", title: "AP-354-02 — Planning & Scheduling",                      desc: "LANL EVMS administrative procedure for IMS development, network logic, critical path, and schedule maintenance." },
  { file: "AP-354-03_Budgeting_and_Work_Authorization_1779287149515.pdf",ciNumber: "CI-PROC-AP-354-03", title: "AP-354-03 — Budgeting & Work Authorization",             desc: "LANL EVMS administrative procedure for time-phased budgeting, control account opening, and work authorization documents." },
  { file: "AP-354-04_Accounting_1779287149515.pdf",                      ciNumber: "CI-PROC-AP-354-04", title: "AP-354-04 — Accounting",                                 desc: "LANL EVMS administrative procedure for actual cost collection, direct/indirect segregation, and CWP↔ACWP reconciliation." },
  { file: "AP-354-05_Indirect_Costs_1779287149515.pdf",                  ciNumber: "CI-PROC-AP-354-05", title: "AP-354-05 — Indirect Costs",                             desc: "LANL EVMS administrative procedure for indirect cost pool definition, allocation, and budget control." },
  { file: "AP-354-06_Analysis_and_Management_Reporting_1779287149516.pdf",ciNumber:"CI-PROC-AP-354-06", title: "AP-354-06 — Analysis & Management Reporting",            desc: "LANL EVMS administrative procedure for CV/SV/CPI/SPI analysis, variance thresholds, EAC, and CPR/IPMR reporting." },
  { file: "AP-354-07_Material_Management_1779287149516.pdf",             ciNumber: "CI-PROC-AP-354-07", title: "AP-354-07 — Material Management",                        desc: "LANL EVMS administrative procedure for material PMB integration, commitment vs actual, and inventory accounting." },
  { file: "AP-354-08_Subcontract_Management_1779287149517.pdf",          ciNumber: "CI-PROC-AP-354-08", title: "AP-354-08 — Subcontract Management",                     desc: "LANL EVMS administrative procedure for subcontract EV reporting, T&M handling, and flowdown requirements." },
  { file: "AP-354-09_Revisions_and_Data_Maintenance_1779287149517.pdf",  ciNumber: "CI-PROC-AP-354-09", title: "AP-354-09 — Revisions & Data Maintenance",               desc: "LANL EVMS administrative procedure for baseline change control, replanning, reprogramming, and OTB/OTS." },
  { file: "SD354_EVMSD_1779287149517.pdf",                               ciNumber: "CI-DOC-SD354",       title: "SD354 — Earned Value Management System Description",      desc: "LANL EVMS System Description (master document) covering all 32 EIA-748 guidelines; parent governing document for the AP-354 procedure suite.", ciType: "document" },
];

// 1) Create project
const proj = await j("POST", "/projects", {
  name: "LANL EVMS Demo — AP-354 Compliance Suite",
  address: "Los Alamos National Laboratory — Demo",
  clientName: "LANL / NNSA (example)",
  status: "active",
});
const project = proj.row ?? proj;
const projectId = project.id;
console.log(`✓ Project created: id=${projectId} "${project.name}" owner=${project.ownerEmail}`);

// 2) Ingest each PDF: parse-universal → CM CI → released Rev A
const results = [];
for (const d of DOCS) {
  const fp = path.join("attached_assets", d.file);
  const buf = await fs.readFile(fp);
  const sizeKB = (buf.length / 1024).toFixed(0);
  process.stdout.write(`  → ${d.ciNumber} (${sizeKB} KB) ... `);

  // 2a) Parse + Knowledge Bank
  const parsed = await j("POST", "/documents/parse-universal", {
    filename: d.file,
    mimeType: "application/pdf",
    content: buf.toString("base64"),
  });

  // 2b) Create CM Config Item (procedure or document)
  const ci = await j("POST", `/projects/${projectId}/cm/config-items`, {
    ciNumber: d.ciNumber,
    ciType: d.ciType ?? "procedure",
    title: d.title,
    description: d.desc,
    classification: "augmented",
    authorityLevel: "program-office",
    tags: ["EVMS", "EIA-748", "LANL", "AP-354"],
  });
  const ciId = ci.row.id;

  // 2c) Release Rev A (initial baseline)
  const rev = await j("POST", `/projects/${projectId}/cm/config-items/${ciId}/revisions`, {
    message: `Initial issuance — ingested from ${d.file}. Sovereign-144 hash: ${parsed.sovereign144Hash}.`,
    approve: true,
    authorName: "Kojie Collins",
    payload: {
      kind: "pdf-reference",
      mimeType: "application/pdf",
      byteSize: buf.length,
      sourceFilename: d.file,
      knowledgeBankId: parsed.id,
      sovereign144Hash: parsed.sovereign144Hash,
      summary: parsed.context?.summary ?? null,
    },
  });

  console.log(`KB=${parsed.id.slice(0, 8)} CI=${ciId} Rev=${rev.revision.revLabel} ✓`);
  results.push({ ciNumber: d.ciNumber, ciId, revLabel: rev.revision.revLabel, kbId: parsed.id });
}

console.log(`\n✅ Done. Project ${projectId} now contains ${results.length} released CIs.`);
console.log(`   View: /projects/${projectId} (CM Vault tab) and /documents (Knowledge Bank).`);
