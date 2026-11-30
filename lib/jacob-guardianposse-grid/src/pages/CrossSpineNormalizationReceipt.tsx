/**
 * Cross-Spine Normalization Receipt (CSNR) — GP-#329 · PCM-CCXVI
 *
 * When two independent LES spines at different sites both commit to the
 * same cross-site data exchange event, each spine records the other's
 * head at the moment of exchange — creating a mutual commitment that
 * an auditor can verify from either spine alone, without trusting the other.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  GitMerge, Hash, Lock, CheckCircle2, AlertTriangle, ExternalLink,
  ChevronRight, Link2, Network, Activity, Eye, ArrowLeftRight,
  Shield, Database, Zap,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// The cross-spine mutual commitment construction
// ─────────────────────────────────────────────────────────────────────────────

const MUTUAL_COMMITMENT_STEPS = [
  {
    step: "01",
    site: "Both sites — CLI chain is complete",
    action: "CLI_DELIVERY event is committed to Site B's LES spine at spine_seq=N_B",
    detail: "The end-to-end lineage from DRAR through transit to delivery is complete. The delivery is in Site B's spine. Site A's spine has the CLI_ORIGIN at spine_seq=N_A.",
    color: "text-cyan-400",
  },
  {
    step: "02",
    site: "Site A exchanges spine state with Site B",
    action: "Sites exchange their current LES spine_heads out-of-band (API, secure channel, or shared ledger)",
    detail: "Site A learns Site B's current spine_head (spine_head_B at seq=N_B). Site B learns Site A's current spine_head (spine_head_A at seq=N_A). No data content is exchanged — only the 32-byte SHA-256 heads.",
    color: "text-amber-400",
  },
  {
    step: "03",
    site: "Site A — commits CSNR event to its own spine",
    action: "CSNR event in Site A's LES: binds peer_spine_head = spine_head_B(N_B)",
    detail: "Site A's CSNR event says: 'At this moment (A's spine_seq=N_A+1), Site B's spine head was spine_head_B.' This is Site A's attestation of Site B's state at the time of the exchange.",
    color: "text-emerald-400",
  },
  {
    step: "04",
    site: "Site B — commits CSNR event to its own spine",
    action: "CSNR event in Site B's LES: binds peer_spine_head = spine_head_A(N_A)",
    detail: "Site B's CSNR event says: 'At this moment (B's spine_seq=N_B+1), Site A's spine head was spine_head_A.' This is Site B's attestation of Site A's state at the time of the exchange.",
    color: "text-violet-400",
  },
  {
    step: "05",
    site: "Auditor — cross-spine verification",
    action: "Auditor reads both spines and checks mutual CSNR references",
    detail: "From Site A's CSNR: expected Site B's head = X. Compute Site B's actual head at seq=N_B = Y. If X=Y: Site A's attestation is consistent. Repeat from Site B's CSNR. If both are consistent: the exchange event is mutually confirmed by both spines independently. If either is inconsistent: one site fabricated or modified its CSNR record.",
    color: "text-primary",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Proof claims
// ─────────────────────────────────────────────────────────────────────────────

const PROOF_CLAIMS = [
  {
    id: "CSNR.1",
    label: "Mutual Attestation Without Trust",
    text: "An auditor with access to both spine event logs can verify the mutual CSNR references without trusting either site's self-report. If Site A's CSNR says Site B's head was X, the auditor computes Site B's head from Site B's event log at the relevant seq position. Agreement proves consistency; disagreement proves fabrication in one spine.",
  },
  {
    id: "CSNR.2",
    label: "Retroactive Fabrication Detection",
    text: "If Site A attempts to retroactively insert a fake CLI_DELIVERY event into its spine history, doing so changes all subsequent spine_heads in Site A's chain. Site B's CSNR record, which references Site A's head at the time of the original exchange, will no longer match Site A's recomputed head. The fabrication is detectable from Site B's spine alone.",
  },
  {
    id: "CSNR.3",
    label: "Exchange Event Timestamp Binding",
    text: "The CSNR event's LES spine_seq at each site bounds the exchange event's temporal position within each site's lifecycle. The exchange occurred after Site A's spine_seq=N_A and after Site B's spine_seq=N_B — provable from the monotonic sequence, not from clocks that can be manipulated.",
  },
  {
    id: "CSNR.4",
    label: "Sparse Cross-Spine Graph",
    text: "CSNR does not require continuous real-time synchronization between spines. It is a single event committed per exchange — a sparse cross-spine binding. Sites can operate independently and commit CSNR records only at actual exchange events. The auditor's verification is O(number of exchanges), not O(all spine events).",
  },
  {
    id: "CSNR.5",
    label: "N-Site Extension",
    text: "The bilateral CSNR construction (two sites) extends to N sites without a central coordinator. A data item passed through three sites (A→B→C) produces three bilateral CSNR pairs: A↔B, B↔C, and optionally A↔C. Each pair is independently verifiable. The N-site lineage is a graph of bilateral commitments — robust to the failure or compromise of any single node.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Comparison with existing approaches
// ─────────────────────────────────────────────────────────────────────────────

const PRIOR_ART_GAPS = [
  {
    approach: "Distributed ledger / shared blockchain",
    gap: "Requires both parties to trust and operate the same ledger infrastructure. CSNR requires only that each party operates its own LES spine independently — no shared infrastructure, no consensus protocol, no ledger operator to trust.",
  },
  {
    approach: "Timestamp authority / timestamping service",
    gap: "Proves existence at a point in time, but not that two parties' records refer to the same event. CSNR proves mutual reference — that each spine explicitly attests to the other's state, not just their own.",
  },
  {
    approach: "Secure multi-party audit log",
    gap: "Requires a shared audit system operated by a third party. CSNR is a first-party construction — each party signs into their own spine, and the mutual reference is what enables cross-verification.",
  },
  {
    approach: "FAM-DA SIT-CR / REP-CR (GP-#239–#240)",
    gap: "FAM-DA covers ongoing site-to-site receipts within the Guardian Posse chain but does not produce a mutual commitment where each spine attests to the other's head. CSNR adds the bilateral attestation layer on top of any existing cross-site receipts.",
  },
];

export default function CrossSpineNormalizationReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-CSNR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "329"],
              ["PCM",     "CCXVI"],
              ["Bridges", "CLI · DRAR · WPR · LES · FAM-DA"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <ArrowLeftRight className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">
                Cross-Spine Normalization Receipt (CSNR)
              </h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              When two independent LES spines at different sites both commit to the same
              cross-site data exchange event, each spine records the other's head at the
              moment of exchange. An auditor can verify the mutual commitment from either
              spine alone — without trusting the other site, without shared infrastructure,
              without a third-party authority. GP-#329 · PCM-CCXVI.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["NIST SP 800-47", "NIST SP 800-53 AU-12", "CMMC AU.L2-3.3.1", "DoDD 5400.11", "OMB A-130 §8"].map(r => (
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
            Bridge Gap — Two Spines, One Exchange Event, No Binding
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            When Site A and Site B each run their own LES spine and exchange data, both spines
            contain events related to that exchange — but the two spines have no cryptographic
            connection. An investigator looking at both spines cannot prove they refer to the same
            exchange event. Site A's spine says it sent data; Site B's spine says it received data;
            neither spine attests to what the other spine said at that moment. Either site could
            retroactively insert, modify, or delete the exchange event from their own spine record
            and the other site's spine would show no sign of the alteration. CSNR closes this gap.
          </p>
        </div>

        {/* ── §1: The five-step mutual commitment ───────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">The Five-Step Mutual Commitment Protocol</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            CSNR is not a consensus protocol — no real-time coordination is required between sites.
            The mutual commitment is achieved through a lightweight exchange of 32-byte spine_heads
            followed by each site committing a CSNR event to its own spine.
          </p>
          <div className="space-y-2">
            {MUTUAL_COMMITMENT_STEPS.map((s) => (
              <div key={s.step} className="border border-border rounded-xl p-4 flex items-start gap-4 bg-muted/5">
                <span className={`text-[13px] font-mono font-bold mt-0.5 shrink-0 ${s.color}`}>#{s.step}</span>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start gap-2 flex-wrap">
                    <p className={`text-[13px] font-mono font-bold ${s.color} shrink-0`}>{s.site}</p>
                  </div>
                  <p className="text-[13px] font-mono text-foreground/70 leading-relaxed">{s.action}</p>
                  <p className="text-[13px] text-muted-foreground/60 leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §2: The mutual reference formula ──────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">CSNR Construction</h2>
          </div>
          <div className="font-mono text-[13px] bg-muted/10 border border-border rounded-xl p-4 space-y-4">
            <p className="text-muted-foreground/50 uppercase tracking-[0.15em] text-[8px] mb-2">CSNR Event — Site A commits</p>
            <div className="bg-black/20 rounded-lg p-3 space-y-1">
              <p className="text-foreground/70">
                csnr_payload = &#123;
              </p>
              <p className="text-foreground/70 pl-4">
                cli_chain_id: <span className="text-amber-400">"cli_2026-07-15-0042"</span>,
              </p>
              <p className="text-foreground/70 pl-4">
                local_spine_seq: <span className="text-emerald-400">N_A</span>,
              </p>
              <p className="text-foreground/70 pl-4">
                <span className="text-emerald-400">local_spine_head</span>: <span className="text-muted-foreground/50">// Site A's head at N_A</span>
              </p>
              <p className="text-foreground/70 pl-4">
                <span className="text-violet-400">peer_spine_head</span>: <span className="text-muted-foreground/50">// Site B's head at N_B — the attestation</span>
              </p>
              <p className="text-foreground/70 pl-4">
                peer_domain_id: <span className="text-amber-400">"site-b.example.gov"</span>,
              </p>
              <p className="text-foreground/70 pl-4">
                exchange_ts: <span className="text-amber-400">"2026-07-15T14:30:00Z"</span>
              </p>
              <p className="text-foreground/70">&#125;</p>
            </div>

            <p className="text-muted-foreground/50 uppercase tracking-[0.15em] text-[8px] mt-3 mb-2">Auditor verification (from Site A's CSNR)</p>
            <div className="bg-black/20 rounded-lg p-3 space-y-1">
              <p className="text-foreground/70"><span className="text-muted-foreground/40">// From Site A's CSNR:</span></p>
              <p className="text-foreground/70">
                expected_B_head = <span className="text-violet-400">csnr_A.peer_spine_head</span>
              </p>
              <p className="text-foreground/70"><span className="text-muted-foreground/40">// Recompute from Site B's event log:</span></p>
              <p className="text-foreground/70">
                actual_B_head = SHA-256_chain(<span className="text-emerald-400">B.events[0..N_B]</span>)
              </p>
              <p className="text-foreground/70 mt-1">
                <span className="text-cyan-400">assert</span>(expected_B_head === actual_B_head)
              </p>
              <p className="text-muted-foreground/40 mt-1">// If equal: Site A's attestation of Site B's state is verified</p>
              <p className="text-muted-foreground/40">// If not equal: either Site A's CSNR is fabricated OR Site B's events were modified</p>
            </div>
          </div>
        </section>

        {/* ── §3: Why not a shared ledger? ──────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§3</span>
            <h2 className="text-base font-bold">Why Not a Shared Ledger or Third-Party Authority</h2>
          </div>
          <div className="space-y-2">
            {PRIOR_ART_GAPS.map(({ approach, gap }) => (
              <div key={approach} className="border border-border rounded-xl p-4 flex items-start gap-4 bg-muted/5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-[13px] font-mono font-bold text-amber-300">{approach}</p>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{gap}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="bg-primary/5 border border-primary/20 rounded-xl px-5 py-4">
            <p className="text-[13px] font-mono font-bold text-primary mb-1.5">CSNR's key distinction</p>
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              CSNR requires each party to operate only their own LES spine. The cross-spine
              binding is achieved by exchanging 32-byte hashes — no shared infrastructure,
              no consensus protocol, no third-party trust. Each site's commitment is in
              their own chain, under their own custody, auditable independently. The mutual
              reference is what enables cross-verification without shared state.
            </p>
          </div>
        </section>

        {/* ── §4: Proof claims ──────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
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

        {/* ── §5: CSNR record schema ────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§5</span>
            <h2 className="text-base font-bold">CSNR Event Schema</h2>
          </div>
          <IPNotice context="CSNR cross-spine mutual commitment construction and bilateral LES spine attestation architecture" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Type", "Description"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["event_type",       "enum",     "CROSS_SPINE — committed to local LES spine"],
                  ["csnr_id",          "string",   "Unique identifier for this bilateral exchange event"],
                  ["cli_chain_id",     "string",   "References the CLI chain (GP-#328) this CSNR is binding"],
                  ["local_domain_id",  "string",   "This site's domain identifier — the spine owner"],
                  ["peer_domain_id",   "string",   "The other site's domain identifier"],
                  ["local_spine_seq",  "uint64",   "This site's spine_seq at time of exchange"],
                  ["local_spine_head", "hex-64",   "This site's spine_head at local_spine_seq — what peer is attesting to us"],
                  ["peer_spine_head",  "hex-64",   "Peer site's spine_head at time of exchange — THIS SITE'S ATTESTATION OF PEER STATE"],
                  ["peer_spine_seq",   "uint64",   "Peer's reported spine_seq corresponding to peer_spine_head"],
                  ["exchange_ts",      "ISO-8601", "Timestamp of the cross-site exchange — informational, spine_seq is authoritative"],
                  ["drar_head",        "hex-64",   "DRAR spine_head authorizing this exchange (GP-#327)"],
                  ["cli_delivery_head","hex-64",   "CLI_DELIVERY spine_head from the receiving domain (GP-#328)"],
                  ["spine_seq",        "uint64",   "Local LES spine position of this CSNR event"],
                  ["spine_head",       "hex-64",   "Local spine_head after this CSNR event — all subsequent events bind to this"],
                ].map(([field, type, desc]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className={`py-2 pr-4 whitespace-nowrap font-bold ${field === "peer_spine_head" ? "text-violet-400" : "text-primary/80"}`}>{field}</td>
                    <td className="py-2 pr-4 text-amber-400/60">{type}</td>
                    <td className="py-2 text-muted-foreground/60 leading-snug">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §6: Complete distributed trust chain map ───────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§6</span>
            <h2 className="text-base font-bold">The Complete Distributed Trust Chain</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            With CSNR, the Distributed Trust Chain family is complete. Four inventions together
            provide cybersecurity-to-data-integrity coverage for first-time cross-domain data sharing:
          </p>
          <div className="space-y-1.5">
            {[
              { gp: "GP-#324", pcm: "PCM-CCXI",  abbr: "WPR",  name: "Work Permit Receipt Chain",       role: "Authorization-before-access temporal proof — any actor, any domain", color: "text-emerald-400" },
              { gp: "GP-#327", pcm: "PCM-CCXIV", abbr: "DRAR", name: "Data Release Authorization Receipt", role: "Bilateral inaugural authorization — legal instrument + data categories bound in HMAC", color: "text-violet-400" },
              { gp: "GP-#328", pcm: "PCM-CCXV",  abbr: "CLI",  name: "Cross-site Lineage Imprint",      role: "Authorization-anchored lineage — source hash → transit witnesses → delivery confirmation", color: "text-cyan-400" },
              { gp: "GP-#329", pcm: "PCM-CCXVI", abbr: "CSNR", name: "Cross-Spine Normalization Receipt", role: "Mutual spine commitment — each site attests to the other's state; auditable without trust", color: "text-primary" },
            ].map(({ gp, pcm, abbr, name, role, color }) => (
              <div key={gp} className="flex items-start gap-4 px-4 py-3 rounded-lg border border-border bg-muted/5">
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${color}`} />
                <div>
                  <p className={`text-[13px] font-mono font-bold ${color}`}>
                    {abbr} <span className="text-muted-foreground/40 font-normal">{gp} · {pcm}</span> — {name}
                  </p>
                  <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{role}</p>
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
              <p className="text-sm font-bold">Distributed Trust Chain — Complete Package</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              WPR + DRAR + CLI + CSNR form a complete chain-of-custody architecture for
              cross-domain data sharing — from Zero Trust session establishment through
              inaugural authorization, end-to-end lineage, and mutual spine attestation.
              Available for DoD, SOCOM, CISA-regulated agencies, and prime contractors under NDA.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=CSNR%20GP-329%20Distributed%20Trust%20Chain%20Inquiry&body=Requesting%20briefing%20on%20the%20Distributed%20Trust%20Chain%20package%20(WPR%2FDRAR%2FCLI%2FCSNR)."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#329 (CSNR) is a patent application of Guardian Posse, LLC filed under 35 U.S.C. §111
          and §119(e). Distributed Trust Chain family: WPR (GP-#324), DRAR (GP-#327), CLI (GP-#328),
          CSNR (GP-#329). Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>

      </div>
    </div>
  );
}
