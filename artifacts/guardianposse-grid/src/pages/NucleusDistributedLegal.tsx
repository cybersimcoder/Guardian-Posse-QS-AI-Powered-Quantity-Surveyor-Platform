/**
 * /nucleus-distributed-legal
 * FAM-DL — Distributed Legal AI Receipt Architecture
 * GP-#528–#531 · PCM-CCCCXV–CCCCXVIII
 *
 * Extends the Legal AI Governance Receipt (LAGR, GP-#316) into horizontally-
 * scaled, federated, and edge-deployed environments. Any layer — cloud,
 * on-prem, edge, hybrid — participates in the legal attestation chain without
 * a central trust anchor.
 */
import { useState } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PATENT_528, PATENT_529, PATENT_530, PATENT_531 } from "@/lib/patent";
import {
  Network, GitBranch, Layers, Vote,
  ChevronDown, ChevronUp, ArrowRight, ExternalLink,
  AlertTriangle, CheckCircle2, Shield,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;

// ─── Stage badge helper ───────────────────────────────────────────────────────
function StageBadge({ stage }: { stage: string }) {
  const cls =
    stage === "submitted" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" :
    stage === "pending"   ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/30" :
    stage === "granted"   ? "bg-violet-500/20 text-violet-300 border-violet-500/30" :
                            "bg-muted/40 text-foreground/70 border-border";
  return (
    <span className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded border tracking-wider uppercase ${cls}`}>
      {stage === "preparing" ? "PREPARING" : stage.toUpperCase()}
    </span>
  );
}

// ─── Why distributed legal? ──────────────────────────────────────────────────
const SCALE_PROBLEMS = [
  {
    title: "The single-node ceiling",
    body: "LAGR (GP-#316) governs one inference run on one model. A law firm running 500 parallel matters across 12 regional inference nodes has no mechanism to aggregate those receipts into a single provable chain head — or to detect when one node's authorized scope diverges from the rest.",
    flag: "SINGLE_NODE_OVERFLOW",
  },
  {
    title: "Jurisdiction fan-out",
    body: "Cross-border M&A, international arbitration, and multi-state class actions require nodes in different legal frameworks to agree on which framework governs before analysis proceeds. Without a consensus receipt, any attorney can later claim a different jurisdiction applied.",
    flag: "JURISDICTION_CONFLICT",
  },
  {
    title: "Edge legal deployments",
    body: "Courtroom terminals, field legal-aid devices, and bandwidth-constrained rural offices cannot carry a full LAGR. A compact receipt format that proves chain continuity without full content is a real deployment requirement, not a theoretical edge case.",
    flag: "EDGE_GAP",
  },
  {
    title: "Federation topology drift",
    body: "Nodes joining and leaving a legal AI federation are silent in the current chain. A node that processes 200 matters and then drops out leaves a gap in the chain that cannot be explained to a regulator without a membership receipt.",
    flag: "TOPOLOGY_DRIFT",
  },
];

// ─── Inventions ───────────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    id: "DLRR-CR",
    gp: "GP-#528",
    pcm: "PCM-CCCCXV",
    name: "Distributed Legal Receipt Router",
    shortDesc: "Routes legal queries across federated nodes, binding the full routing path — hop by hop — into a single tamper-evident root.",
    icon: Network,
    accent: "cyan" as const,
    patent: PATENT_528,
    claims: [
      "DLRR.1 — Node-path binding: each hop's LAGR head + jurisdiction scope hash bound in sequence",
      "DLRR.2 — Jurisdiction gap detection: any hop missing an authorized jurisdiction generates SCOPE_GAP",
      "DLRR.3 — Router-root HMAC chain: all hops aggregate to a single root receipt provable at audit",
      "DLRR.4 — Split-authority routing: queries spanning jurisdictions route to a quorum of authorized nodes; minority dissents on record",
    ],
    standards: ["EU AI Act Art. 28b", "NIST AI RMF GOVERN 1.7", "ABA Model Rule 5.1"],
    problem: "A legal query routed through 5 regional inference nodes today produces 5 separate receipts with no proven binding between them. An adversary can claim a different routing path — or that a specific node was not involved — without triggering any chain alarm.",
    solution: "DLRR-CR seals the routing path: node identity, jurisdiction scope certificate, LAGR chain head, and timestamp at each hop form a sequential HMAC chain. The router receipt root is the single artifact a regulator sees — everything else is provable from it.",
  },
  {
    id: "FLAC-CR",
    gp: "GP-#529",
    pcm: "PCM-CCCCXVI",
    name: "Federated Legal Attestation Chain",
    shortDesc: "Horizontally scales legal attestation across independent inference shards via Merkle aggregation — no coordinator sees the inference content.",
    icon: GitBranch,
    accent: "violet" as const,
    patent: PATENT_529,
    claims: [
      "FLAC.1 — Shard-root Merkle aggregation: partial LAGRs → federation root without content disclosure",
      "FLAC.2 — Membership receipt: node join/leave → chain event with authorized scope delta",
      "FLAC.3 — Cross-shard consistency: conflicting jurisdiction claims across shards → FLAC_CONFLICT flag",
      "FLAC.4 — LONG-CR archival path: annual federation sovereignty declaration",
    ],
    standards: ["EU AI Act Art. 9(4)", "NIST AI RMF MAP 5.1", "ISO 42001 §8.4"],
    problem: "A large legal AI platform cannot expose raw inference content to a central aggregator — client privilege prohibits it. But without aggregation, there is no federated chain head, and no way to prove the platform's governance posture across all shards at audit time.",
    solution: "FLAC-CR uses Merkle aggregation: each shard commits only its LAGR root (not content) to the federation tree. The federation root is provable without the aggregator ever seeing inference content. Privilege is maintained; chain continuity is guaranteed.",
  },
  {
    id: "ELR-CR",
    gp: "GP-#530",
    pcm: "PCM-CCCCXVII",
    name: "Edge Legal Receipt",
    shortDesc: "≤512-byte compact receipt for edge-deployed legal AI — courtroom terminals, field devices, offline environments — with full chain continuity on sync.",
    icon: Layers,
    accent: "amber" as const,
    patent: PATENT_530,
    claims: [
      "ELR.1 — Compact receipt: chain-head + scope fingerprint ≤512B, sufficient for continuity proof",
      "ELR.2 — Offline continuity: ELR chain valid without cloud connectivity for a configurable epoch window",
      "ELR.3 — Sync reconciliation: on reconnect, ELR receipts merge into full LAGR without gap",
      "ELR.4 — Edge tamper evidence: ELR HMAC detects edge-side manipulation before sync",
    ],
    standards: ["EU AI Act Art. 14", "NIST AI RMF MEASURE 2.9", "ABA Rule 1.1"],
    problem: "A courtroom legal-aid terminal has 2G connectivity and 64MB of storage. A full LAGR is 8–40KB per run. After 500 matters the device is full. But disconnecting from the chain to save space means the attorney cannot prove governance continuity for any of those 500 matters.",
    solution: "ELR-CR commits only a 512-byte fingerprint per run at the edge — chain-head hash, jurisdiction scope token, and HMAC. The full LAGR is reconstructed from the cloud aggregator on sync. The fingerprint alone is sufficient to prove the run was part of the chain.",
  },
  {
    id: "MJCA-CR",
    gp: "GP-#531",
    pcm: "PCM-CCCCXVIII",
    name: "Multi-Jurisdiction Consensus Attestation",
    shortDesc: "Byzantine fault-tolerant legal reasoning consensus across nodes operating under different legal frameworks — with dissent on record.",
    icon: Vote,
    accent: "rose" as const,
    patent: PATENT_531,
    claims: [
      "MJCA.1 — Jurisdiction quorum: authorized nodes per jurisdiction must agree before analysis proceeds",
      "MJCA.2 — Dissent record: minority jurisdictions' objections bound in receipt, not discarded",
      "MJCA.3 — Byzantine fault tolerance: chain valid with up to f < n/3 malicious nodes per shard",
      "MJCA.4 — Deadlock receipt: irresolvable conflict → MJCA_DEADLOCK, attorney override required and on record",
    ],
    standards: ["EU AI Act Art. 9", "Hague HCCH AI guidance", "ABA Model Rule 8.5"],
    problem: "A cross-border M&A matter spans Delaware corporate law, EU GDPR, and UK FCA regulation. Three nodes produce three analyses — all correct within their jurisdiction but incompatible on the governing framework question. No receipt records which framework was ultimately applied, or that there was a conflict at all.",
    solution: "MJCA-CR requires a quorum of nodes in each relevant jurisdiction to agree on the governing framework before analysis proceeds. The consensus receipt records the outcome — which framework governs, which nodes agreed, which dissented, and the dissent basis. A MJCA_DEADLOCK is also on record; a human attorney resolves it, and the resolution is bound into the chain.",
  },
];

// ─── Architecture layers ──────────────────────────────────────────────────────
const LAYERS = [
  { label: "Cloud / HPC Cluster",    desc: "FLAC-CR federation aggregator + DLRR-CR routing root", color: "border-cyan-500/40 bg-cyan-500/5 text-cyan-400" },
  { label: "On-Premises / Regional", desc: "DLRR-CR node hops + LAGR per shard", color: "border-violet-500/40 bg-violet-500/5 text-violet-400" },
  { label: "Edge / Field",           desc: "ELR-CR compact receipt — offline-capable, syncs on reconnect", color: "border-amber-500/40 bg-amber-500/5 text-amber-400" },
  { label: "Multi-Jurisdiction",     desc: "MJCA-CR consensus receipt — any layer, any topology", color: "border-rose-500/40 bg-rose-500/5 text-rose-400" },
];

// ─── Component ───────────────────────────────────────────────────────────────
export default function NucleusDistributedLegal() {
  const [openProblem, setOpenProblem] = useState<number | null>(null);
  const [modalInv, setModalInv] = useState<typeof INVENTIONS[0] | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div className="relative z-10 border-b border-border bg-card/60 px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-lg">
              <Network className="w-7 h-7 text-cyan-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 tracking-widest">FAM-DL</span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/80 tracking-wider border border-border">GP-#528–#531 · PCM-CCCCXV–CCCCXVIII</span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/60 tracking-wider border border-border">GUARDIAN POSSE IP</span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">Distributed Legal AI Receipt Architecture</h1>
              <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
                Four inventions that extend Legal AI Governance (LAGR, GP-#316) into
                horizontally-scaled, federated, and edge-deployed environments.
                Any layer — cloud, on-prem, edge, hybrid — participates in the legal
                attestation chain <em>without a central trust anchor</em>.
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-4">
                <a href={`${BASE}legal-ai-governance`} className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors">
                  <ExternalLink className="w-3 h-3" /> LAGR Foundation (GP-#316)
                </a>
                <a href={`${BASE}nucleus-llm-governance`} className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
                  <ExternalLink className="w-3 h-3" /> LLM Governance Chain
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-10 pb-24 space-y-12">

        {/* ── Why distributed? ─────────────────────────────────────────────── */}
        <ScrollReveal>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            The Scale Gap
          </div>
          <h2 className="text-2xl font-bold mb-2">LAGR governs one run. Enterprise governs millions.</h2>
          <p className="text-muted-foreground max-w-3xl mb-6 leading-relaxed">
            The Legal AI Governance Receipt (GP-#316) is an invention about a single
            inference event on a single model. It does not address what happens when
            that model runs across 50 regional nodes, when nodes fail, when jurisdictions
            conflict, or when a courtroom terminal goes offline mid-hearing. FAM-DL
            closes the gap at scale.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SCALE_PROBLEMS.map((p, i) => (
              <button
                key={i}
                onClick={() => setOpenProblem(openProblem === i ? null : i)}
                className="text-left border border-border/60 rounded-lg p-4 hover:border-rose-500/30 hover:bg-rose-500/5 transition-all group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 tracking-widest mb-2 inline-block">
                      {p.flag}
                    </span>
                    <div className="text-sm font-semibold text-foreground">{p.title}</div>
                  </div>
                  {openProblem === i
                    ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                    : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5 group-hover:text-rose-400 transition-colors" />}
                </div>
                {openProblem === i && (
                  <p className="mt-3 text-xs text-muted-foreground leading-relaxed border-t border-border/40 pt-3">
                    {p.body}
                  </p>
                )}
              </button>
            ))}
          </div>
        </ScrollReveal>

        {/* ── Architecture layers ───────────────────────────────────────────── */}
        <ScrollReveal delay={60}>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
            Any-Layer Architecture
          </div>
          <h2 className="text-2xl font-bold mb-6">One chain, every deployment model</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {LAYERS.map((l) => (
              <div key={l.label} className={`border rounded-lg p-4 ${l.color}`}>
                <div className="text-xs font-bold mb-1">{l.label}</div>
                <div className="text-[13px] text-muted-foreground leading-snug">{l.desc}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground max-w-3xl leading-relaxed">
            FAM-DL inventions are composable. A single deployment may use all four:
            DLRR-CR routes queries across regions, FLAC-CR aggregates shard receipts into
            a federation root, ELR-CR handles edge nodes that go offline, and MJCA-CR
            resolves jurisdiction conflicts at any layer.
          </p>
        </ScrollReveal>

        {/* ── Four inventions ───────────────────────────────────────────────── */}
        <ScrollReveal delay={80}>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
            Four Novel Inventions
          </div>
          <h2 className="text-2xl font-bold mb-6">FAM-DL Patent Portfolio</h2>
        </ScrollReveal>

        <div className="space-y-4">
          {INVENTIONS.map((inv, idx) => {
            const Icon = inv.icon;
            const accentColors: Record<string, string> = {
              cyan:   "border-cyan-500/40 hover:border-cyan-500/60 bg-cyan-500/5 text-cyan-400",
              violet: "border-violet-500/40 hover:border-violet-500/60 bg-violet-500/5 text-violet-400",
              amber:  "border-amber-500/40 hover:border-amber-500/60 bg-amber-500/5 text-amber-400",
              rose:   "border-rose-500/40 hover:border-rose-500/60 bg-rose-500/5 text-rose-400",
            };
            const ac = accentColors[inv.accent];
            return (
              <ScrollReveal key={inv.id} delay={idx * 80} from="up">
                <button
                  onClick={() => setModalInv(inv)}
                  className={`w-full text-left border rounded-xl p-5 transition-all cursor-pointer group ${ac}`}
                >
                  <div className="flex items-start gap-4">
                    <div className={`p-2 rounded-lg border ${ac} shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[13px] font-mono font-bold tracking-wider text-foreground/70">{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp} · {inv.pcm}</span>
                        <StageBadge stage={inv.patent.stage} />
                      </div>
                      <h3 className="text-base font-bold text-foreground mb-1">{inv.name}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">{inv.shortDesc}</p>
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {inv.standards.map((s) => (
                          <span key={s} className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>
                </button>
              </ScrollReveal>
            );
          })}
        </div>

        {/* ── Regulatory mapping ─────────────────────────────────────────────── */}
        <ScrollReveal delay={100}>
          <div className="border border-border/50 rounded-xl p-6 bg-card/30">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-cyan-400" />
              <h3 className="text-base font-bold">Regulatory Alignment</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-muted-foreground">
              <div>
                <div className="font-semibold text-foreground mb-1">EU AI Act</div>
                <ul className="space-y-1">
                  <li>Art. 9(4) — Risk management across system lifecycle</li>
                  <li>Art. 14 — Human oversight at every node</li>
                  <li>Art. 28b — Obligations for deployers in federated settings</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-foreground mb-1">ABA Model Rules</div>
                <ul className="space-y-1">
                  <li>Rule 1.1 — Competence: edge receipt proves it</li>
                  <li>Rule 5.1/5.3 — Supervisory authority across nodes</li>
                  <li>Rule 8.5 — Multi-jurisdiction choice of law</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-foreground mb-1">NIST AI RMF</div>
                <ul className="space-y-1">
                  <li>GOVERN 1.7 — Organizational risk across deployments</li>
                  <li>MAP 5.1 — System-level documentation at scale</li>
                  <li>MEASURE 2.9 — Edge and distributed monitoring</li>
                </ul>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* ── IP Notice ──────────────────────────────────────────────────────── */}
        <ScrollReveal delay={120}>
          <div className="border border-border/40 rounded-lg p-4 bg-muted/10 text-[13px] text-muted-foreground leading-relaxed">
            <span className="font-bold text-foreground">Guardian Posse IP Notice.</span>{" "}
            FAM-DL inventions GP-#528–#531 are original works of Guardian Posse and are in
            preparation for patent filing. All claims, receipt formats, and architectural
            compositions described herein are proprietary. References to third-party standards
            (EU AI Act, ABA Model Rules, NIST AI RMF) are for scope description only.
          </div>
        </ScrollReveal>
      </div>

      {/* ── Invention detail modal ────────────────────────────────────────────── */}
      {modalInv && (
        <LandingModal
          open
          onClose={() => setModalInv(null)}
          title={modalInv.name}
          badge={`${modalInv.id} · ${modalInv.gp} · ${modalInv.pcm}`}
          accent={modalInv.accent}
        >
          <div className="space-y-5">
            <div>
              <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-rose-400 mb-1">The Problem</div>
              <p className="text-sm text-muted-foreground leading-relaxed">{modalInv.problem}</p>
            </div>
            <div>
              <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-cyan-400 mb-1">The Invention</div>
              <p className="text-sm text-muted-foreground leading-relaxed">{modalInv.solution}</p>
            </div>
            <div>
              <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">Patent Claims</div>
              <ul className="space-y-2">
                {modalInv.claims.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">Standards Referenced</div>
              <div className="flex flex-wrap gap-2">
                {modalInv.standards.map((s) => (
                  <span key={s} className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground/60 pt-2 border-t border-border/30">
              <AlertTriangle className="w-3 h-3" />
              Guardian Posse IP — preparing for filing. All claims proprietary.
            </div>
          </div>
        </LandingModal>
      )}
    </div>
  );
}
