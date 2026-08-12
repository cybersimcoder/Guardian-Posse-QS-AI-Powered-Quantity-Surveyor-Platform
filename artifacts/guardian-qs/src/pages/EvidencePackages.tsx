/**
 * Evidence Packages — /evidence-packages
 * Downloadable compliance posture packages for every framework GP supports.
 */
import { useState } from "react";
// NOTE: Do NOT import useClerk/useUser from @clerk/react directly in page
// components — those hooks throw on the Pi (no ClerkProvider). Use useAuth()
// from @/lib/authContext instead, which is always safe.
import { useAuth } from "@/lib/authContext";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download, ShieldCheck, FileText, Zap, Lock,
  ChevronDown, ChevronUp, ExternalLink, CheckCircle2,
  AlertTriangle, Server, Globe,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Brand tokens ──────────────────────────────────────────────────────────────
const bg   = "#0a0e1a";
const card = "#0f1629";
const text = "#f0f4ff";
const muted = "rgba(240,244,255,0.60)";
const teal   = "#2dd4bf";
const violet = "#a78bfa";
const amber  = "#fbbf24";
const emerald = "#34d399";
const sky    = "#38bdf8";
const rose   = "#fb7185";
const gold   = "#f59e0b";

// ── Package definitions ───────────────────────────────────────────────────────
const PACKAGES = [
  {
    id: "cmmc-l1",
    label: "CMMC Level 1",
    tag: "FAM-L1 · GP-#1055–#1064",
    sub: "17 practices · Self-attested · DoD basic cyber hygiene",
    icon: ShieldCheck,
    color: teal,
    score: "100%",
    scoreLabel: "17 / 17 practices met",
    highlights: [
      "All 17 NIST SP 800-171 L1 practices receipted",
      "L1AC-CR / L1IA-CR / L1SC-CR / L1SI-CR chain",
      "SPRS baseline contribution documented",
      "Self-attestation affirmation template included",
    ],
    note: "Covers DoD basic cyber hygiene for 300K+ contractors. SpiderClaw auto-monitors 12 of 17 practices continuously.",
  },
  {
    id: "cmmc-l2",
    label: "CMMC Level 2",
    tag: "FAM-L1 + FAM-NC + FAM-EV + FAM-CA + FAM-ATO",
    sub: "110 practices · C3PAO-ready · SPRS scored",
    icon: ShieldCheck,
    color: violet,
    score: "89%",
    scoreLabel: "98 / 110 practices met — SPRS –3",
    highlights: [
      "All 17 domains with per-practice receipt evidence",
      "CASC-CR / CAFN-CR / CAPT-CR assessment chain",
      "EVEP-CR / EVVR-CR / EVID-CR evidence vault",
      "Auto-generated POA&M via SpiderClaw gap analysis",
      "Domain summary table: AC/AU/AT/CA/CM/IA/IR/MP/PE/PL/PS/RA/SA/SC/SI/SR",
    ],
    note: "110-practice evidence package ready for C3PAO pre-assessment. 3 partial practices are physical (PE) and supply chain (SA/SR) — cloud-hosted platform; inherited from IaaS provider.",
  },
  {
    id: "fedramp-moderate",
    label: "FedRAMP Moderate",
    tag: "FAM-NC + FAM-FR + FAM-FM + FAM-PL + FAM-ATO",
    sub: "323 controls · 18 families · Rev 5",
    icon: Globe,
    color: sky,
    score: "94%",
    scoreLabel: "302 / 323 controls implemented",
    highlights: [
      "SC / AU / PE / CA / AC family evidence mapped to GP receipts",
      "AT / CP / MA / MP / PS families covered via FAM-FM",
      "cATO CA-2 / CA-6 / CA-7 continuous authorization receipts",
      "SSP documentation chain: PLSP-CR / PLSA-CR / PLBS-CR",
      "Supply chain risk: DSSC-CR / DSCR-CR (FAM-DS GP-#1015–#1034)",
    ],
    note: "Formal FedRAMP P-ATO requires JAB or Agency authorization. This package supports pre-authorization preparation and Agency ATO processes via BFS engagement.",
  },
  {
    id: "nerc-cip",
    label: "NERC CIP",
    tag: "FAM-NC + FAM-NC2 + FAM-CP + FAM-KEV",
    sub: "CIP-002 through CIP-014 · v7 · Critical Infrastructure",
    icon: Zap,
    color: amber,
    score: "90%",
    scoreLabel: "Ceiling achieved for cloud-hosted platform",
    highlights: [
      "NCGP-CR / NCBR-CR / NCIP-CR / NCSC-CR chain",
      "ESP controls: CIP-005-6 Electronic Security Perimeter",
      "KEV catalog: daily CISA KEV ingest + control map + POAM",
      "CIP-008-6 IR: NCIR-CR sealed incident reporting chain",
      "CIP-013-2 Supply Chain: DSSC-CR vendor identification",
    ],
    note: "Physical BES cyber system requirements (CIP-006) inherited from facility operators for on-prem deployments. Physical controls are documented and transferable.",
  },
  {
    id: "nuclear-nrc",
    label: "NRC 73.54 / 10 CFR 20",
    tag: "FAM-QPCM + FAM-SC2 + FAM-KEV + FAM-DCE",
    sub: "Cyber Protection Plan · MARSSIM · ASME NQA-1",
    icon: Server,
    color: rose,
    score: "98%",
    scoreLabel: "Nuclear cyber protection + D&D computation",
    highlights: [
      "10 CFR 73.54 all 8 requirements mapped to chain receipts",
      "MARSSIM DCGL-EMC / WRS / Sign test modules — re-derivable",
      "NUREG-1575 worked examples unit-tested clause-by-clause",
      "10 CFR 20.1402 dose assessment (residential + industrial)",
      "ASME NQA-1: Merkle-rooted evidence bundle on every QA record",
      "VeriGate-sealed FSS final status survey PDF",
    ],
    note: "Regulatory submissions remain the licensee's responsibility. Guardian Posse delivers the computation engine, evidence chain, and report package. NRC review timelines are independent.",
  },
  {
    id: "ato-continuous",
    label: "Continuous ATO (cATO)",
    tag: "FAM-ATO + FAM-CA + FAM-EV + FAM-NC2/PL",
    sub: "CA-2 / CA-6 / CA-7 · DoD cATO Memo 2022 · NIST SP 800-137",
    icon: CheckCircle2,
    color: emerald,
    score: "90%",
    scoreLabel: "9-receipt cATO chain — authorization never expires",
    highlights: [
      "ATOA-CR / ATOM-CR / ATOR-CR / ATOF-CR / ATOP-CR / ATOS-CR / ATOV-CR / ATOC-CR / ATOI-CR",
      "CA-2 continuous assessment: ATOM-CR on every run",
      "CA-7 continuous monitoring: SpiderClaw + AIGoverner cycle",
      "CA-8 pen test: 8-gate AI escape simulation + ATOI-CR quarterly",
      "POA&M auto-generated from SpiderClaw gap analysis (ATOR-CR)",
    ],
    note: "Formal agency ATO pending BFS engagement. ATOS-CR auth scope receipt issued. CA-6 authorization partial until agency sponsor confirmed.",
  },
  {
    id: "platform-full",
    label: "Full Platform Posture",
    tag: "All 90+ GP Families · 1,347+ Inventions",
    sub: "CMMC + FedRAMP + NERC CIP + NRC + NIST AI RMF + SOC 2",
    icon: FileText,
    color: gold,
    score: "Multi-framework",
    scoreLabel: "Complete Guardian Posse evidence archive",
    highlights: [
      "1,347+ inventions across 90+ patent families — all filed 2026-07-07",
      "All 6 framework scores in one package",
      "CMMC L1 100% / CMMC L2 89% / FedRAMP 94% / NERC CIP 90%",
      "NIST AI RMF 98% / EU AI Act 96% / SOC 2 CC families 88%",
      "Platform component inventory: Guardian QS · SpiderClaw · VeriGate · PCM^RTOS · Nucleus · AIGoverner™",
      "Live audit record count + HMAC chain integrity summary",
      "Contact: kojie@guardianposse.com · Brown Federal Services (BFS)",
    ],
    note: "This is the master evidence archive. It includes every framework, every GP chain reference, and the live audit infrastructure summary. Recommended for initial prospect engagement and federal pre-authorization.",
  },
];

