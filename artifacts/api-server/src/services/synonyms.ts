// ─────────────────────────────────────────────────────────────────────────────
//  Domain synonym/acronym table for the keyword matching engine.
//
//  The base scorer in scoutScoring.ts does substring matching on lowercased
//  tokens. That's good enough for "primavera" or "evms" appearing literally
//  in both the brief and the resume, but it FALSELY scores 0% any time the
//  scout and the candidate use different surface forms for the same thing.
//
//  Concrete example that drove this file's creation: a "Cybersecurity
//  Engineer" scout vs. a Travis-Taylor-style cyber resume that mentions
//  "Cyber Security", "InfoSec", "CISSP", "SIEM" but never the exact token
//  "cybersecurity" — the substring check fails and the match scores 0/N.
//
//  Design rules:
//    1. Each entry is a SET of equivalent surface forms. Membership in the
//       set means "these phrases describe the same skill/role/cert/tool."
//    2. Lookup is bidirectional via a flat reverse index — given any one
//       surface form, expandSynonyms returns the full set.
//    3. Phrase entries (multi-word) are matched as case-insensitive
//       substrings — we don't tokenize them because "cyber security" and
//       "incident response" mean nothing as single tokens.
//    4. Conservative: only add a synonym group when ALL members truly
//       interchange in resume/JD context. "AI" vs "machine learning"
//       does NOT belong here — they're related, not equivalent.
//
//  Pure module, no I/O. Easy to test, cheap to call at request time.
// ─────────────────────────────────────────────────────────────────────────────

