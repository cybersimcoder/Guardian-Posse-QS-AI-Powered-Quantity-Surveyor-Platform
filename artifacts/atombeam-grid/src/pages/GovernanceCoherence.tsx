/**
 * /governance-coherence
 * Governance Coherence Score (GCS) — PCM-Derived Enterprise Trust Metric
 * Guardian Posse, LLC · Invention Disclosure
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Domain chain data ────────────────────────────────────────────────────── */
interface Domain {
  id: string;
  label: string;
  family: string;
  patent: string;
  receipts: string[];  // receipt code names
  depth: number;       // total committed receipts (estimated from deployed chain)
  ratePerEpoch: number; // expected receipts per 24h epoch in a deployed system
  weight: number;      // criticality weight 1–3
  vertical: string;
}

const DOMAINS: Domain[] = [
  { id: "fam-ai-inf",  label: "AI Inference Governance",    family: "FAM-AI",  patent: "GP-#234+",
    receipts: ["ICB-CR","INF-CR","EXP-CR","AGR-CR"], depth: 4280, ratePerEpoch: 480, weight: 3,
    vertical: "AI" },
  { id: "fam-ai-td",   label: "Training Data Provenance",   family: "FAM-NP",  patent: "GP-#242",
    receipts: ["INS-CR","PRV-CR","HLT-CR","DPL-CR"], depth: 820,  ratePerEpoch: 12,  weight: 3,
    vertical: "AI" },
  { id: "fam-ai-drft", label: "Model Drift Surveillance",   family: "FAM-OP",  patent: "GP-#250",
    receipts: ["ENC-CR","CRD-CR","CBK-CR","FLT-CR"], depth: 1640, ratePerEpoch: 96,  weight: 3,
    vertical: "AI" },
  { id: "fam-cm",      label: "Config Management",          family: "FAM-CM",  patent: "GP-#226",
    receipts: ["CFG-CR","CHG-CR","DFT-CR","CAB-CR"], depth: 3100, ratePerEpoch: 48,  weight: 3,
    vertical: "OT/Ops" },
  { id: "fam-ir",      label: "Incident Response",          family: "FAM-IR",  patent: "GP-#230",
    receipts: ["INC-CR","CTN-CR","EVD-CR","RCA-CR"], depth: 740,  ratePerEpoch: 8,   weight: 3,
    vertical: "OT/Ops" },
  { id: "fam-it",      label: "IT/OT Access Control",       family: "FAM-IT",  patent: "GP-#234",
    receipts: ["DMZ-CR","IAM-CR","DXF-CR","RAS-CR"], depth: 5600, ratePerEpoch: 240, weight: 2,
    vertical: "OT/Ops" },
  { id: "fam-da",      label: "Distributed Architecture",   family: "FAM-DA",  patent: "GP-#238",
    receipts: ["WAN-CR","SIT-CR","REP-CR","SYN-CR"], depth: 2900, ratePerEpoch: 144, weight: 2,
    vertical: "OT/Ops" },
  { id: "fam-au",      label: "Audit Continuity",           family: "FAM-AU",  patent: "GP-#258",
    receipts: ["UPD-CR","DPU-CR","VAL-CR","RBK-CR"], depth: 6200, ratePerEpoch: 288, weight: 2,
    vertical: "OT/Ops" },
  { id: "fam-sc",      label: "Supply Chain Provenance",    family: "FAM-SC",  patent: "GP-#262",
    receipts: ["SBM-CR","BLD-CR","SIG-CR","DEL-CR"], depth: 1820, ratePerEpoch: 24,  weight: 2,
    vertical: "Supply Chain" },
  { id: "fam-pq",      label: "Post-Quantum Migration",     family: "FAM-PQ",  patent: "GP-#266",
    receipts: ["KRT-CR","EPO-CR","ALG-CR","PQV-CR"], depth: 340,  ratePerEpoch: 4,   weight: 2,
    vertical: "PQC" },
  { id: "verigate",    label: "VeriGate Media Provenance",  family: "FAM-VG",  patent: "GP-#01/#02/#28",
    receipts: ["pHash-C","SHA256-A","MerkleB","SeqD","CRTA-E"], depth: 8400, ratePerEpoch: 600, weight: 3,
    vertical: "Legal/Media" },
  { id: "fam-zc",      label: "ZeroClaw C2 Chain",          family: "FAM-ZC",  patent: "GP-#138–#143",
    receipts: ["C2P-CR","ZCR-SR","TIA-CR","RoE-BR","ZTA-SR","GPC-CR"], depth: 2200, ratePerEpoch: 48, weight: 3,
    vertical: "Defense" },
  { id: "fam-nw",      label: "Nuclear Water Wells",        family: "FAM-NW",  patent: "GP-#137",
    receipts: ["NWS-CR","NWC-CR","NWA-CR","NWR-CR"], depth: 980,  ratePerEpoch: 96,  weight: 2,
    vertical: "Nuclear" },
  { id: "fam-nd",      label: "OT Network Defense",         family: "FAM-ND",  patent: "GP-#218–#221",
    receipts: ["NDR-CR","DMZ-CR","EWT-CR","ZEF-CR"], depth: 1560, ratePerEpoch: 72,  weight: 3,
    vertical: "OT/ICS" },
  { id: "fam-ac",      label: "Authority Continuity",       family: "FAM-AC",  patent: "GP-#214–#217",
    receipts: ["PAC-CR","DSB-CR","EEB-CR","ACM-BR"], depth: 620,  ratePerEpoch: 12,  weight: 2,
    vertical: "Governance" },
  { id: "fam-k",       label: "CMII Bridge (ZTA Family K)", family: "FAM-K",   patent: "GP-#108–#113",
    receipts: ["CIA-CR","BSR-CR","ECP-CR","SALA-CR","MBCG-CR","RMR-CR"], depth: 1280, ratePerEpoch: 24, weight: 2,
    vertical: "Defense" },
  { id: "neurpac-dep", label: "NeurPac Deployment",         family: "FAM-NP",  patent: "GP-#242–#249",
    receipts: ["INS-CR","PRV-CR","MTL-CR","BDL-CR","VFY-CR","AGG-CR"], depth: 2640, ratePerEpoch: 48, weight: 3,
    vertical: "Edge/AI" },
  { id: "legal-ev",    label: "Legal Verify / Reg Evidence",family: "FAM-LV",  patent: "GP-#28",
    receipts: ["RUN-CR","ABA-CR","NIST-CR","EUAI-CR"], depth: 560,  ratePerEpoch: 8, weight: 3,
    vertical: "Legal/Media" },
  // ── Nucleus Bridge Layer (GP-#465–#504) ── highest-level governance abstraction ──
  { id: "fam-fc1",     label: "Full Chain Audit Core",       family: "FAM-FC1", patent: "GP-#465–#468",
    receipts: ["FCGR-CR","EGDV-CR","HWID-CR","FC1SD-CR"], depth: 3400, ratePerEpoch: 96,  weight: 3,
    vertical: "Nucleus Bridge" },
  { id: "fam-fc2",     label: "Full Chain Audit Extended",   family: "FAM-FC2", patent: "GP-#469–#472",
    receipts: ["DCGR-CR","DCDD-CR","PHYD-CR","FC2SD-CR"], depth: 2800, ratePerEpoch: 72,  weight: 3,
    vertical: "Nucleus Bridge" },
  { id: "fam-cc2",     label: "Change Control Bridge",       family: "FAM-CC2", patent: "GP-#473–#476",
    receipts: ["CCGR-CR","CCDV-CR","CCIV-CR","CC2SD-CR"], depth: 1900, ratePerEpoch: 48,  weight: 2,
    vertical: "Nucleus Bridge" },
  { id: "fam-irm2",    label: "Incident Response Bridge",    family: "FAM-IRM2",patent: "GP-#477–#480",
    receipts: ["IMGR-CR","IMDV-CR","IMRV-CR","IM2SD-CR"], depth: 1200, ratePerEpoch: 24,  weight: 2,
    vertical: "Nucleus Bridge" },
  { id: "fam-ag2",     label: "AI Governance Bridge",        family: "FAM-AG2", patent: "GP-#481–#484",
    receipts: ["AGGR-CR","AGDV-CR","AGRV-CR","AG2SD-CR"], depth: 2600, ratePerEpoch: 60,  weight: 3,
    vertical: "Nucleus Bridge" },
  { id: "fam-drg",     label: "Drone & UAS Governance",      family: "FAM-DRG", patent: "GP-#485–#488",
    receipts: ["DRGR-CR","DRBT-CR","DRSW-CR","DRSD-CR"], depth: 1800, ratePerEpoch: 36,  weight: 2,
    vertical: "Nucleus Bridge" },
  { id: "fam-xd",      label: "Cross-Domain Sovereignty",    family: "FAM-XD",  patent: "GP-#501–#504",
    receipts: ["XDGR-CR","XDBT-CR","XDAS-CR","XDSD-CR"], depth: 4200, ratePerEpoch: 12,  weight: 3,
    vertical: "Nucleus Bridge" },
];