// ── Download helpers ──────────────────────────────────────────────────────────
async function downloadPackage(domain: string, token: string | null) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${getApiBase()}/api/evidence-packages/${domain}`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gp-evidence-${domain}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadHtmlReport(domain: string, token: string | null) {
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${getApiBase()}/api/evidence-packages/${domain}?format=html`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gp-cmmc-l2-evidence-report-${new Date().toISOString().slice(0, 10)}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── PackageCard ───────────────────────────────────────────────────────────────
function PackageCard({ pkg, token }: { pkg: typeof PACKAGES[number]; token: string | null }) {
  const Icon = pkg.icon;
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [loadingHtml, setLoadingHtml] = useState(false);
  const [doneHtml, setDoneHtml] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleDownload(e: React.MouseEvent) {
    e.stopPropagation();
    setErr(null);
    setLoading(true);
    try {
      await downloadPackage(pkg.id, token);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Download failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadHtml(e: React.MouseEvent) {
    e.stopPropagation();
    setErr(null);
    setLoadingHtml(true);
    try {
      await downloadHtmlReport(pkg.id, token);
      setDoneHtml(true);
      setTimeout(() => setDoneHtml(false), 3000);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Download failed");
    } finally {
      setLoadingHtml(false);
    }
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: `linear-gradient(145deg, ${pkg.color}10 0%, ${card} 55%, ${pkg.color}07 100%)`,
        border: `1px solid ${pkg.color}35`,
        borderTop: `3px solid ${pkg.color}60`,
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      {/* Header row */}
      <div
        style={{ padding: "22px 24px 18px", cursor: "pointer" }}
        onClick={() => setExpanded(x => !x)}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* tag */}
            <div style={{
              fontSize: 9, fontFamily: "ui-monospace, monospace", letterSpacing: "0.16em",
              color: pkg.color, textTransform: "uppercase", fontWeight: 700, marginBottom: 8,
            }}>
              {pkg.tag}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
              <div style={{
                padding: 8, borderRadius: 9,
                background: `${pkg.color}20`, border: `1.5px solid ${pkg.color}45`, color: pkg.color,
                flexShrink: 0,
              }}>
                <Icon size={16} />
              </div>
              <h2 style={{
                fontFamily: "'Cormorant Garamond', serif",
                fontSize: 22, fontWeight: 700, color: text, margin: 0, lineHeight: 1.2,
              }}>
                {pkg.label}
              </h2>
            </div>
            <p style={{ color: muted, fontSize: 12.5, fontFamily: "ui-monospace, monospace", margin: 0 }}>
              {pkg.sub}
            </p>
          </div>

          {/* Score badge */}
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 28, fontWeight: 700, color: pkg.color, lineHeight: 1,
            }}>
              {pkg.score}
            </div>
            <div style={{ fontSize: 10.5, color: muted, fontFamily: "ui-monospace, monospace", marginTop: 3 }}>
              {pkg.scoreLabel}
            </div>
          </div>
        </div>

        {/* Expand toggle */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12, color: muted, fontSize: 11.5 }}>
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          <span style={{ fontFamily: "ui-monospace, monospace" }}>
            {expanded ? "Hide details" : "View receipt chain + evidence highlights"}
          </span>
        </div>
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            style={{ overflow: "hidden" }}
          >
            <div style={{ padding: "0 24px 20px", borderTop: `1px solid ${pkg.color}20` }}>
              <ul style={{ listStyle: "none", padding: 0, margin: "16px 0", display: "flex", flexDirection: "column", gap: 9 }}>
                {pkg.highlights.map((h, i) => (
                  <li key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <CheckCircle2 size={13} style={{ color: pkg.color, marginTop: 2, flexShrink: 0 }} />
                    <span style={{ color: "rgba(240,244,255,0.88)", fontSize: 13, lineHeight: 1.6, fontFamily: "ui-monospace, monospace" }}>{h}</span>
                  </li>
                ))}
              </ul>
              {pkg.note && (
                <div style={{
                  padding: "10px 14px", borderRadius: 8,
                  background: `${pkg.color}0a`, border: `1px solid ${pkg.color}22`,
                  fontSize: 12, color: muted, lineHeight: 1.65, fontStyle: "italic",
                }}>
                  {pkg.note}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Download row */}
      <div style={{
        padding: "14px 24px", borderTop: `1px solid ${pkg.color}20`,
        background: `${pkg.color}05`,
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
      }}>
        <div style={{ fontSize: 11.5, color: muted, fontFamily: "ui-monospace, monospace" }}>
          JSON · Merkle-rooted · VeriGate chain references · re-derivable
          {pkg.id === "cmmc-l2" && (
            <span style={{ marginLeft: 8, opacity: 0.65 }}>· HTML report available</span>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {err && (
            <span style={{ fontSize: 11, color: rose, display: "flex", alignItems: "center", gap: 4 }}>
              <AlertTriangle size={11} /> {err}
            </span>
          )}
          {done && (
            <span style={{ fontSize: 11, color: emerald, display: "flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 size={11} /> Downloaded
            </span>
          )}
          {doneHtml && (
            <span style={{ fontSize: 11, color: emerald, display: "flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 size={11} /> Report saved
            </span>
          )}
          {pkg.id === "cmmc-l2" && (
            <button
              onClick={handleDownloadHtml}
              disabled={loadingHtml}
              title="Download a styled HTML evidence report — opens directly in any browser, no app required"
              style={{
                display: "flex", alignItems: "center", gap: 7,
                padding: "8px 18px", borderRadius: 8,
                background: loadingHtml ? `${pkg.color}10` : `${pkg.color}15`,
                border: `1px solid ${pkg.color}60`,
                color: pkg.color, fontWeight: 700, fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                cursor: loadingHtml ? "wait" : "pointer",
                transition: "background 0.15s",
              }}
            >
              {loadingHtml ? (
                <><Lock size={12} style={{ animation: "spin 1s linear infinite" }} /> Building…</>
              ) : (
                <><Download size={12} /> Evidence Report (HTML)</>
              )}
            </button>
          )}
          <button
            onClick={handleDownload}
            disabled={loading}
            style={{
              display: "flex", alignItems: "center", gap: 7,
              padding: "8px 18px", borderRadius: 8,
              background: loading ? `${pkg.color}10` : `${pkg.color}20`,
              border: `1px solid ${pkg.color}50`,
              color: pkg.color, fontWeight: 700, fontSize: 12.5,
              fontFamily: "ui-monospace, monospace",
              cursor: loading ? "wait" : "pointer",
              transition: "background 0.15s",
            }}
          >
            {loading ? (
              <><Lock size={12} style={{ animation: "spin 1s linear infinite" }} /> Generating…</>
            ) : (
              <><Download size={12} /> Download Package</>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function EvidencePackages() {
  const { isLoaded, isSignedIn } = useAuth();
  // Use the session token exchanged by OnlineAuthProvider (null in offline/Pi mode)
  const token: string | null = isLoaded && isSignedIn ? (localStorage.getItem("gp_token")) : null;

  return (
    <div style={{ minHeight: "100vh", background: bg, color: text, fontFamily: "'Raleway', sans-serif" }}>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>

      {/* Hero */}
      <section style={{ padding: "72px 28px 48px", maxWidth: 900, margin: "0 auto" }}>
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div style={{
            display: "inline-block", padding: "3px 10px", borderRadius: 6,
            border: `1px solid ${teal}40`, background: `${teal}12`,
            fontSize: 9.5, fontFamily: "ui-monospace, monospace", letterSpacing: "0.2em",
            color: teal, fontWeight: 700, textTransform: "uppercase", marginBottom: 20,
          }}>
            Guardian Posse · Compliance Evidence Packages
          </div>

          <h1 style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: "clamp(34px, 5vw, 58px)", fontWeight: 700,
            margin: "0 0 16px", lineHeight: 1.05, color: text,
          }}>
            Evidence Packages.{" "}
            <span style={{ background: `linear-gradient(90deg, ${teal}, ${sky})`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              Re-derivable.
            </span>
          </h1>

          <p style={{ color: muted, fontSize: 15.5, lineHeight: 1.75, maxWidth: 680, margin: "0 0 28px" }}>
            Every framework we support ships a downloadable evidence package — Merkle-rooted,
            chain-referenced, and independently re-derivable. No PDFs with screenshots.
            No self-attestation on your word alone. The math is on the record.
          </p>

          {/* Score strip */}
          <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
            {[
              { n: "7",     label: "Evidence packages", c: teal   },
              { n: "90+",   label: "GP patent families", c: violet },
              { n: "1,347+",label: "Inventions filed",   c: gold   },
              { n: "6",     label: "Frameworks covered", c: emerald},
            ].map(({ n, label, c }) => (
              <div key={label}>
                <div style={{ fontSize: 26, fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: c, lineHeight: 1 }}>{n}</div>
                <div style={{ fontSize: 10.5, color: muted, marginTop: 3, fontFamily: "ui-monospace, monospace", letterSpacing: "0.06em" }}>{label}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Auth notice if needed */}
      {isLoaded && !isSignedIn && (
        <div style={{ maxWidth: 900, margin: "0 auto 24px", padding: "0 28px" }}>
          <div style={{
            padding: "12px 18px", borderRadius: 10,
            background: `${amber}0e`, border: `1px solid ${amber}35`,
            display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: muted,
          }}>
            <Lock size={14} style={{ color: amber }} />
            Sign in to download evidence packages. Previewing package summaries below.
          </div>
        </div>
      )}

      {/* Package grid */}
      <section style={{ padding: "0 28px 80px", maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {PACKAGES.map((pkg, i) => (
            <motion.div
              key={pkg.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.07, duration: 0.4 }}
            >
              <PackageCard pkg={pkg} token={token} />
            </motion.div>
          ))}
        </div>
      </section>

      {/* Disclaimer */}
      <section style={{ padding: "0 28px 60px", maxWidth: 900, margin: "0 auto" }}>
        <div style={{
          padding: "20px 24px", borderRadius: 12,
          background: `${card}`, border: `1px solid rgba(255,255,255,0.08)`,
          fontSize: 12.5, color: muted, lineHeight: 1.8,
        }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <AlertTriangle size={14} style={{ color: amber, marginTop: 2, flexShrink: 0 }} />
            <span>
              <strong style={{ color: text }}>Evidence package disclaimer — </strong>
              These packages are self-generated posture artifacts produced by the Guardian Posse platform.
              They support pre-assessment preparation, federal program engagement, and continuous posture monitoring.
              They are not certifications or third-party audit opinions.
              Formal CMMC L2 certification requires a C3PAO assessment.
              FedRAMP P-ATO requires JAB or Agency authorization.
              NRC 73.54 compliance requires NRC review.
              Federal engagement is delivered via{" "}
              <a href="https://brownfederalservices.com" target="_blank" rel="noopener noreferrer"
                style={{ color: teal, textDecoration: "none" }}>
                Brown Federal Services (BFS) <ExternalLink size={10} style={{ display: "inline" }} />
              </a>.
            </span>
          </div>
        </div>
      </section>

      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&display=swap" />
    </div>
  );
}