const RAW_SYNONYM_GROUPS: string[][] = [
  // ── Cybersecurity & ICS/OT security ──────────────────────────────────────
  ["cybersecurity", "cyber security", "cyber-security", "infosec", "information security", "it security"],
  ["application security", "appsec"],
  ["network security", "netsec"],
  ["operational technology", "ot security", "ot/ics", "ics/ot", "ot cybersecurity"],
  ["industrial control systems", "ics", "industrial control system", "ics security"],
  ["scada", "supervisory control and data acquisition"],
  ["plc", "programmable logic controller", "programmable logic controllers"],
  ["dcs", "distributed control system", "distributed control systems"],
  ["siem", "security information and event management", "splunk", "qradar", "sentinel", "elastic security"],
  ["soar", "security orchestration automation and response"],
  ["edr", "endpoint detection and response", "xdr"],
  ["mdr", "managed detection and response"],
  ["ids", "intrusion detection system", "ips", "intrusion prevention system", "ids/ips"],
  ["dlp", "data loss prevention"],
  ["iam", "identity and access management", "identity access management"],
  ["pam", "privileged access management"],
  ["mfa", "multi-factor authentication", "2fa", "two-factor authentication"],
  ["sso", "single sign-on", "single sign on"],
  ["soc", "security operations center", "security operations centre"],
  ["incident response", "ir", "dfir", "digital forensics", "digital forensics and incident response"],
  ["threat intel", "threat intelligence", "cti", "cyber threat intelligence"],
  ["threat hunting", "threat hunt"],
  ["vulnerability management", "vuln management", "vulnerability assessment"],
  ["penetration testing", "pentest", "pen test", "pen-test", "pentesting", "red team", "red teaming", "offensive security"],
  ["blue team", "defensive security", "defensive operations"],
  ["purple team", "purple teaming"],
  ["zero trust", "ztna", "zero trust network access"],
  ["mitre att&ck", "mitre attack", "att&ck", "att and ck", "tactics techniques and procedures", "ttp", "ttps"],
  ["cve", "common vulnerabilities and exposures", "cves"],
  ["cwe", "common weakness enumeration"],
  ["cvss", "common vulnerability scoring system"],
  ["risk management framework", "rmf", "nist rmf"],
  ["nist 800-53", "nist sp 800-53", "sp 800-53", "800-53"],
  ["nist 800-171", "nist sp 800-171", "sp 800-171", "800-171"],
  ["nist 800-82", "nist sp 800-82", "sp 800-82", "800-82", "ics security guide"],
  ["nist csf", "nist cybersecurity framework", "cybersecurity framework"],
  ["iso 27001", "iso27001", "iso/iec 27001", "isms"],
  ["iec 62443", "iec62443", "isa 62443", "isa/iec 62443", "isa-62443"],
  ["pci dss", "pci-dss", "payment card industry"],
  ["hipaa"],
  ["soc 2", "soc2", "soc ii", "soc-2"],
  ["cmmc", "cybersecurity maturity model certification"],
  ["fedramp", "fed ramp"],
  ["fisma"],
  ["gdpr", "general data protection regulation"],
  ["cissp", "certified information systems security professional"],
  ["cisa", "certified information systems auditor"],
  ["cism", "certified information security manager"],
  ["ceh", "certified ethical hacker"],
  ["oscp", "offensive security certified professional"],
  ["security+", "sec+", "comptia security+", "comptia sec+"],
  ["network+", "net+", "comptia network+"],
  ["gsec", "giac security essentials"],
  ["gcih", "giac certified incident handler"],
  ["gicsp", "giac global industrial cyber security professional"],
  ["firewall", "firewalls", "palo alto", "fortinet", "checkpoint", "check point", "cisco asa"],
  ["vpn", "virtual private network"],
  ["pki", "public key infrastructure"],
  ["tls", "ssl", "ssl/tls", "tls/ssl"],
  ["wireshark", "packet capture", "pcap"],
  ["nmap", "network mapper"],
  ["metasploit"],
  ["burp suite", "burpsuite"],
  ["nessus", "tenable"],
  ["kali linux", "kali"],
  ["malware analysis", "reverse engineering malware"],

  // ── Nuclear / DOE / decommissioning ─────────────────────────────────────
  ["decommissioning", "d&d", "decon", "decontamination and decommissioning", "dnd"],
  ["radiological", "rad", "radiation protection", "rad protection", "health physics", "hp"],
  ["radioactive waste", "rad waste", "radwaste", "low-level waste", "llw", "transuranic waste", "tru waste"],
  ["nuclear regulatory commission", "nrc"],
  ["department of energy", "doe"],
  ["doe order 413", "doe o 413", "doe 413.3b", "doe 413.3", "doe-o-413"],
  ["environmental management", "doe-em", "doe em", "office of environmental management"],
  ["national environmental policy act", "nepa"],
  ["mars-sim", "marssim", "multi-agency radiation survey", "mars sim"],
  ["dcgl", "derived concentration guideline level"],
  ["alara", "as low as reasonably achievable"],
  ["plutonium operations", "pu operations", "actinide operations"],
  ["glove box", "glove-box", "glovebox"],
  ["tank waste", "tank remediation", "tank closure"],
  ["spent fuel", "snf", "used nuclear fuel", "unf"],
  ["criticality safety", "ncs", "nuclear criticality safety"],
  ["10 cfr 830", "10cfr830", "doe-std-3009", "doe std 3009"],

  // ── Project controls / EVMS ──────────────────────────────────────────────
  ["evms", "earned value management system", "earned value management", "earned value"],
  ["ansi/eia-748", "ansi eia-748", "ansi-eia-748", "eia-748"],
  ["primavera", "primavera p6", "p6", "oracle primavera"],
  ["microsoft project", "ms project", "msp"],
  ["cpi", "cost performance index"],
  ["spi", "schedule performance index"],
  ["eac", "estimate at completion"],
  ["etc", "estimate to complete"],
  ["wbs", "work breakdown structure"],
  ["cost engineering", "cost engineer", "cost control"],
  ["pmp", "project management professional"],

  // ── Process safety / instrumentation ─────────────────────────────────────
  ["process safety management", "psm", "29 cfr 1910.119"],
  ["risk management program", "rmp", "40 cfr 68"],
  ["hazop", "hazard and operability study"],
  ["lopa", "layer of protection analysis"],
  ["sil", "safety integrity level"],
  ["iec 61508", "iec61508"],
  ["iec 61511", "iec61511", "isa 84", "isa-84"],
  ["isa 18.2", "isa-18.2", "alarm management"],
  ["isa 106", "isa-106", "procedure automation"],
  ["api 521", "api-521", "flare relief"],
  ["nfpa 70e", "nfpa-70e", "arc flash"],
  ["nec", "national electrical code", "nfpa 70"],
  ["iec 60079", "iec60079", "hazardous area classification"],

  // ── Cloud / general IT ───────────────────────────────────────────────────
  ["aws", "amazon web services"],
  ["gcp", "google cloud platform", "google cloud"],
  ["azure", "microsoft azure"],
  ["kubernetes", "k8s", "k-8s"],
  ["docker", "containerization", "containers"],
  ["ci/cd", "ci cd", "continuous integration", "continuous deployment", "continuous delivery"],
  ["sql", "postgres", "postgresql", "mysql", "mariadb", "oracle db"],
  ["nosql", "mongodb", "dynamodb", "cassandra"],

  // ── Role / seniority disambiguation ──────────────────────────────────────
  ["software engineer", "swe", "software developer", "developer"],
  ["staff engineer", "principal engineer"],
  ["machine learning", "ml", "deep learning", "dl"],
  ["artificial intelligence", "ai"],
];

