// ─────────────────────────────────────────────────────────────────────────────
//  Curated skill extraction for resumes.
//
//  WHY THIS EXISTS
//  The resume parser's primary path is the LLM (extractAndParseResume). When
//  the LLM occasionally returns a near-empty parse (no skills, no experience),
//  the old fallback ran scoutScoring.extractTags() over the WHOLE resume body.
//  extractTags keeps every non-stopword token, so the "skills" it produced
//  were polluted with names, employer names, city names, and arbitrary nouns
//  ("Marcus", "Bechtel", "Albuquerque", "responsible", "various"). Candidates
//  saw those random words rendered as their extracted skills, and the
//  bidirectional matcher scored garbage against every scout.
//
//  This module replaces that arbitrary tokenizer with a HIGH-PRECISION,
//  vocabulary-bound extractor. It only ever emits terms it actually
//  recognizes as skills — drawn from:
//    1. canonicalsForHaystack() (the domain synonym table: cyber, ICS,
//       nuclear/D&D, EVMS, cloud) — already word-boundary matched.
//    2. CURATED_SKILLS below — a hand-maintained list of professional,
//       engineering, nuclear, project-controls, quality, and IT skills with
//       human-readable display casing.
//
//  If a resume contains NONE of these terms, we return [] rather than
//  inventing skills. For a nuclear/decommissioning talent board that is the
//  honest answer: an out-of-domain resume should score low and read as such,
//  not be papered over with random words.
//
//  Pure module, no I/O. Cheap to call per upload / per match request.
// ─────────────────────────────────────────────────────────────────────────────

import { canonicalsForHaystack } from "./synonyms.js";

// Human-readable display forms. Matched case-insensitively with word
// boundaries against the resume text. Display casing is preserved for the
// UI chips. Multi-word phrases are matched as whole phrases. Keep this list
// to genuine SKILLS / methods / tools / standards / certs — not generic
// verbs or filler.
const CURATED_SKILLS: string[] = [
  // ── Nuclear / D&D / health physics / DOE ─────────────────────────────────
  "Decommissioning", "Decontamination", "Decontamination and Decommissioning",
  "Radiation Protection", "Health Physics", "Health Physicist",
  "Radiological Engineering",
  "Radiological Controls", "Radioactive Waste", "Radwaste", "Low-Level Waste",
  "Transuranic Waste", "MARSSIM", "DCGL", "ALARA", "Criticality Safety",
  "Nuclear Criticality Safety", "Spent Fuel", "Reactor Operations",
  "Glovebox", "Hot Cell", "Plutonium", "Uranium", "Tritium", "Actinide",
  "License Termination", "Safety Basis", "Documented Safety Analysis",
  "Technical Safety Requirements", "NQA-1", "RCRA", "CERCLA", "NEPA",
  "Environmental Remediation", "Waste Management", "Dosimetry",
  "Contamination Control", "Final Status Survey", "Nuclear Engineering",
  "Q Clearance", "L Clearance", "Secret Clearance", "Top Secret", "TS/SCI",
  // ── Cybersecurity / ICS-OT ───────────────────────────────────────────────
  "Cybersecurity", "Information Security", "Network Security",
  "Application Security", "Operational Technology", "Industrial Control Systems",
  "SCADA", "PLC", "DCS", "SIEM", "Incident Response", "Threat Intelligence",
  "Threat Hunting", "Penetration Testing", "Vulnerability Management",
  "Risk Management Framework", "Zero Trust", "Digital Forensics",
  "Malware Analysis", "Firewall", "IEC 62443", "NIST 800-53", "NIST 800-171",
  "ISO 27001", "CISSP", "CISM", "CISA", "CEH", "OSCP", "Security+", "Network+",
  "GICSP", "Splunk", "Wireshark", "Nmap", "Metasploit", "Burp Suite", "Nessus",
  // ── Project controls / project management ────────────────────────────────
  "Project Management", "Project Controls", "Earned Value Management", "EVMS",
  "Primavera P6", "Microsoft Project", "Cost Engineering", "Cost Control",
  "Scheduling", "Work Breakdown Structure", "Risk Management", "Change Management",
  "PMP", "Estimating", "Forecasting", "Contract Management",
  "Subcontract Management", "Procurement",
  // ── Process safety / instrumentation / controls ──────────────────────────
  "Process Safety Management", "HAZOP", "LOPA", "Safety Integrity Level",
  "Functional Safety", "IEC 61511", "Alarm Management", "Arc Flash",
  "Instrumentation", "Controls Engineering", "Calibration",
  "Root Cause Analysis", "FMEA", "Reliability Engineering",
  // ── Engineering (general) / tools ────────────────────────────────────────
  "Mechanical Engineering", "Electrical Engineering", "Civil Engineering",
  "Chemical Engineering", "Structural Engineering", "Systems Engineering",
  "AutoCAD", "SolidWorks", "Revit", "MATLAB", "LabVIEW",
  "Finite Element Analysis", "GD&T", "Welding", "Nondestructive Examination",
  "NDE", "NDT", "Fabrication", "Commissioning", "Maintenance",
  "Field Engineering",
  // ── Quality / regulatory / EHS ───────────────────────────────────────────
  "Quality Assurance", "Quality Control", "ISO 9001", "Six Sigma", "Lean",
  "Continuous Improvement", "OSHA", "HAZWOPER", "Industrial Hygiene",
  "Environmental Health and Safety", "Regulatory Compliance", "Auditing",
  "ASME",
  // ── IT / data / software ─────────────────────────────────────────────────
  "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", ".NET", "SQL",
  "Linux", "AWS", "Azure", "Google Cloud", "Kubernetes", "Docker", "CI/CD",
  "Data Analysis", "Machine Learning", "Power BI", "Tableau", "Git", "DevOps",
  "React", "Node.js",
  // ── Leadership / business (genuine, resume-stated skills) ─────────────────
  "Stakeholder Management", "Team Leadership", "Budgeting", "Strategic Planning",
  "Business Development", "Proposal Development", "Technical Writing", "Mentoring",
];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Earliest word-boundary index of `formLower` inside `hayLower`, or -1.
// Boundaries are any non-alphanumeric char (or string edge) so a 3-letter
// form like "plc" can't match inside "complicated", and "git" can't match
// inside "legitimate". Special chars inside the form (c++, security+, .net,
// gd&t) are matched literally because they are escaped.
function boundaryIndex(hayLower: string, formLower: string): number {
  const re = new RegExp(`(?:^|[^a-z0-9])(${escapeRe(formLower)})(?:[^a-z0-9]|$)`, "i");
  const m = re.exec(hayLower);
  if (!m) return -1;
  return m.index + m[0].indexOf(m[1]);
}

