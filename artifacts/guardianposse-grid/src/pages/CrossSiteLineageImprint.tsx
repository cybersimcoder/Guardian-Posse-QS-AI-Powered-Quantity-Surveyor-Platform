/**
 * Cross-site Lineage Imprint (CLI) — GP-#328 · PCM-CCXV
 *
 * End-to-end data lineage from source authorization to destination delivery.
 * Proves that a specific data item traveled from Network A to Network B
 * unmodified, with the complete authorization chain visible at both ends.
 * Every hop in transit either witnesses the data or the gap is detectable.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  GitBranch, Hash, ArrowRight, Shield, CheckCircle2, AlertTriangle,
  ExternalLink, ChevronRight, GitMerge, Link2, Network, Database,
  Activity, Eye, Lock, Zap,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// The lineage chain stages
// ─────────────────────────────────────────────────────────────────────────────

const CHAIN_STAGES = [
  {
    seq: "01",
    event: "DRAR Event",
    type: "DATA_AUTH",
    color: "border-violet-500/40 bg-violet-500/8 text-violet-400",
    desc: "Bilateral authorization in LES spine establishes the legal basis and authorized data categories. The DRAR spine_head becomes the root anchor of the CLI chain.",
    fields: ["drar_spine_head (CLI root anchor)", "releasing_domain_id", "authorized_categories_hash", "constraint_policy_hash"],
    claim: "All downstream CLI records reference this head — an unauthorized data flow has no DRAR head to reference.",
  },
  {
    seq: "02",
    event: "Origin Commitment",
    type: "CLI_ORIGIN",
    color: "border-emerald-500/40 bg-emerald-500/8 text-emerald-400",
    desc: "At the source (releasing domain), the data item is hash-committed before any transmission begins. This is the origin hash — the cryptographic identity of the data before it leaves the source.",
    fields: ["drar_head (root anchor ref)", "data_origin_hash = SHA-256(data_bytes)", "data_category", "source_system_id", "origin_seq (LES spine_seq at source)"],
    claim: "data_origin_hash is the source-of-truth for the data item's identity. Any modification in transit produces a different hash.",
  },
  {
    seq: "03",
    event: "Transit Witness (0..N)",
    type: "CLI_TRANSIT",
    color: "border-amber-500/40 bg-amber-500/8 text-amber-400",
    desc: "Each intermediate network or relay that handles the data commits a transit witness — a hash of the data at that hop and a pointer to the previous CLI head. A gap in the transit chain (no witness for a hop that should have been instrumented) is detectable.",
    fields: ["prev_cli_head", "data_hash_at_hop = SHA-256(data_received)", "relay_system_id", "hop_seq"],
    claim: "data_hash_at_hop must equal data_origin_hash. A deviation at any hop isolates the modification to between that hop and the prior hop.",
  },
  {
    seq: "04",
    event: "Delivery Confirmation",
    type: "CLI_DELIVERY",
    color: "border-cyan-500/40 bg-cyan-500/8 text-cyan-400",
    desc: "At the destination (receiving domain), the data item is hashed on receipt and committed to the destination's LES spine. This is the CLI close — the chain from DRAR root to delivery is complete.",
    fields: ["prev_cli_head (last transit or origin)", "data_delivery_hash = SHA-256(data_received_bytes)", "destination_system_id", "delivery_seq (LES spine_seq at destination)", "csnr_ref (CSNR spine_head if cross-spine sync applied)"],
    claim: "data_delivery_hash = data_origin_hash proves end-to-end integrity. Mismatch proves tampering at or before the delivery hop.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// What existing inventions cover vs. what CLI adds
// ─────────────────────────────────────────────────────────────────────────────

const COVERAGE_COMPARISON = [
  {
    layer: "Authorization in place before data flows",
    prior: "WPR (GP-#324) / DRAR (GP-#327)",
    cli: "CLI references DRAR head — authorization is anchor of lineage, not separate",
    addedValue: "Authorization and lineage are a single chain, not parallel records",
  },
  {
    layer: "Format integrity of exchanged data",
    prior: "FAM-IT DXF-CR (GP-#235) — data exchange format receipt",
    cli: "CLI hashes actual data bytes, not just format compliance",
    addedValue: "Content integrity (what bytes) not just format compliance (how structured)",
  },
  {
    layer: "Site-to-site receipt for ongoing sync",
    prior: "FAM-DA SIT-CR (GP-#239) / REP-CR (GP-#240)",
    cli: "CLI covers first-time transfer; binds authorization; covers transit hops",
    addedValue: "Inaugural transfers, multi-hop transit, authorization binding",
  },
  {
    layer: "Data at-rest tamper evidence",
    prior: "VeriGate CRTA chain",
    cli: "CLI covers data in-transit; can reference VeriGate anchor at destination",
    addedValue: "In-transit integrity (VeriGate covers at-rest; CLI closes the transit gap)",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Proof claims
// ─────────────────────────────────────────────────────────────────────────────

const PROOF_CLAIMS = [
  {
    id: "CLI.1",
    label: "Origin-to-Delivery Integrity",
    text: "data_delivery_hash = data_origin_hash is a necessary condition for end-to-end integrity. A mismatch proves modification in transit — without inspecting intermediate logs, without trusting any relay, using only the origin commitment and the delivery confirmation.",
  },
  {
    id: "CLI.2",
    label: "Authorization Anchoring",
    text: "Every CLI chain begins with a DRAR spine_head reference. A CLI record without a valid DRAR antecedent (DRAR spine_head not found in the releasing domain's LES, or DRAR event is expired/inactive) is structurally unauthorized. The lineage and the authorization are a single chain — they cannot be separated.",
  },
  {
    id: "CLI.3",
    label: "Transit Gap Detection",
    text: "If a relay system should have produced a CLI_TRANSIT record but did not, the gap is detectable: the prior CLI head referenced in the delivery record skips over that relay's expected sequence position. Absence of a transit witness is as meaningful as presence of one — gaps are evidence.",
  },
  {
    id: "CLI.4",
    label: "Non-Repudiation of Delivery",
    text: "The receiving system commits the CLI_DELIVERY record to its own LES spine. The delivery commitment is in the receiving domain's monotonic spine_seq — the receiving system cannot deny having received the data item, because the denial would require invalidating its own spine.",
  },
  {
    id: "CLI.5",
    label: "Constraint Propagation",
    text: "The DRAR's constraint_policy_hash is referenced in the CLI_ORIGIN record. Every downstream system that receives the CLI chain can read the constraint policy governing this data without any separate policy lookup. The constraints travel with the lineage — not as metadata that can be stripped, but as a hash reference in the chain.",
  },
];

export default function CrossSiteLineageImprint() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-CLI-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "328"],
              ["PCM",     "CCXV"],
              ["Bridges", "DRAR · WPR · LES · CSNR · FAM-DA · VeriGate"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <GitBranch className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">
                Cross-site Lineage Imprint (CLI)
              </h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              End-to-end data lineage from source authorization through transit to destination delivery.
              Every hop either witnesses the data or the gap is detectable. The authorization (DRAR)
              is the root anchor of the lineage chain — lineage and authorization are inseparable.
              GP-#328 · PCM-CCXV.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["NIST SP 800-47", "NIST SP 800-171 3.13", "CMMC SC.L2-3.13.8", "FIPS 180-4", "DoDD 8582.01"].map(r => (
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
            Bridge Gap — Authorization and Delivery Are Currently Disconnected
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            An ISA or DUA authorizes data sharing. The data is transferred. The destination receives it.
            Currently, no system cryptographically connects these three facts: the same data item that
            was authorized was the same data item that was transmitted and the same data item that was
            received. The authorization lives in one system, the transfer logs in another, the receipt
            in a third — all siloed. An investigator cannot prove end-to-end integrity or confirm that
            only authorized data categories crossed the boundary. CLI closes this by making the
            authorization the cryptographic root of the lineage chain — they cannot be separated.
          </p>
        </div>

        {/* ── §1: The four-stage CLI chain ──────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">The Four-Stage CLI Chain</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            A complete CLI chain for one data transfer spans four event types. Each builds on the
            previous — the chain is a single cryptographic sequence from authorization root to
            delivery confirmation.
          </p>
          <div className="space-y-3">
            {CHAIN_STAGES.map((s, i) => (
              <div key={s.seq}>
                <div className={`border rounded-xl overflow-hidden ${s.color} border-l-4`}>
                  <div className={`px-4 py-2.5 border-b border-border/30 flex items-center gap-3 ${s.color}`}>
                    <span className="text-[13px] font-mono opacity-50">#{s.seq}</span>
                    <span className="text-[13px] font-mono font-bold">{s.event}</span>
                    <span className="text-[8px] font-mono px-1.5 py-0.5 rounded border border-current/30 bg-black/20 opacity-70">{s.type}</span>
                  </div>
                  <div className="px-4 py-3 bg-muted/3 space-y-3">
                    <p className="text-[13px] text-muted-foreground leading-relaxed">{s.desc}</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/40">Key fields</p>
                        {s.fields.map(f => (
                          <div key={f} className="flex items-start gap-1.5 text-[13px] font-mono text-muted-foreground/60">
                            <ChevronRight className="w-2.5 h-2.5 shrink-0 mt-0.5 opacity-30" />
                            {f}
                          </div>
                        ))}
                      </div>
                      <div className="bg-black/20 rounded-lg px-3 py-2">
                        <p className="text-[8px] font-mono uppercase tracking-widest opacity-40 mb-1">Proof contribution</p>
                        <p className="text-[13px] font-mono text-muted-foreground/70 leading-relaxed">{s.claim}</p>
                      </div>
                    </div>
                  </div>
                </div>
                {i < CHAIN_STAGES.length - 1 && (
                  <div className="flex justify-center my-1">
                    <ArrowRight className="w-4 h-4 text-muted-foreground/45 rotate-90" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ── §2: CLI vs. prior art coverage ───────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">What CLI Adds to Existing Coverage</h2>
          </div>
          <div className="space-y-2">
            {COVERAGE_COMPARISON.map(({ layer, prior, cli, addedValue }) => (
              <div key={layer} className="border border-border rounded-xl overflow-hidden">
                <div className="px-4 py-2 bg-muted/5 border-b border-border/50">
                  <p className="text-[13px] font-mono font-bold">{layer}</p>
                </div>
                <div className="grid sm:grid-cols-3 gap-0 text-[13px] font-mono">
                  <div className="px-3 py-2 border-r border-border/40 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-widest text-muted-foreground/40">Prior coverage</p>
                    <p className="text-muted-foreground/60">{prior}</p>
                  </div>
                  <div className="px-3 py-2 border-r border-border/40 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-widest text-cyan-400/50">CLI adds</p>
                    <p className="text-cyan-400/70">{cli}</p>
                  </div>
                  <div className="px-3 py-2 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-widest text-primary/40">Novel claim</p>
                    <p className="text-primary/70">{addedValue}</p>
                  </div>
                </div>
              </div>
            ))}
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

        {/* ── §4: CLI record schema ─────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">CLI Record Schema</h2>
          </div>
          <IPNotice context="CLI cross-site data lineage chain construction and authorization-anchored transit integrity architecture" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Event types", "Description"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["cli_event_type",       "all",                  "CLI_ORIGIN / CLI_TRANSIT / CLI_DELIVERY"],
                  ["cli_chain_id",         "all",                  "Unique identifier for this end-to-end lineage instance"],
                  ["drar_head",            "ORIGIN",               "Spine_head of the DRAR event authorizing this transfer — root anchor"],
                  ["prev_cli_head",        "TRANSIT, DELIVERY",    "Chain head of the preceding CLI event — builds lineage chain"],
                  ["data_origin_hash",     "ORIGIN",               "SHA-256 of data bytes at source before transmission"],
                  ["data_hash_at_hop",     "TRANSIT",              "SHA-256 of data bytes as received at this relay — must equal origin_hash"],
                  ["data_delivery_hash",   "DELIVERY",             "SHA-256 of data bytes as received at destination — must equal origin_hash"],
                  ["data_category",        "all",                  "Category of data in this transfer — must be in DRAR authorized_categories"],
                  ["source_system_id",     "ORIGIN",               "System initiating the transfer at the releasing domain"],
                  ["relay_system_id",      "TRANSIT",              "Relay node handling the data at this hop"],
                  ["destination_system_id","DELIVERY",             "Receiving system at the destination domain"],
                  ["cli_seq",              "all",                  "Monotonic CLI chain sequence — gaps = unwitnessed hops"],
                  ["csnr_ref",             "DELIVERY (optional)",  "CSNR spine_head if cross-spine binding applied (GP-#329)"],
                  ["spine_head",           "all",                  "LES spine_head at the domain where this record is committed"],
                ].map(([field, events, desc]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap">{field}</td>
                    <td className="py-2 pr-4 text-amber-400/60 text-[8px]">{events}</td>
                    <td className="py-2 text-muted-foreground/60 leading-snug">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">Distributed Trust Chain Package</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              CLI is most effective deployed with DRAR (GP-#327) for authorization anchoring and
              CSNR (GP-#329) for cross-spine binding. Together they provide complete coverage from
              inaugural authorization through transit integrity to dual-spine delivery confirmation.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=CLI%20GP-328%20Inquiry&body=Requesting%20briefing%20on%20CLI%20(GP-%23328%20%C2%B7%20PCM-CCXV)%20and%20the%20Distributed%20Trust%20Chain%20package."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#328 (CLI) is a patent application of Guardian Posse, LLC filed under 35 U.S.C. §111
          and §119(e). Distributed Trust Chain family: WPR (GP-#324), DRAR (GP-#327), CLI (GP-#328),
          CSNR (GP-#329). Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>

      </div>
    </div>
  );
}
