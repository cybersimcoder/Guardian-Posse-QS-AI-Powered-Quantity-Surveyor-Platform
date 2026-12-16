/**
 * PCM Capabilities — Legal AI Governance Layer
 * Showcases FAM-LX / FAM-LP / FAM-LE innovations from the Guardian Posse
 * Nucleus patent portfolio, with backlinks to the full Nucleus pages.
 */

import { ExternalLink, FileSignature, Link2, Lock, EyeOff, FolderSearch, FileStack, ShieldAlert, ShieldCheck, ArrowRight } from "lucide-react";

// ── Cross-artifact base for Nucleus backlinks ────────────────────────────────
// Guardian Posse Nucleus lives in the guardianposse-grid artifact.
const NUCLEUS_BASE = "/guardianposse-grid";

// ── Data ──────────────────────────────────────────────────────────────────────

const FAMILIES = [
  {
    id: "FAM-LX",
    gp: "GP-#532–#535",
    pcm: "PCM-CCCCXIX–CCCCXXII",
    name: "Legal AI Execution & Authority Chain",
    tagline: "Governs when AI acts. Every filing, contract send, and settlement acceptance has a receipt.",
    theme: "amber",
    nucleusPath: `${NUCLEUS_BASE}/nucleus-legal-execution`,
    standards: ["ABA Model Rule 5.3", "EU AI Act Art. 22", "NIST AI RMF GOVERN 1.1", "ABA Formal Opinion 512"],
    inventions: [
      {
        id: "LAEX-CR",
        icon: FileSignature,
        name: "Legal AI Execution Receipt",
        desc: "Issued before any AI execution action — filing, contract send, settlement acceptance — leaves the system. Binds action type, scope, authorizing attorney credential, and model version. An unauthorized attempt generates LAEX_SCOPE_BREACH and halts.",
      },
      {
        id: "LACA-CR",
        icon: Link2,
        name: "Legal AI Chain of Authority",
        desc: "Binds the full delegation chain from supervising attorney → associate → paralegal → AI. Every link is signed by the delegating principal. A gap at any link — expiration, revocation, missing signature — halts execution with LACA_AUTHORITY_GAP.",
      },
      {
        id: "LARS-CR",
        icon: ShieldCheck,
        name: "Legal AI Revocation & Suspension",
        desc: "Records the moment execution authority is revoked — bar action, conflict discovery, model change. LARS-CR timestamps bind into the LACA chain; any LAEX attempt after revocation is rejected at the chain level, not by a human reviewing a log days later.",
      },
      {
        id: "LAXD-CR",
        icon: ShieldCheck,
        name: "Execution Sovereignty Declaration",
        desc: "Annual seal: all LAEX receipts, LACA chain heads, and LARS events aggregate into one sovereignty receipt. Satisfies ABA Formal Opinion 512 AI governance reporting, EU AI Act Art. 9, and ISO 42001 §9.1 in a single cryptographic artifact.",
      },
    ],
  },
  {
    id: "FAM-LP",
    gp: "GP-#536–#539",
    pcm: "PCM-CCCCXXIII–CCCCXXVI",
    name: "Attorney-Client Privilege Preservation Chain",
    tagline: "Proves privilege was claimed before AI processed the content — not asserted after opposing counsel asked.",
    theme: "violet",
    nucleusPath: `${NUCLEUS_BASE}/nucleus-privilege-preservation`,
    standards: ["FRE 502", "ABA Model Rule 1.6", "ABA Formal Opinion 477R", "EU GDPR Art. 9(3)"],
    inventions: [
      {
        id: "ACPP-CR",
        icon: Lock,
        name: "Privilege Provenance Receipt",
        desc: "Issued before any AI inference processes privileged content. Records privilege basis, holder, and scope. Retrospective privilege claims are detectable as ACPP_RETROACTIVE_CLAIM — provable to a court under FRE 502.",
      },
      {
        id: "ACPN-CR",
        icon: ShieldCheck,
        name: "Privilege Node Attestation",
        desc: "Each inference node in a distributed deployment attests it handled privileged content only within the authorized privilege envelope. Federation root (FAM-DL) requires ACPN-CR from all nodes. A node without it is excluded from the privilege chain.",
      },
      {
        id: "ACPD-CR",
        icon: EyeOff,
        name: "Privilege Disclosure Guard",
        desc: "Scans every AI output against the ACPP-CR privilege scope before transmission. HIGH-tier waiver risk halts transmission and requires signed attorney authorization. Inadvertent transmission generates a clawback receipt for immediate FRE 502(b) use.",
      },
      {
        id: "ACPS-CR",
        icon: ShieldCheck,
        name: "Privilege Sovereignty Declaration",
        desc: "Annual seal of all privilege receipts. Proves the complete privilege posture — not as a policy assertion, but as a chain from ACPP-CR through ACPN-CR to ACPD-CR. Regulators and courts see provable privilege, not claimed privilege.",
      },
    ],
  },
  {
    id: "FAM-LE",
    gp: "GP-#540–#543",
    pcm: "PCM-CCCCXXVII–CCCCXXX",
    name: "Legal Discovery & Evidence Chain",
    tagline: "Chain of custody for digital evidence through AI processing. Collection completeness is provable from the Merkle root.",
    theme: "rose",
    nucleusPath: `${NUCLEUS_BASE}/nucleus-evidence-chain`,
    standards: ["FRCP Rules 26, 34, 37(e)", "EDRM", "FRE 901(b)(9)", "ISO 27001 §A.12.3"],
    inventions: [
      {
        id: "LEDC-CR",
        icon: FolderSearch,
        name: "Legal Evidence Discovery Chain",
        desc: "Per-document chain of custody from ingestion through every AI event — classify, privilege-flag, redact, produce, withhold. Every document gets LEDC-CR at collection open. The Merkle root proves no documents were added or removed post-close.",
      },
      {
        id: "LEPR-CR",
        icon: FileStack,
        name: "Legal Evidence Provenance Receipt",
        desc: "Full provenance for every document: custodian chain, transformation history (OCR, translation, format conversion), and AI processing events — all anchored to the native-file SHA-256 hash. The produced version traces to the original through an unbroken signed chain.",
      },
      {
        id: "LESC-CR",
        icon: ShieldAlert,
        name: "Legal Evidence Suppression Guard",
        desc: "Every document in the collection root must account for itself (produced, withheld with basis, or clawed back). Any unaccounted document generates LESC_UNACCOUNTED — a signed spoliation indicator under FRCP Rule 37(e) before production closes.",
      },
      {
        id: "LESD-CR",
        icon: ShieldCheck,
        name: "Evidence Sovereignty Declaration",
        desc: "Multi-year archival seal: LEDC roots, LEPR provenance records, and LESC suppression results aggregate into one sovereignty receipt through the LONG-CR archival path. 18 months later, after an engagement closes, the proof is still there and court-ready.",
      },
    ],
  },
];