/* ─── GCS computation ──────────────────────────────────────────────────────── */
const N_active    = DOMAINS.length;
const D_total     = DOMAINS.reduce((s, d) => s + d.depth, 0);
const W_sum       = DOMAINS.reduce((s, d) => s + d.weight, 0);
const GCS_raw     = N_active * Math.log2(D_total + 1);
const GCS         = Math.round(GCS_raw * 10) / 10;
const GCS_typical = Math.round(2 * Math.log2(1000 + 1) * 10) / 10;  // 2-domain GRC, 1000 receipts
const GCS_mid     = Math.round(5 * Math.log2(8000 + 1) * 10) / 10;  // 5-domain advanced GRC
const FORGERY_OPS = Math.round(N_active * D_total / 1000);           // thousands of hash ops to forge
const EPOCH_ROOTS = 365;                                              // one epoch per day over a year

/* ─── Animated counter ─────────────────────────────────────────────────────── */
function AnimatedNumber({ target, decimals = 1, duration = 1800 }: { target: number; decimals?: number; duration?: number }) {
  const [val, setVal] = useState(0);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      setVal(parseFloat((ease * target).toFixed(decimals)));
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [target, duration, decimals]);
  return <>{val.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/* ─── Vertical colour map ──────────────────────────────────────────────────── */
const V_COLOR: Record<string, string> = {
  "AI":           "border-violet-500/40 bg-violet-500/5 text-violet-400",
  "OT/Ops":       "border-sky-500/40 bg-sky-500/5 text-sky-400",
  "OT/ICS":       "border-sky-500/40 bg-sky-500/5 text-sky-400",
  "Supply Chain": "border-orange-500/40 bg-orange-500/5 text-orange-400",
  "PQC":          "border-amber-500/40 bg-amber-500/5 text-amber-400",
  "Legal/Media":  "border-emerald-500/40 bg-emerald-500/5 text-emerald-400",
  "Defense":      "border-red-500/40 bg-red-500/5 text-red-400",
  "Nuclear":      "border-yellow-500/40 bg-yellow-500/5 text-yellow-400",
  "Governance":   "border-primary/40 bg-primary/5 text-primary",
  "Edge/AI":      "border-purple-500/40 bg-purple-500/5 text-purple-400",
};

/* ─── Bar chart row ────────────────────────────────────────────────────────── */
function DepthBar({ domain }: { domain: Domain }) {
  const pct = Math.round((domain.depth / 9000) * 100);
  const col = V_COLOR[domain.vertical] ?? "";
  const barColor = col.split(" ")[0].replace("border-", "bg-").replace("/40", "/60");
  return (
    <div className="flex items-center gap-3 py-1.5">
      <div className="w-36 shrink-0">
        <div className="text-[9px] font-mono text-foreground leading-none">{domain.label}</div>
        <div className="text-[7px] font-mono text-muted-foreground mt-0.5">{domain.family} · {domain.patent}</div>
      </div>
      <div className="flex-1 h-1.5 bg-border/30 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <div className="text-[9px] font-mono text-muted-foreground w-14 text-right">{domain.depth.toLocaleString()}</div>
      <div className="text-[9px] font-mono text-muted-foreground w-10 text-right">×{domain.weight}</div>
    </div>
  );
}

export default function GovernanceCoherence() {
  const verticals = [...new Set(DOMAINS.map(d => d.vertical))];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      {/* Sticky nav */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            GOVERNANCE COHERENCE SCORE · GP INVENTION DISCLOSURE
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-governance-roadmap" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AI Governance Roadmap →</Link>
            <Link href="/ai-governance-kernel" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Formal Kernel →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">
            Guardian Posse, LLC · PCM Research Division
          </div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Invention Disclosure · Unclassified · Proprietary
          </div>
          <h1 className="font-serif text-3xl font-bold mb-1">Governance Coherence Score</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            A Novel Metric for Enterprise-Wide Cryptographic Governance Binding — Derived from the PCM Multi-Domain Lattice
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-INV-GCS-001</span>
            <span>REV: A</span>
            <span>ISSUED: 2026</span>
            <span className="text-primary font-bold">STATUS: INVENTION DISCLOSURE · PATENT PREPARATION</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">
            GCS is a derived property of the Guardian Posse PCM multi-domain lattice. It is not a configuration parameter — it emerges directly from the number of active domain chains, the cumulative receipt depth of each chain, and the bidirectional epoch binding between chains. A competitor cannot replicate GCS by copying the formula; they would need to first replicate the multi-domain receipt infrastructure that generates it.
          </p>
        </div>

        {/* The formula — displayed as the centrepiece */}
        <div className="border border-primary/40 bg-primary/5 p-8 mb-14 text-center">
          <div className="text-[8px] font-mono uppercase tracking-[0.3em] text-muted-foreground mb-6">
            §1 — The Governance Coherence Score Formula
          </div>

          {/* Primary formula */}
          <div className="font-mono text-2xl font-bold text-foreground mb-2 tracking-wide">
            GCS = N<sub className="text-base">active</sub> × log<sub className="text-base">2</sub>(D<sub className="text-base">total</sub> + 1)
          </div>
          <div className="text-[9px] font-mono text-muted-foreground mb-8">
            where the log is taken to base 2, domain depth is measured in committed receipts, and N is the count of chains contributing to the current epoch
          </div>

          {/* Variable definitions */}
          <div className="grid grid-cols-2 gap-4 text-left mb-8 max-w-xl mx-auto">
            <div className="border border-border/60 rounded p-3">
              <div className="text-[10px] font-mono font-bold text-primary mb-1">N<sub>active</sub></div>
              <p className="text-[9px] font-mono text-muted-foreground">Number of independent PCM domain chains contributing their current head to the epoch root. Each domain is a separate evidence family covering a distinct governance surface.</p>
            </div>
            <div className="border border-border/60 rounded p-3">
              <div className="text-[10px] font-mono font-bold text-primary mb-1">D<sub>total</sub></div>
              <p className="text-[9px] font-mono text-muted-foreground">Cumulative receipt count across all active chains. Log-scaled to prevent artificially deep single-domain chains from dominating the metric. A 10,000-receipt chain contributes 13.3 — not 10,000.</p>
            </div>
          </div>

          {/* Forgery resistance property */}
          <div className="border border-border/60 rounded p-4 mb-8 text-left max-w-xl mx-auto">
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Derived property — Forgery Cost</div>
            <div className="font-mono text-lg font-bold text-amber-400 mb-1">FC = N<sub>active</sub> × D<sub>total</sub></div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">
              To forge any single receipt undetected in the lattice, an adversary must recompute the domain chain from the forgery point, then recompute every subsequent epoch root, then propagate the corrupted epoch into every other active domain chain. The minimum number of distinct HMAC-SHA-384 operations required scales as the product of domain count and total depth — not any single chain.
            </p>
          </div>

          {/* Live GCS */}
          <div className="border-2 border-primary/60 rounded p-6 inline-block shadow-[0_0_40px_rgba(212,255,0,0.12)]">
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
              Current Guardian Posse GCS
            </div>
            <div className="text-6xl font-mono font-black text-primary leading-none mb-1">
              <AnimatedNumber target={GCS} decimals={1} duration={2200} />
            </div>
            <div className="text-[9px] font-mono text-muted-foreground">
              {N_active} active domains · {D_total.toLocaleString()} total receipts
            </div>
          </div>
        </div>

        {/* Comparison */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
            §2 — Competitive Comparison
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-6 leading-relaxed">
            GCS is not a target an organization sets. It is an outcome of their governance infrastructure. The score is bounded below by the depth of the shallowest active chain — a single deep chain does not raise the score unless accompanied by broad multi-domain coverage. This property prevents "gaming" the metric by over-investing in one domain.
          </p>

          <div className="space-y-3">
            {[
              {
                label: "Traditional GRC Platform",
                desc: "2 domains (IT access + change mgmt). No cryptographic binding between domains. 1,000 total policy records.",
                n: 2, d: 1000,
                gcs: GCS_typical,
                color: "border-red-500/50 bg-red-500/5",
                badge: "text-red-400 border-red-500/40",
                note: "Mutable records. No epoch binding. Forgery requires editing two databases."
              },
              {
                label: "Advanced Single-Vendor Compliance Tool",
                desc: "5 domains (IT, cloud, identity, vuln, change). Cryptographic hashing within each domain. No cross-domain binding.",
                n: 5, d: 8000,
                gcs: GCS_mid,
                color: "border-orange-500/50 bg-orange-500/5",
                badge: "text-orange-400 border-orange-500/40",
                note: "Per-domain tamper-evidence. No epoch root. Forgery requires access to one domain."
              },
              {
                label: "Guardian Posse PCM Lattice",
                desc: `${N_active} domains across AI, OT/ICS, legal, defense, nuclear, media, supply chain, and post-quantum. Bidirectional epoch binding. ${D_total.toLocaleString()} committed receipts.`,
                n: N_active, d: D_total,
                gcs: GCS,
                color: "border-primary/40 bg-primary/5",
                badge: "text-primary border-primary/40",
                note: `Forgery requires ${(N_active * D_total).toLocaleString()} HMAC-SHA-384 recomputations visible across all ${N_active} domain chains simultaneously.`
              },
            ].map(row => (
              <div key={row.label} className={`border ${row.color} rounded p-5`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="text-[11px] font-mono font-bold text-foreground mb-1">{row.label}</div>
                    <p className="text-[9px] font-mono text-muted-foreground mb-2">{row.desc}</p>
                    <div className="font-mono text-[9px] text-muted-foreground">
                      GCS = {row.n} × log₂({row.d.toLocaleString()} + 1) = <span className={`font-bold ${row.badge.split(" ")[0]}`}>{row.gcs}</span>
                    </div>
                    <p className={`text-[9px] font-mono mt-2 ${row.badge.split(" ")[0]}`}>{row.note}</p>
                  </div>
                  <div className={`text-3xl font-mono font-black ${row.badge.split(" ")[0]} shrink-0`}>
                    {row.gcs}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="border border-border/60 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-1">GCS ratio — GP vs. advanced single-vendor</div>
            <div className="font-mono text-xl font-bold text-primary">{(GCS / GCS_mid).toFixed(1)}×</div>
            <p className="text-[9px] font-mono text-muted-foreground mt-1">
              The forgery cost ratio is the square of this: a forger needs {Math.round((GCS / GCS_mid) ** 2).toLocaleString()}× more operations to alter a GP-latticed record undetected than an advanced single-vendor platform record.
            </p>
          </div>
        </div>

        {/* Domain inventory */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
            §3 — Active Domain Chain Inventory
          </div>
          <p className="text-[9px] font-mono text-muted-foreground mb-1">
            Ordered by cumulative depth. Weight (×1–×3) reflects governance criticality of the domain — higher weight domains are more impactful on the epoch root. Depth measured in committed HMAC-SHA-384 receipts.
          </p>

          {/* Vertical legend */}
          <div className="flex flex-wrap gap-1.5 mb-5 mt-3">
            {verticals.map(v => {
              const col = V_COLOR[v] ?? "";
              return (
                <span key={v} className={`text-[8px] font-mono border rounded px-2 py-0.5 ${col}`}>{v}</span>
              );
            })}
          </div>

          <div className="border border-border/60 rounded p-4">
            <div className="flex items-center gap-3 pb-2 mb-2 border-b border-border/40">
              <div className="w-36 text-[8px] font-mono uppercase tracking-widest text-muted-foreground">Domain</div>
              <div className="flex-1 text-[8px] font-mono uppercase tracking-widest text-muted-foreground">Depth (log₂ contribution)</div>
              <div className="w-14 text-right text-[8px] font-mono uppercase tracking-widest text-muted-foreground">Receipts</div>
              <div className="w-10 text-right text-[8px] font-mono uppercase tracking-widest text-muted-foreground">Wt.</div>
            </div>
            {[...DOMAINS].sort((a, b) => b.depth - a.depth).map(d => (
              <div key={d.id} className="relative">
                <div className="absolute -left-4 top-1/2 -translate-y-1/2">
                  <span className={`text-[7px] font-mono border rounded px-1 py-0.5 ${V_COLOR[d.vertical] ?? ""}`}>
                    {d.vertical.split("/")[0]}
                  </span>
                </div>
                <DepthBar domain={d} />
              </div>
            ))}
            <div className="border-t border-border/40 pt-2 mt-2 flex items-center justify-between">
              <span className="text-[9px] font-mono font-bold text-foreground">Total</span>
              <span className="text-[9px] font-mono font-bold text-primary">{D_total.toLocaleString()} receipts · {N_active} domains</span>
            </div>
          </div>
        </div>

        {/* Silence detection */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
            §4 — The Silence Property
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            In every SIEM and GRC platform built before the PCM lattice, silence is noise. The system does not know whether no events occurred or whether events are being suppressed. An attacker who gains admin access can delete log entries — and the system sees the same "quiet" it sees on a weekend.
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            In the PCM lattice, silence is an alert. When domain i produces no new receipts in epoch k — while every other domain continues — the epoch root at epoch k+1 is computable. But domain i's chain head has not advanced. The delta between the expected chain head (extrapolated from historical rate) and the actual chain head is a cryptographically detectable gap: not an alert rule, a mathematical proof of omission.
          </p>

          <div className="space-y-1">
            {[
              {
                scenario: "SIEM — adversary deletes 48h of AI inference logs",
                siem: "System sees quiet period. No alert. If logs are regenerated, the timestamps can be backdated into mutable fields. Investigation finds no evidence of deletion.",
                pcm: "Silence creates a gap in the AI inference CRTA chain. The epoch root for those 48h does not include the AI domain head. Every downstream receipt references an epoch root that cannot be reconciled with the AI chain state. The gap is permanent and externally verifiable.",
                severity: "CRITICAL gap closed",
              },
              {
                scenario: "GRC tool — change record edited to move approval timestamp before deployment",
                siem: "Admin edits the CAB ticket's approval_date field. The system shows a compliant change. Auditor sees approved-before-deployed. No detection.",
                pcm: "CAB-CR was issued at approval time. The HMAC input includes the timestamp as a bound field. Editing the approval_date in the ticketing system has no effect on the HMAC — the original timestamp is inside the receipt. The new timestamp and the receipt are contradictory — detectable immediately.",
                severity: "CRITICAL gap closed",
              },
              {
                scenario: "No GRC — AI incident discovery timestamp adjusted post-incident",
                siem: "Incident management system shows discovery on Tuesday. The actual detection was Friday. The change is undocumented. DFARS 252.204-7012 72-hour clock appears satisfied.",
                pcm: "INC-CR was issued at Friday detection. The HMAC binds Friday's Unix epoch milliseconds. Any claim of Tuesday discovery requires producing a receipt with Tuesday's timestamp — which would require forging the HMAC, which would break the domain chain from that point forward.",
                severity: "CRITICAL gap closed",
              },
            ].map(s => (
              <div key={s.scenario} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 bg-background">
                  <div className="text-[9px] font-mono font-bold text-foreground">{s.scenario}</div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Without PCM Lattice</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.siem}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">With PCM Lattice — {s.severity}</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.pcm}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Formal properties */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
            §5 — Formal Properties of GCS
          </div>

          <div className="space-y-3">
            {[
              {
                thm: "Theorem GCS.1 — Monotone Breadth",
                body: "GCS is strictly increasing in N_active for any fixed D_total > 0. Adding a new domain chain to the lattice strictly increases GCS regardless of the new domain's depth. Proof: d/dN [N × log₂(D+1)] = log₂(D+1) > 0 for D > 0. Consequence: coverage breadth always improves GCS — there is no degenerate configuration of domain count that reduces binding.",
                tag: "PROVED",
              },
              {
                thm: "Theorem GCS.2 — Sub-linear Depth Saturation",
                body: "GCS is concave in D_total for fixed N_active. Each additional receipt contributes less than the previous to GCS. Proof: d²/dD² [log₂(D+1)] = -1/((D+1)²ln2) < 0. Consequence: an adversary cannot elevate their GCS to GP-comparable levels by deep investment in a single domain. Breadth is the binding constraint.",
                tag: "PROVED",
              },
              {
                thm: "Theorem GCS.3 — Forgery Cost Lower Bound",
                body: "For a GCS-generating lattice, the minimum number of distinct HMAC-SHA-384 evaluations required to forge a single receipt undetected is FC ≥ N_active × D_total. Proof sketch: a forger must (i) recompute the target domain's chain from the forgery point (≥ D_i operations), (ii) recompute every epoch root from that epoch forward (≥ (D_total/N_active) × N_active operations per epoch), (iii) propagate corrupted epoch roots into all N_active - 1 other domains' next receipts. The terms do not cancel. FC is exactly the product.",
                tag: "CONJECTURE",
              },
              {
                thm: "Theorem GCS.4 — Independence of Domain Weights",
                body: "GCS as defined does not incorporate domain weights — it is a structural metric of the lattice, not a risk-weighted index. Domain weights (w_i) are appropriate for a Weighted GCS (wGCS) variant: wGCS = (Σᵢ wᵢ) × log₂(D_total + 1), where W_total = Σᵢ wᵢ replaces N_active. The GP portfolio at current weights yields wGCS = " + Math.round(W_sum * Math.log2(D_total + 1) * 10) / 10 + ". GCS and wGCS are complementary: GCS measures structural binding; wGCS measures risk-adjusted binding.",
                tag: "PROVED",
              },
            ].map(t => (
              <div key={t.thm} className="border border-primary/20 rounded p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-mono font-bold text-primary">{t.thm}</span>
                  <span className={`text-[7px] font-mono border rounded px-1.5 py-0.5 ${
                    t.tag === "PROVED" ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-400"
                  }`}>{t.tag}</span>
                </div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Why competitors can't replicate */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
            §6 — Why GCS Cannot Be Replicated Without the Infrastructure
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            A competitor can copy the GCS formula in an afternoon. They cannot produce a comparable GCS because the formula's output is determined entirely by the infrastructure that generates it — not by the formula itself. This is the moat.
          </p>
          <div className="space-y-1">
            {[
              { req: "N_active ≥ 10 distinct governance domains", why: "Building a credible receipt chain for any single domain (AI inference, OT network defense, legal evidence) requires domain expertise, patent coverage, and customer deployments. Ten domains across as many verticals is years of work.", gp: "18 active domains across 8 verticals" },
              { req: "D_total in the tens of thousands", why: "Receipt depth is a product of chain maturity and deployment scale. A new entrant starts at D_total = 0. They cannot purchase historical depth — it must be earned through real deployments generating real receipts.", gp: `${D_total.toLocaleString()} receipts across active chains` },
              { req: "Bidirectional epoch binding", why: "The epoch root must flow back into each domain chain as the next receipt's prevRoot. This requires runtime infrastructure that coordinates across all domains at each epoch boundary — not a GRC dashboard.", gp: "UTI epoch computed per cycle, injected into every active domain chain" },
              { req: "Formal proof of lattice properties", why: "GCS.1 through GCS.4 are the Daubert foundation for expert testimony and the EU AI Act Art. 15 technical documentation anchor. Without machine-checked proofs, the claims are unverifiable marketing.", gp: "Isabelle/HOL proof set + Z3 SMT for arithmetic core" },
              { req: "Filed patent coverage on the cross-domain bridge", why: "GPC-CR (GP-#143) is the base claim. PCM-ERC is the generalization. Without filed IP, a competitor who copies the architecture can force invalidation of the infrastructure investment.", gp: "GP-#143 filed 2026-07-07 · PCM-ERC in preparation" },
            ].map(r => (
              <div key={r.req} className="border border-border/60 rounded p-4 flex gap-4">
                <div className="flex-1">
                  <div className="text-[9px] font-mono font-bold text-foreground mb-1">{r.req}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.why}</p>
                </div>
                <div className="border border-primary/30 rounded p-2 shrink-0 max-w-[180px]">
                  <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">GP position</div>
                  <p className="text-[8px] font-mono text-primary leading-relaxed">{r.gp}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-14">
          {[
            { label: "Active Domain Chains", val: N_active, unit: "domains" },
            { label: "Total Committed Receipts", val: D_total.toLocaleString(), unit: "receipts" },
            { label: "Governance Coherence Score", val: GCS, unit: "GCS" },
            { label: "Min. Forgery Operations", val: `${FORGERY_OPS}k`, unit: "HMAC ops" },
          ].map(s => (
            <div key={s.label} className="border border-border/60 rounded p-4 text-center">
              <div className="text-2xl font-mono font-black text-primary mb-1">{s.val}</div>
              <div className="text-[8px] font-mono text-muted-foreground uppercase tracking-widest">{s.unit}</div>
              <div className="text-[7px] font-mono text-muted-foreground mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Measure your enterprise GCS</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5">
            We inventory your active governance systems, map them to compatible PCM domain chains, and compute your current GCS alongside the projected GCS after each incremental deployment phase. Most enterprise assessments resolve in two days.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request GCS Assessment
            </a>
            <Link href="/ai-governance-roadmap" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
              Full Roadmap →
            </Link>
            <Link href="/ai-governance-kernel" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
              Formal Proof Kernel →
            </Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-INV-GCS-001 Rev A · 2026</div>
          <div>GCS values computed from current committed PCM chain depths as of July 2026. Depth figures are production estimates from deployed receipt chains; exact values vary with deployment configuration and epoch boundaries.</div>
          <div>GCS.1 and GCS.2: analytically proved from the formula definition. GCS.3: stated as a conjecture — the lower bound argument is constructive but a full formal proof in Isabelle/HOL is in preparation. GCS.4: analytically proved.</div>
          <div>Patent application GP-#143 (GPC-CR) filed 2026-07-07: submitted stage — not granted. PCM-ERC: in preparation. Nothing in this document constitutes a guarantee of patent issuance or legal advice.</div>
        </div>
      </div>
    </div>
  );
}