/**
 * Extract a deduped, ordered list of REAL skills found in resume text.
 *
 * Only terms recognized by the curated vocabulary or the domain synonym
 * table are emitted — never arbitrary tokens. Results are ordered by first
 * appearance in the text (so the most prominent skills lead) and capped.
 *
 * Returns [] when the text contains no recognized skills.
 */
export function deriveSkillsFromText(text: string, limit = 30): string[] {
  const hay = (text ?? "").toLowerCase().replace(/\s+/g, " ");
  if (!hay) return [];

  // key (lowercased) -> { display, pos }. First display wins; pos tracks the
  // earliest appearance across all surface forms that map to the same skill.
  const picks = new Map<string, { display: string; pos: number }>();
  const consider = (display: string) => {
    const key = display.toLowerCase();
    const pos = boundaryIndex(hay, key);
    if (pos < 0) return;
    const existing = picks.get(key);
    if (!existing) picks.set(key, { display, pos });
    else if (pos < existing.pos) existing.pos = pos;
  };

  // 1. Curated, nicely-cased skills (considered first so their casing wins).
  for (const s of CURATED_SKILLS) consider(s);
  // 2. Domain synonym canonicals actually present in the text. These are
  //    already lowercased single tokens (evms, p6, marssim, alara, ...);
  //    dedup against the curated set is by lowercased key.
  for (const c of canonicalsForHaystack(text)) {
    if (c.length < 2) continue;
    consider(c);
  }

  return Array.from(picks.values())
    .sort((a, b) => a.pos - b.pos)
    .slice(0, Math.max(0, limit))
    .map((p) => p.display);
}

/** Test-only: number of curated skills in the vocabulary. */
export function _curatedSkillCount(): number {
  return CURATED_SKILLS.length;
}