// ── Theme helpers ─────────────────────────────────────────────────────────────

function themeClasses(theme: string) {
  const map: Record<string, { badge: string; border: string; dot: string; bg: string; link: string }> = {
    amber: {
      badge:  "border-amber-500/30  bg-amber-500/10  text-amber-300",
      border: "border-amber-500/20  hover:border-amber-500/40",
      dot:    "bg-amber-400",
      bg:     "bg-amber-500/5",
      link:   "text-amber-400 hover:text-amber-300",
    },
    violet: {
      badge:  "border-violet-500/30 bg-violet-500/10 text-violet-300",
      border: "border-violet-500/20 hover:border-violet-500/40",
      dot:    "bg-violet-400",
      bg:     "bg-violet-500/5",
      link:   "text-violet-400 hover:text-violet-300",
    },
    rose: {
      badge:  "border-rose-500/30   bg-rose-500/10   text-rose-300",
      border: "border-rose-500/20   hover:border-rose-500/40",
      dot:    "bg-rose-400",
      bg:     "bg-rose-500/5",
      link:   "text-rose-400 hover:text-rose-300",
    },
  };
  return map[theme] ?? map.violet;
}

// ── Main component ────────────────────────────────────────────────────────────

export default function PcmCapabilities() {
  return (
    <section className="py-20 border-t border-border bg-background">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl space-y-14">

        {/* ── Section header ─────────────────────────────────────────── */}
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 mb-5 px-3 py-1.5 rounded-full border border-border bg-card/50 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Guardian Posse Nucleus — PCM Governance Layer
          </div>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4 leading-tight">
            12 filed innovations underneath this interface
          </h2>
          <p className="text-muted-foreground text-base leading-relaxed max-w-2xl">
            Every session you run on Verified Legal AI is governed by three interlocking patent families —
            covering execution authority, attorney-client privilege, and evidence chain of custody.
            The copy below is the same specification text filed with the USPTO. Click any family header to read the full Nucleus page.
          </p>
          <div className="flex flex-wrap gap-3 mt-5">
            {["FRE 502", "ABA FO 512", "EU AI Act", "FRCP 37(e)", "NIST AI RMF", "ISO 42001"].map(s => (
              <span key={s} className="text-[10px] font-mono text-muted-foreground border border-border rounded px-2 py-1">{s}</span>
            ))}
          </div>
        </div>

        {/* ── Family cards ───────────────────────────────────────────── */}
        <div className="space-y-10">
          {FAMILIES.map(fam => {
            const tc = themeClasses(fam.theme);
            return (
              <div key={fam.id} className={`rounded-2xl border ${tc.border} ${tc.bg} p-6 md:p-8 transition-colors`}>

                {/* Family header */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border tracking-widest uppercase ${tc.badge}`}>
                        {fam.id}
                      </span>
                      <span className="text-[9px] font-mono text-muted-foreground border border-border rounded px-2 py-0.5">
                        {fam.gp} · {fam.pcm}
                      </span>
                      <span className="text-[9px] font-mono text-muted-foreground border border-border rounded px-2 py-0.5">
                        GUARDIAN POSSE IP · SUBMITTED
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-1">{fam.name}</h3>
                    <p className="text-sm text-muted-foreground max-w-xl leading-relaxed">{fam.tagline}</p>
                  </div>
                  <a
                    href={fam.nucleusPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 text-xs font-mono shrink-0 transition-colors ${tc.link}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Full Nucleus page
                    <ArrowRight className="w-3 h-3" />
                  </a>
                </div>

                {/* Inventions grid */}
                <div className="grid sm:grid-cols-2 gap-3 mb-5">
                  {fam.inventions.map(inv => {
                    const Icon = inv.icon;
                    return (
                      <div key={inv.id} className="rounded-xl border border-white/8 bg-background/40 p-4 space-y-2">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded-lg border border-white/8 bg-white/5`}>
                            <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                          </div>
                          <span className="text-[9px] font-mono font-bold text-muted-foreground tracking-wider">{inv.id}</span>
                        </div>
                        <p className="text-xs font-semibold text-foreground/90">{inv.name}</p>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">{inv.desc}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Standards */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-white/6">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60">Governing standards:</span>
                  {fam.standards.map(s => (
                    <span key={s} className="text-[10px] font-mono text-muted-foreground">{s}</span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Nucleus backlink strip ──────────────────────────────────── */}
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground mb-1">
              Guardian Posse Nucleus — full IP portfolio
            </p>
            <p className="text-xs text-muted-foreground max-w-lg">
              The three legal AI families above are part of a 182-innovation portfolio spanning
              RTOS governance, cybersecurity, AI model integrity, cross-domain operations, and
              post-quantum cryptography. The Nucleus is the patent and PCM record for all of it.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            {[
              { label: "FAM-LX — Legal Execution", path: `${NUCLEUS_BASE}/nucleus-legal-execution` },
              { label: "FAM-LP — Privilege Preservation", path: `${NUCLEUS_BASE}/nucleus-privilege-preservation` },
              { label: "FAM-LE — Evidence Chain", path: `${NUCLEUS_BASE}/nucleus-evidence-chain` },
              { label: "Full Nucleus portfolio →", path: `${NUCLEUS_BASE}/` },
            ].map(l => (
              <a
                key={l.path}
                href={l.path}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-primary hover:text-primary/80 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                {l.label}
              </a>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