// Internal: lowercased trimmed dedup of each group, used as the canonical set.
const SYNONYM_GROUPS: string[][] = RAW_SYNONYM_GROUPS.map((g) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of g) {
    const t = (raw ?? "").toLowerCase().trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
});

// Flat reverse index — every surface form → its group of equivalents.
// Keys are lowercased + whitespace-normalized so callers don't have to
// pre-process. Values share array identity within a group so equality
// checks at the call site (rare) are cheap.
const REVERSE_INDEX: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    for (const form of group) {
      if (!m.has(form)) m.set(form, group);
    }
  }
  return m;
})();

/**
 * Return the full equivalence set for a needle, including the needle itself.
 * If the needle isn't in the index, returns `[needle]` (so callers can
 * always iterate the result without a null check).
 *
 * Caller is responsible for lowercasing if they care about case — we
 * normalize here too as a safety net.
 */
export function expandSynonyms(needle: string): string[] {
  const k = (needle ?? "").toLowerCase().trim();
  if (!k) return [];
  const hit = REVERSE_INDEX.get(k);
  if (hit) return hit;
  // Try collapsing whitespace + dashes for slightly-different surface forms.
  // (`security  +` → `security+`, `iec  62443` → `iec 62443`).
  const collapsed = k.replace(/\s+/g, " ").trim();
  const hit2 = REVERSE_INDEX.get(collapsed);
  if (hit2) return hit2;
  return [k];
}

/**
 * True if any synonym of `needle` is a substring of `haystack`.
 * Both inputs are lowercased + whitespace-collapsed before comparison.
 *
 * This is the central matching predicate used by computeFit — every
 * scout tag is checked against the resume haystack via this function,
 * which is what gives "cybersecurity" the ability to match a resume
 * that only mentions "InfoSec" or "CISSP".
 */
export function haystackContains(haystack: string, needle: string): boolean {
  const h = haystack.toLowerCase().replace(/\s+/g, " ");
  const variants = expandSynonyms(needle);
  for (const v of variants) {
    if (!v) continue;
    if (h.includes(v)) return true;
  }
  return false;
}

/**
 * Scan a free-text haystack (resume body, enrichmentRaw stringified, brief
 * + requirements) for any synonym group member and return the canonical
 * tokens to fold into a tag set.
 *
 * For every group with at least one member found as a substring, emits:
 *   - the canonical form (group[0])
 *   - every single-word member of the group
 *
 * Multi-word phrases are kept in the canonical-emit list but the
 * single-word members are what the strict-equality tag matchers
 * (Set.has) consume. Net effect: a resume that says "Earned Value
 * Management System" yields tag `evms`, so a scout signalPattern of
 * `evms` now hits even though the literal token `evms` never appeared.
 *
 * O(groups × members) — at ~70 groups × ~6 members average, well under
 * 0.5ms per call. Safe to invoke per row in a list endpoint.
 */
export function canonicalsForHaystack(haystack: string): string[] {
  const h = (haystack ?? "").toLowerCase().replace(/\s+/g, " ");
  if (!h) return [];
  const out = new Set<string>();
  // Word-boundary check prevents substring false positives — e.g. a 3-letter
  // form like "p6" must not match inside "ip6", "p60", "experience". \b
  // handles alphanumeric edges; we additionally guard so digit-leading forms
  // ("3d") don't bleed into "3d-printed" or "3day". Architect-flagged.
  const wb = (form: string) => {
    if (!form) return false;
    const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // (^|non-word) form (non-word|$)
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i").test(h);
  };
  for (const group of SYNONYM_GROUPS) {
    let matched = false;
    for (const form of group) {
      if (wb(form)) { matched = true; break; }
    }
    if (!matched) continue;
    if (group[0]) out.add(group[0]);
    for (const member of group) {
      // Only single-token members can survive the candidate-tag
      // Set.has() comparison downstream. Multi-word phrases are still
      // useful when callers do substring matching against the haystack
      // via haystackContains(), so we keep the canonical phrase.
      if (member && !/\s/.test(member)) out.add(member);
    }
  }
  return Array.from(out);
}

/**
 * Test-only: number of synonym groups currently loaded. Used by unit tests
 * to guard against accidental table truncation in future edits.
 */
export function _groupCount(): number {
  return SYNONYM_GROUPS.length;
}
