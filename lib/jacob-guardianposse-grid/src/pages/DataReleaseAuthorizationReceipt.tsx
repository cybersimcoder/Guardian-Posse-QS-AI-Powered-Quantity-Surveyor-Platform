/**
 * Data Release Authorization Receipt (DRAR) — GP-#327 · PCM-CCXIV
 *
 * The inaugural authorization event for first-time cross-domain data sharing.
 * Bilateral commitment: both the releasing authority AND the receiving authority
 * must be bound in the HMAC before any data flows. No existing network access
 * control system covers the inaugural authorization — only ongoing sessions.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  FileText, ShieldCheck, Users, Lock, Hash, Clock, AlertTriangle,
  CheckCircle2, ExternalLink, ChevronRight, GitMerge, Link2, Network,
  Eye, Scale, Key, Database,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Bilateral vs. unilateral authorization comparison
// ─────────────────────────────────────────────────────────────────────────────

const COMPARISON = [
  {
    label: "WPR — Work Permit Receipt Chain (GP-#324)",
    type: "Unilateral",
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/8",
    when: "A single authority authorizes a specific actor to access a defined domain",
    examples: ["HP officer authorizes worker for radiation zone", "Network admin authorizes system for existing data feed"],
    binding: ["Authorizing actor identity (1 party)", "Domain/zone identifier", "Work scope / data category", "Time window"],
    proofClaim: "PERMIT event by single authority precedes ACCESS event in LES spine",
  },
  {
    label: "DRAR — Data Release Authorization Receipt (GP-#327)",
    type: "Bilateral",
    color: "text-violet-400 border-violet-500/30 bg-violet-500/8",
    when: "Two previously unconnected networks establish a first-time data sharing agreement — BOTH sides must commit",
    examples: ["First-time data exchange between two agency networks", "Initial inter-organizational data sharing under a new ISA/DUA"],
    binding: [
      "Releasing authority identity (Party A)",
      "Receiving authority identity (Party B — mandatory bilateral)",
      "Legal instrument hash (ISA/DUA/MOU)",
      "Authorized data categories",
      "Retention/dissemination constraints",
      "Expiry and renewal conditions",
    ],
    proofClaim: "Bilateral DRAR event (both authorities in HMAC) precedes first DATA_FLOW in LES spine from source to destination",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Legal instruments
// ─────────────────────────────────────────────────────────────────────────────

const LEGAL_INSTRUMENTS = [
  { abbr: "ISA",  name: "Interconnection Security Agreement",       framework: "NIST SP 800-47 Rev. 1",   domain: "Federal agency interconnections" },
  { abbr: "DUA",  name: "Data Use Agreement",                       framework: "45 CFR §164.514(e)",       domain: "Health / privacy data sharing" },
  { abbr: "MOU",  name: "Memorandum of Understanding",              framework: "OMB A-130 §8",             domain: "Inter-agency / cross-org" },
  { abbr: "CDA",  name: "Confidential Disclosure Agreement",        framework: "FAR 52.227-14",            domain: "DoD / contractor data sharing" },
  { abbr: "DSCA", name: "Data Sharing and Custodianship Agreement", framework: "DoDD 5400.11",             domain: "DoD operational data" },
  { abbr: "ISM",  name: "Information Sharing and Safeguarding",     framework: "EO 13691 / CISA guidance", domain: "Critical infrastructure sectors" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Proof claims
// ─────────────────────────────────────────────────────────────────────────────

const PROOF_CLAIMS = [
  {
    id: "DRAR.1",
    label: "Inaugural Authorization Invariant",
    text: "A DATA_FLOW event from source_domain_id=A to destination_domain_id=B, without a prior DRAR event in the LES spine with releasing_domain=A, receiving_domain=B, status=ACTIVE, is structural proof of an unauthorized inaugural data transmission. This is provable from the LES event log alone.",
  },
  {
    id: "DRAR.2",
    label: "Bilateral Commitment Binding",
    text: "Both releasing_authority_id and receiving_authority_id are bound in the DRAR event's HMAC material. Neither party can deny having committed to the authorization. A DRAR signed by only one party is structurally distinguishable — the single-party version has a different HMAC structure from the bilateral version. Unilateral authorization cannot be misrepresented as bilateral.",
  },
  {
    id: "DRAR.3",
    label: "Legal Basis Immutability",
    text: "The legal instrument (ISA/DUA/MOU) is bound in the DRAR payload as legal_basis_hash = SHA-256 of the executed document. Post-hoc modification of the legal instrument — changing authorized categories, extending the authorization window, adding recipient systems — produces a different hash and therefore a different DRAR event. The original authorization is permanent in the spine.",
  },
  {
    id: "DRAR.4",
    label: "Data Category Scoping",
    text: "authorized_categories_hash binds the specific data classifications authorized for sharing. A DATA_FLOW event carrying data_category=C that does not appear in the DRAR authorized_categories is structural proof of an out-of-scope data transmission — provable without inspecting the actual data content.",
  },
  {
    id: "DRAR.5",
    label: "Expiry and Renewal Chain",
    text: "DRAR events carry auth_end timestamps. Renewal extends the authorization via a new DRAR event that references the original DRAR spine_head. A DATA_FLOW event after auth_end, without a renewal DRAR event between auth_end and the DATA_FLOW, is structural proof of an expired authorization violation. No active enforcement needed — passive verifier detects it.",
  },
  {
    id: "DRAR.6",
    label: "Cross-domain Constraint Propagation",
    text: "Dissemination constraints (NOFORN / REL TO / ORCON / proprietary) are bound as constraint_policy_hash in the DRAR event. A downstream system receiving data cannot claim ignorance of constraints — the constraint hash is available from the DRAR record at the time of receipt, and the CLI chain (GP-#328) binds the constraint hash into the lineage record at each hop.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Bridges
// ─────────────────────────────────────────────────────────────────────────────

const BRIDGES = [
  {
    gp: "GP-#324",
    label: "WPR — Work Permit Receipt Chain",
    href: "/work-permit-receipt-chain",
    color: "text-emerald-400",
    role: "DRAR extends WPR's authorization-before-access invariant to bilateral, inaugural scenarios. WPR covers single-authority access; DRAR covers dual-authority data release agreements. Together they provide complete authorization coverage across all access types.",
  },
  {
    gp: "GP-#328",
    label: "CLI — Cross-site Lineage Imprint",
    href: "/cross-site-lineage-imprint",
    color: "text-cyan-400",
    role: "CLI references the DRAR receipt head in its lineage chain. Every data item traveling from A to B carries a pointer to the DRAR that authorized its release — the lineage is authorization-anchored, not just integrity-anchored.",
  },
  {
    gp: "GP-#322",
    label: "LES — Lifecycle Evidence Spine",
    href: "/lifecycle-evidence-spine",
    color: "text-primary",
    role: "DRAR events are committed to the LES spine as DATA_AUTH-type events. The spine's monotonic seq guarantees the DRAR event precedes all DATA_FLOW events in the same spine — the invariant is structural, not enforced.",
  },
  {
    gp: "GP-#234–#237",
    label: "FAM-IT — IT/OT Bridge",
    href: "/it-ot-bridge",
    color: "text-amber-400",
    role: "FAM-IT's DXF-CR (Data Exchange Format Receipt) covers the format integrity of ongoing data exchanges. DRAR covers the authorization prerequisite — the DXF-CR proves the format was respected; DRAR proves the authorization was in place before the exchange began.",
  },
];

export default function DataReleaseAuthorizationReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-DRAR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "327"],
              ["PCM",     "CCXIV"],
              ["Bridges", "WPR · CLI · LES · FAM-IT · FAM-DA"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <Scale className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">
                Data Release Authorization Receipt (DRAR)
              </h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              The inaugural authorization event for first-time cross-domain data sharing.
              A bilateral cryptographic commitment — both the releasing authority and the receiving
              authority bound in the same HMAC — that must exist in the LES spine before
              any data flows between previously-unconnected networks. GP-#327 · PCM-CCXIV.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["NIST SP 800-47 Rev.1", "CMMC AC.L2-3.1.3", "OMB A-130 §8", "FISMA 44 U.S.C. §3554", "DoDD 8582.01", "EO 13691"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">
                  {r}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — The Inaugural Authorization Blind Spot
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Every network access control standard — NIST SP 800-47, CMMC, FISMA — requires
            an executed authorization agreement before inter-network data sharing begins.
            No existing cryptographic system binds the moment that agreement was established
            relative to the moment data actually started flowing. An ISA can be signed,
            backdated, and filed after the fact. The two parties' records of the agreement
            can diverge. The authorized data categories can be expanded post-hoc. DRAR
            closes the inaugural authorization blind spot with a bilateral HMAC commitment
            that is tamper-evident, bilateral, and positioned in the LES spine before any
            DATA_FLOW event is permitted.
          </p>
        </div>

        {/* ── §1: Bilateral vs. Unilateral ─────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">Bilateral vs. Unilateral Authorization — Why It Matters</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            WPR handles unilateral authorization — a single authority grants access to a single actor.
            First-time inter-network data sharing requires bilateral authorization — two independent
            authorities, each with their own accountability, must both commit before data flows.
            DRAR is the bilateral extension of WPR.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            {COMPARISON.map((c) => (
              <div key={c.label} className={`border rounded-xl p-4 space-y-3 ${c.color}`}>
                <div className="space-y-0.5">
                  <p className="text-[13px] font-mono uppercase tracking-widest opacity-70">{c.type}</p>
                  <p className="text-[13px] font-bold font-mono">{c.label}</p>
                </div>
                <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{c.when}</p>
                <div className="space-y-1">
                  <p className="text-[8px] font-mono uppercase tracking-widest opacity-50">Bound in HMAC</p>
                  {c.binding.map(b => (
                    <div key={b} className="flex items-start gap-1.5 text-[13px] font-mono text-muted-foreground/70">
                      <ChevronRight className="w-2.5 h-2.5 shrink-0 mt-0.5 opacity-40" />
                      {b}
                    </div>
                  ))}
                </div>
                <div className="bg-black/20 rounded px-2 py-1.5">
                  <p className="text-[13px] font-mono leading-relaxed opacity-70">{c.proofClaim}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §2: Legal instruments ─────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">Legal Instrument Binding</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            The legal instrument authorizing a data sharing arrangement — ISA, DUA, MOU, CDA, DSCA — is
            bound in the DRAR event as <code className="font-mono text-primary/80 text-[13px]">legal_basis_hash = SHA-256(executed_document)</code>.
            Any post-hoc modification to the legal instrument produces a different hash and is detectable.
            The original authorized scope is permanent.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Instrument", "Full name", "Framework", "Domain"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {LEGAL_INSTRUMENTS.map(({ abbr, name, framework, domain }) => (
                  <tr key={abbr} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 font-bold">{abbr}</td>
                    <td className="py-2 pr-4 text-foreground/70">{name}</td>
                    <td className="py-2 pr-4 text-amber-400/70">{framework}</td>
                    <td className="py-2 text-muted-foreground/60">{domain}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-muted/5 border border-border rounded-xl p-4 space-y-2">
            <p className="text-[13px] font-bold font-mono">Hash-binding the legal instrument</p>
            <div className="font-mono text-[13px] bg-black/20 rounded-lg p-3 space-y-1">
              <p className="text-muted-foreground/40">// DRAR event construction</p>
              <p><span className="text-primary/70">legal_basis_hash</span> = SHA-256(<span className="text-amber-400">executed_isa_or_dua_bytes</span>)</p>
              <p><span className="text-primary/70">authorized_categories_hash</span> = SHA-256(<span className="text-amber-400">JSON.stringify(sorted(data_categories))</span>)</p>
              <p><span className="text-primary/70">constraint_policy_hash</span> = SHA-256(<span className="text-amber-400">JSON.stringify(dissemination_constraints)</span>)</p>
              <p><span className="text-primary/70">payload_hash</span> = SHA-256(<span className="text-amber-400">legal_basis_hash ∥ categories_hash ∥ constraint_hash ∥ auth_window</span>)</p>
              <p><span className="text-primary/70">hmac_input</span> = SHA-256(<span className="text-emerald-400">releasing_auth_id</span> ∥ <span className="text-violet-400">receiving_auth_id</span> ∥ <span className="text-amber-400">payload_hash</span> ∥ spine_seq ∥ ts)</p>
              <p><span className="text-primary/70">spine_head</span> = SHA-256(<span className="text-amber-400">prev_spine_head ∥ hmac_input</span>)</p>
            </div>
            <p className="text-[13px] text-muted-foreground/50 leading-relaxed">
              Both releasing and receiving authority identities are in the HMAC input — not just the
              payload. This means the bilateral commitment is part of the spine_head itself.
              A unilateral DRAR (single authority) produces a structurally different spine_head
              and is distinguishable without decryption.
            </p>
          </div>
        </section>

        {/* ── §3: Proof claims ──────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§3</span>
            <h2 className="text-base font-bold">Proof Claims</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {PROOF_CLAIMS.map((c) => (
              <div key={c.id} className="border border-border rounded-xl p-4 space-y-2 bg-muted/5">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono text-primary/70">{c.id}</span>
                  <span className="text-xs font-bold">{c.label}</span>
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── §4: DRAR event schema ─────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">DRAR Event Schema — LES Spine Record</h2>
          </div>
          <IPNotice context="DRAR bilateral data release authorization architecture and inaugural cross-domain data sharing receipt construction" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Type", "Description", "In HMAC"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["event_type",                "enum",     "DATA_AUTH — distinguishes DRAR from PERMIT (WPR), CALC, SURVEY", "✓"],
                  ["drar_id",                   "string",   "Unique authorization identifier for this bilateral agreement",    "✓"],
                  ["releasing_domain_id",        "string",   "Source network/domain identifier (Party A)",                    "✓"],
                  ["receiving_domain_id",        "string",   "Destination network/domain identifier (Party B)",               "✓"],
                  ["releasing_authority_id",     "string",   "Identity of Party A's authorizing official — bilateral key",    "✓ bilateral"],
                  ["receiving_authority_id",     "string",   "Identity of Party B's authorizing official — bilateral key",    "✓ bilateral"],
                  ["legal_basis_hash",           "hex-64",   "SHA-256 of executed ISA/DUA/MOU/CDA document bytes",            "✓"],
                  ["authorized_categories_hash", "hex-64",   "SHA-256 of sorted authorized data category list",               "✓"],
                  ["constraint_policy_hash",     "hex-64",   "SHA-256 of dissemination/retention constraint policy",          "✓"],
                  ["auth_start",                 "ISO-8601", "Effective start of authorization window",                       "✓"],
                  ["auth_end",                   "ISO-8601", "Expiry of authorization — renewal requires new DRAR event",     "✓"],
                  ["renewal_of_drar_head",       "hex-64?",  "References prior DRAR spine_head if this is a renewal",        "✓ if present"],
                  ["spine_seq",                  "uint64",   "LES monotonic sequence position — must precede DATA_FLOW",      "✓ in spine_head"],
                  ["spine_head",                 "hex-64",   "SHA-256 chain head after this event",                          "derived"],
                ].map(([field, type, desc, hmac]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap">{field}</td>
                    <td className="py-2 pr-4 text-violet-400/70">{type}</td>
                    <td className="py-2 pr-4 text-muted-foreground/60 leading-snug">{desc}</td>
                    <td className="py-2 text-amber-400/70 whitespace-nowrap">{hmac}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §5: Chain bridges ─────────────────────────────────────────────── */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§5</span>
            <h2 className="text-base font-bold">Chain Bridges</h2>
          </div>
          <div className="space-y-3">
            {BRIDGES.map((b) => (
              <div key={b.gp} className="border border-border rounded-xl p-4 flex items-start gap-4 bg-muted/5">
                <GitMerge className={`w-4 h-4 shrink-0 mt-0.5 ${b.color}`} />
                <div className="space-y-1">
                  <a href={b.href} className={`text-xs font-bold font-mono hover:underline ${b.color}`}>
                    {b.label} <span className="text-muted-foreground/40 font-normal">{b.gp}</span>
                  </a>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{b.role}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">Procurement &amp; Licensing</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              DRAR is available for DoD, SOCOM, CISA-regulated operators, and agencies establishing
              new inter-network data sharing arrangements. Companion inventions WPR (GP-#324),
              CLI (GP-#328), and CSNR (GP-#329) are available as a complete Distributed Trust
              Chain package. Briefings available under NDA.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=DRAR%20GP-327%20Inquiry&body=Requesting%20briefing%20on%20DRAR%20(GP-%23327%20%C2%B7%20PCM-CCXIV)%20and%20the%20Distributed%20Trust%20Chain%20package."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#327 (DRAR) is a patent application of Guardian Posse, LLC filed under 35 U.S.C. §111
          and §119(e). Part of the Distributed Trust Chain family: WPR (GP-#324), DRAR (GP-#327),
          CLI (GP-#328), CSNR (GP-#329). Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>

      </div>
    </div>
  );
}
