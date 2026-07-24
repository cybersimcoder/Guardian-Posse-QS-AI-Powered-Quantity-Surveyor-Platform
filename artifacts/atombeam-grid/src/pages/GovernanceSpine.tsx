/**
 * /governance-spine — Cross-Artifact Receipt Spine
 *
 * Visualizes how receipts from all four Guardian Posse artifacts
 * (kojie-tools, guardian-qs, autospec, verified-legal-ai) roll up
 * through Nucleus bridge families into FAM-XD (Cross-Domain Sovereignty Root).
 *
 * Root: XDSD-CR (GP-#504) — annual submission root over all four domain roots.
 * Patent-pending field layout: GP-#465–#504.
 */

import { useState, useEffect } from "react";
import {
  Shield, ShieldCheck, ArrowUp, GitBranch, Activity,
  Scale, Wrench, ExternalLink, ChevronDown, ChevronUp, Cpu,
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

// ── Artifact leaf definitions ──────────────────────────────────────────────────

interface ArtifactLeaf {
  id: string;
  name: string;
  path: string;
  icon: React.ReactNode;
  color: string;
  border: string;
  bg: string;
  tagline: string;
  receiptExamples: { tag: string; when: string }[];
  bridgeFamilies: string[];
}

const ARTIFACTS: ArtifactLeaf[] = [
  {
    id: "kojie-tools",
    name: "Kojie Tools",
    path: "/kojie-tools",
    icon: <Wrench className="w-5 h-5" />,
    color: "text-cyan-400",
    border: "border-cyan-500/50",
    bg: "bg-cyan-500/5",
    tagline: "267 engineering calculators · CYBERSECURITY category",
    receiptExamples: [
      { tag: "FCGR-CR", when: "After nuclear cyber screener CDA determination" },
      { tag: "CCGR-CR", when: "After change control calculator output" },
      { tag: "IMGR-CR", when: "After IEC 62443 incident severity scoring" },
      { tag: "AGGR-CR", when: "After NIST AI RMF governance assessment" },
    ],
    bridgeFamilies: ["FC", "CC", "IM", "AG"],
  },
  {
    id: "guardian-qs",
    name: "Guardian QS",
    path: "/guardian-qs",
    icon: <Shield className="w-5 h-5" />,
    color: "text-emerald-400",
    border: "border-emerald-500/50",
    bg: "bg-emerald-500/5",
    tagline: "Project controls · CMMC L2 evidence hub · audit logs",
    receiptExamples: [
      { tag: "FCGR-CR", when: "On every project audit log write (AU domain)" },
      { tag: "CCGR-CR", when: "On every approved project change record (CM domain)" },
      { tag: "IMGR-CR", when: "On every incident lifecycle event (IR domain)" },
    ],
    bridgeFamilies: ["FC", "CC", "IM"],
  },
  {
    id: "autospec",
    name: "AutoSpec",
    path: "/autospec",
    icon: <Cpu className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/50",
    bg: "bg-violet-500/5",
    tagline: "Automation engineering calculators · spec release",
    receiptExamples: [
      { tag: "CCGR-CR", when: "On spec version release / change authorization" },
      { tag: "DRGR-CR", when: "On drone/UAS control system spec output" },
      { tag: "AGGR-CR", when: "On AI-assisted spec generation governance" },
    ],
    bridgeFamilies: ["CC", "DR", "AG"],
  },
  {
    id: "verified-legal-ai",
    name: "Verified Legal AI",
    path: "/verified-legal-ai",
    icon: <Scale className="w-5 h-5" />,
    color: "text-amber-400",
    border: "border-amber-500/50",
    bg: "bg-amber-500/5",
    tagline: "Legal AI · sha256 bundle root per run · offline verifier",
    receiptExamples: [
      { tag: "AGGR-CR", when: "On every AI legal run (AI governance evidence)" },
      { tag: "FCGR-CR", when: "On bundle root anchoring to full chain audit" },
      { tag: "XDGR-CR", when: "On cross-jurisdiction cross-domain legal runs" },
    ],
    bridgeFamilies: ["AG", "FC", "XD"],
  },
];

// ── Bridge family layer ────────────────────────────────────────────────────────

interface BridgeFamily {
  code: string;
  label: string;
  gp: string;
  root: string;
  color: string;
  border: string;
  bg: string;
  feedsXD: boolean;
}

const BRIDGE_FAMILIES: BridgeFamily[] = [
  { code: "FC",  label: "Full Chain Audit",  gp: "GP-#465–#472", root: "FCGR-CR",  color: "text-cyan-400",    border: "border-cyan-500/40",    bg: "bg-cyan-500/14",    feedsXD: true  },
  { code: "CC",  label: "Change Control",    gp: "GP-#473–#476", root: "CCGR-CR",  color: "text-blue-400",    border: "border-blue-500/40",    bg: "bg-blue-500/14",    feedsXD: true  },
  { code: "IM",  label: "Incident Mgmt",     gp: "GP-#477–#480", root: "IMGR-CR",  color: "text-orange-400",  border: "border-orange-500/40",  bg: "bg-orange-500/14",  feedsXD: true  },
  { code: "AG",  label: "AI Governance",     gp: "GP-#481–#484", root: "AGGR-CR",  color: "text-violet-400",  border: "border-violet-500/40",  bg: "bg-violet-500/14",  feedsXD: true  },
  { code: "DR",  label: "Drone/ISR Gov",     gp: "GP-#485–#488", root: "DRGR-CR",  color: "text-red-400",     border: "border-red-500/40",     bg: "bg-red-500/14",     feedsXD: true  },
  { code: "XD",  label: "Cross-Domain Root", gp: "GP-#501–#504", root: "XDSD-CR",  color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-500/14", feedsXD: false },
];

// ── Helper ─────────────────────────────────────────────────────────────────────

function FamilyPill({ code, label, border, color, bg }: Pick<BridgeFamily, "code"|"label"|"border"|"color"|"bg">) {
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[13px] font-mono font-bold tracking-wider ${border} ${color} ${bg}`}>
      FAM-{code}
    </span>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function GovernanceSpine() {
  const [activeArtifact, setActiveArtifact] = useState<string | null>(null);
  const [expandedFamily, setExpandedFamily] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Governance Receipt Spine — Cross-Artifact Nucleus Chain | Guardian Posse";
  }, []);

  const active = activeArtifact ? ARTIFACTS.find(a => a.id === activeArtifact) : null;

  const highlightedFamilies = new Set(active?.bridgeFamilies ?? []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <div className="max-w-5xl mx-auto px-6 py-14 space-y-16">

        {/* Hero */}
        <div>
          <div className="flex items-center gap-3 mb-4">
            <GitBranch className="w-5 h-5 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
              Nucleus · FAM-FC/CC/IM/AG/DR/XD · GP-#465–#504
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Governance<br />
            <span className="text-primary">Receipt Spine</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl leading-relaxed mb-6">
            Every calculation, project audit event, spec release, and legal AI run across all four Guardian Posse products mints a Nucleus receipt. Those receipts chain upward through six bridge families to a single sovereignty root — <span className="text-foreground font-semibold">XDSD-CR</span>.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-2 text-[13px] font-mono text-primary">
            <Activity className="w-3.5 h-3.5" />
            Click an artifact below to highlight its chain path
          </div>
        </div>

        {/* Spine diagram */}
        <div className="space-y-0">

          {/* Root node — XDSD-CR */}
          <div className="flex justify-center mb-0">
            <div className="rounded-2xl border-2 border-emerald-500/50 bg-emerald-500/14 px-8 py-5 text-center max-w-sm w-full shadow-lg shadow-emerald-500/10">
              <div className="flex items-center justify-center gap-2 mb-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span className="text-[13px] font-mono font-bold uppercase tracking-[0.25em] text-emerald-400">Annual Sovereignty Root</span>
              </div>
              <div className="text-2xl font-bold font-mono text-emerald-300 tracking-wider mb-1">XDSD-CR</div>
              <div className="text-[13px] font-mono text-muted-foreground">FAM-XD · GP-#504 · Cross-Domain Ops</div>
              <div className="mt-3 text-[13px] font-mono text-muted-foreground/60 leading-relaxed">
                Aggregates DRGR + MRGR + VRGR + ISGR roots annually.<br />
                Single submission root for all four operational domain roots.
              </div>
            </div>
          </div>

          {/* Connector down */}
          <div className="flex justify-center">
            <div className="flex flex-col items-center gap-0 py-2">
              <ArrowUp className="w-4 h-4 text-emerald-500/40 rotate-180" />
              <div className="w-px h-8 bg-gradient-to-b from-emerald-500/30 to-primary/30" />
            </div>
          </div>

          {/* Bridge families layer */}
          <div className="rounded-2xl border border-border/40 bg-muted/5 p-6">
            <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground/70 mb-5 text-center">
              Nucleus Bridge Families — Receipt Aggregation Layer
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {BRIDGE_FAMILIES.filter(f => f.code !== "XD").map(f => {
                const isHighlighted = highlightedFamilies.size === 0 || highlightedFamilies.has(f.code);
                const isExpanded = expandedFamily === f.code;
                return (
                  <button key={f.code}
                    onClick={() => setExpandedFamily(isExpanded ? null : f.code)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      isHighlighted
                        ? `${f.border} ${f.bg} shadow-sm`
                        : "border-border/20 bg-muted/5 opacity-30"
                    }`}>
                    <div className={`text-xs font-mono font-bold mb-1 ${isHighlighted ? f.color : "text-muted-foreground"}`}>
                      FAM-{f.code}
                    </div>
                    <div className="text-[13px] font-mono text-muted-foreground/80 mb-2">{f.label}</div>
                    <div className={`text-[13px] font-mono px-1.5 py-0.5 rounded border inline-block ${isHighlighted ? `${f.border} ${f.color}` : "border-border/20 text-muted-foreground/40"}`}>
                      {f.root}
                    </div>
                    <div className={`mt-1.5 text-[8px] font-mono ${isHighlighted ? "text-muted-foreground/60" : "text-muted-foreground/25"}`}>{f.gp}</div>
                    <div className={`mt-2 text-[8px] font-mono transition-colors ${isHighlighted ? f.color : "text-muted-foreground/30"}`}>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {expandedFamily && (() => {
              const f = BRIDGE_FAMILIES.find(x => x.code === expandedFamily)!;
              const feedingArtifacts = ARTIFACTS.filter(a => a.bridgeFamilies.includes(expandedFamily));
              return (
                <div className={`mt-4 rounded-xl border ${f.border} ${f.bg} p-4`}>
                  <p className={`text-[13px] font-mono font-bold uppercase tracking-wider ${f.color} mb-3`}>
                    FAM-{f.code} · {f.label} — {f.gp}
                  </p>
                  <div className="grid md:grid-cols-2 gap-3">
                    {feedingArtifacts.map(a => (
                      <div key={a.id} className={`rounded-lg border ${a.border} ${a.bg} p-3`}>
                        <div className={`text-[13px] font-mono font-bold ${a.color} mb-1`}>{a.name}</div>
                        {a.receiptExamples
                          .filter(r => r.tag.startsWith(f.code === "FC" ? "FCGR" : f.code === "CC" ? "CCGR" : f.code === "IM" ? "IMGR" : f.code === "AG" ? "AGGR" : f.code === "DR" ? "DRGR" : "XD"))
                          .map(r => (
                            <div key={r.tag} className="text-[13px] font-mono text-muted-foreground/70 mt-1">
                              <span className={`${f.color} font-bold`}>{r.tag}</span> — {r.when}
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Connector up */}
          <div className="flex justify-center">
            <div className="flex flex-col items-center gap-0 py-2">
              <div className="w-px h-8 bg-gradient-to-b from-primary/30 to-border/30" />
              <ArrowUp className="w-4 h-4 text-primary/40 rotate-180" />
            </div>
          </div>

          {/* Artifact leaf nodes */}
          <div className="rounded-2xl border border-border/40 bg-muted/5 p-6">
            <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground/70 mb-5 text-center">
              Product Artifacts — Receipt Origin Layer
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
              {ARTIFACTS.map(a => {
                const isActive = activeArtifact === a.id;
                return (
                  <div key={a.id}
                    onClick={() => setActiveArtifact(isActive ? null : a.id)}
                    className={`rounded-xl border p-4 cursor-pointer transition-all ${
                      isActive
                        ? `${a.border} ${a.bg} shadow-md`
                        : activeArtifact
                          ? "border-border/20 bg-muted/5 opacity-40"
                          : `${a.border} ${a.bg} hover:shadow-sm`
                    }`}>
                    <div className={`flex items-center gap-2 mb-3 ${a.color}`}>
                      {a.icon}
                      <span className="text-xs font-mono font-bold tracking-wide">{a.name}</span>
                      {isActive && <ShieldCheck className="w-3.5 h-3.5 ml-auto" />}
                    </div>
                    <p className={`text-[13px] font-mono mb-3 ${isActive ? "text-muted-foreground/80" : "text-muted-foreground/50"}`}>
                      {a.tagline}
                    </p>
                    <div className="flex flex-wrap gap-1 mb-3">
                      {a.bridgeFamilies.map(f => {
                        const fm = BRIDGE_FAMILIES.find(x => x.code === f)!;
                        return <FamilyPill key={f} code={f} label={fm.label} border={fm.border} color={fm.color} bg={fm.bg} />;
                      })}
                    </div>
                    <div className="space-y-1">
                      {a.receiptExamples.slice(0, isActive ? undefined : 2).map(r => (
                        <div key={r.tag} className="text-[13px] font-mono text-muted-foreground/60">
                          <span className={`${a.color} font-bold`}>{r.tag}</span> — {r.when}
                        </div>
                      ))}
                    </div>
                    {!isActive && a.receiptExamples.length > 2 && (
                      <div className={`mt-1 text-[13px] font-mono ${a.color} opacity-60`}>
                        +{a.receiptExamples.length - 2} more receipts
                      </div>
                    )}
                    <a href={a.path}
                      onClick={e => e.stopPropagation()}
                      className={`mt-3 text-[13px] font-mono flex items-center gap-1 ${a.color} hover:opacity-80 transition-opacity`}>
                      Open artifact <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* How it works */}
        <div className="rounded-2xl border border-border/40 bg-muted/5 p-8">
          <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground/70 mb-6">How the spine works</p>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                n: "01", color: "text-primary", title: "Tool use mints a leaf receipt",
                body: "Every calculator result, project event, spec release, or legal AI run in any artifact calls the Nucleus bridge API. The bridge mints a receipt (e.g. FCGR-CR) binding the input hash, output hash, timestamp, and actor identity.",
              },
              {
                n: "02", color: "text-violet-400", title: "Receipts chain within their family",
                body: "Each bridge family (FC, CC, IM, AG, DR) maintains its own CRTA hash chain. The new receipt's prevRoot binds to the previous receipt in that family's chain — making the sequence tamper-evident.",
              },
              {
                n: "03", color: "text-emerald-400", title: "FAM-XD aggregates annually",
                body: "Once per submission period, XDSD-CR binds all five operational domain roots (DRGR, MRGR, VRGR, ISGR, and the core audit chain) into a single cross-domain sovereignty receipt — the XDSD-CR annual root.",
              },
            ].map(s => (
              <div key={s.n} className="space-y-2">
                <div className={`text-3xl font-bold font-mono ${s.color} opacity-40`}>{s.n}</div>
                <h3 className="text-sm font-semibold text-foreground">{s.title}</h3>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Patent honesty */}
        <div className="rounded-xl border border-border/30 bg-muted/5 p-4 text-[13px] font-mono text-muted-foreground/60 leading-relaxed">
          <Shield className="w-3.5 h-3.5 inline mr-1.5 text-primary/50" />
          Receipt tag names (FCGR-CR, CCGR-CR, IMGR-CR, AGGR-CR, DRGR-CR, XDSD-CR) identify the Nucleus bridge family and receipt type. Internal field layout, binding structure, and chain protocol are patent-pending (GP-#465–#504, submitted 2026-07-07). All claims remain ungranted; "patent-pending" reflects submitted status pending USPTO processing.
        </div>

        {/* CTAs */}
        <div className="border-t border-border/40 pt-8 flex flex-wrap gap-3">
          {[
            { label: "PCM Evidence Connector", href: "/kojie-tools/pcm-evidence-connector", color: "border-cyan-500/40 text-cyan-400" },
            { label: "CMMC L2 Evidence Hub",   href: "/cmmc-evidence",                       color: "border-emerald-500/40 text-emerald-400" },
            { label: "Full Chain Audit",       href: "/nucleus-full-chain-core",             color: "border-border text-muted-foreground" },
            { label: "Cross-Domain Ops",       href: "/nucleus-cross-domain-ops",            color: "border-border text-muted-foreground" },
          ].map(c => (
            <a key={c.href} href={c.href}
              className={`border rounded px-4 py-2 font-mono uppercase tracking-widest text-[13px] hover:bg-primary/5 transition-colors ${c.color}`}>
              {c.label} →
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
