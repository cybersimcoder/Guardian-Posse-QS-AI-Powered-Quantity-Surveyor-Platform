/**
 * /nucleus-privilege-preservation
 * FAM-LP — Attorney-Client Privilege Preservation Chain
 * GP-#536–#539 · PCM-CCCCXXIII–CCCCXXVI
 *
 * Cryptographic proof that attorney-client privilege was claimed, maintained,
 * and never inadvertently waived through any AI inference node.
 */
import { useState } from "react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PATENT_536, PATENT_537, PATENT_538, PATENT_539 } from "@/lib/patent";
import { Lock, Server, EyeOff, ShieldCheck, CheckCircle2, AlertTriangle, ExternalLink, ArrowRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

function StageBadge({ stage }: { stage: string }) {
  const cls = stage === "submitted" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" : "bg-muted/40 text-foreground/70 border-border";
  return <span className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded border tracking-wider uppercase ${cls}`}>{stage === "preparing" ? "PREPARING" : stage.toUpperCase()}</span>;
}

const PRIVILEGE_GAPS = [
  { title: "Retrospective privilege claims", body: "Opposing counsel requests AI inference logs. The firm claims privilege — but the privilege was never documented before the AI processed the documents. Under FRE 502, privilege must be claimed before waiver; a post-hoc assertion does not survive in camera review.", flag: "RETRO_CLAIM" },
  { title: "Node-level commingling", body: "In a distributed AI deployment (FAM-DL), a shard processes privileged and non-privileged documents in the same inference batch. The FLAC federation root does not distinguish between them. A court orders production of all shard outputs — privileged and non-privileged.", flag: "NODE_COMMINGLING" },
  { title: "Inadvertent waiver in output", body: "AI drafts a memo that includes a verbatim excerpt from a privileged communication. The memo is sent to opposing counsel. Under ABA Rule 4.4(b), the firm must notify and claw back — but cannot prove what privileged content was in the AI's training context.", flag: "INADVERTENT_WAIVER" },
  { title: "Federation privilege gaps", body: "A federated legal AI system has 12 nodes. 11 have documented privilege protocols. 1 node — serving rural clinics — does not. Opposing counsel identifies that node and challenges privilege across the entire federation.", flag: "FEDERATION_GAP" },
];

const INVENTIONS = [
  {
    id: "ACPP-CR", gp: "GP-#536", pcm: "PCM-CCCCXXIII", patent: PATENT_536,
    name: "Privilege Provenance Receipt",
    shortDesc: "Issued before any AI inference processes privileged content. Records privilege basis, holder, and scope. Retrospective privilege claims are detectable as ACPP_RETROACTIVE_CLAIM.",
    icon: Lock, accent: "violet" as const,
    claims: ["ACPP.1 — Pre-inference claim: ACPP-CR must issue BEFORE AI inference; retro claims are flagged", "ACPP.2 — Privilege basis binding: attorney-client / work product / joint defense each carry different scope fields", "ACPP.3 — Scope boundary enforcement: out-of-scope content → ACPP_SCOPE_EXCEED", "ACPP.4 — Multi-party privilege: joint defense creates shared ACPP-CR with all parties' credentials"],
    standards: ["FRE 502", "ABA Model Rule 1.6", "EU GDPR Art. 9(3)"],
    problem: "A firm claims privilege over AI inference logs after opposing counsel requests them. But the privilege was never documented before the AI processed the content. Under FRE 502, this is a waiver. ACPP-CR closes this gap by requiring privilege documentation before inference begins.",
    solution: "ACPP-CR is issued at the moment privileged content is designated for AI processing — not after. The receipt records the privilege basis, the holder's credential, and the scope. Any AI inference that processes content without a preceding ACPP-CR generates ACPP_RETROACTIVE_CLAIM — provable to a court.",
  },
  {
    id: "ACPN-CR", gp: "GP-#537", pcm: "PCM-CCCCXXIV", patent: PATENT_537,
    name: "Privilege Node Attestation",
    shortDesc: "Each inference node in a distributed deployment attests that it handled privileged content only within the authorized privilege envelope. Federation root requires ACPN-CR from all nodes.",
    icon: Server, accent: "violet" as const,
    claims: ["ACPN.1 — Node-level attestation: each node that touches privileged content signs an ACPN-CR", "ACPN.2 — Isolation proof: ACPN-CR attests privileged content was not commingled with non-privileged", "ACPN.3 — FLAC integration: FAM-DL federation root requires ACPN-CR heads from all participating nodes", "ACPN.4 — Log quarantine: privileged inference logs sealed separately; ACPN-CR is the seal receipt"],
    standards: ["FRE 502(d)", "ABA Formal Opinion 477R", "EU AI Act Art. 10(3)"],
    problem: "A federated legal AI system has one node without a documented privilege protocol. Opposing counsel identifies it and challenges privilege across the entire federation. Without ACPN-CR, there is no way to prove which nodes handled privileged content and whether they did so properly.",
    solution: "Every FLAC shard (FAM-DL, GP-#529) that processes privileged content must produce an ACPN-CR before its output can join the federation root. A node that cannot produce ACPN-CR is excluded from the privilege chain — and from the federation root. Privilege posture is provable at every node level.",
  },
  {
    id: "ACPD-CR", gp: "GP-#538", pcm: "PCM-CCCCXXV", patent: PATENT_538,
    name: "Privilege Disclosure Guard",
    shortDesc: "Detects AI output that could constitute inadvertent privilege waiver before transmission. HIGH-tier outputs require attorney authorization gate; authorization is on record.",
    icon: EyeOff, accent: "violet" as const,
    claims: ["ACPD.1 — Pre-transmission scan: AI output analyzed against ACPP-CR privilege scope before any transmission", "ACPD.2 — Waiver-risk tiers: LOW / MEDIUM / HIGH based on privilege content density and recipient scope", "ACPD.3 — Attorney authorization gate: HIGH-tier requires explicit attorney authorization receipt", "ACPD.4 — Clawback support: inadvertent transmission → ACPD_CLAWBACK_INITIATED for FRE 502(b) procedures"],
    standards: ["FRE 502(b)", "ABA Model Rule 4.4(b)", "EU GDPR Art. 32"],
    problem: "AI drafts a memo quoting a privileged communication and sends it to opposing counsel. The firm cannot prove what privileged content was in the AI's inference context, making the FRE 502(b) clawback difficult. ACPD-CR catches this before transmission.",
    solution: "ACPD-CR scans every AI output against the ACPP-CR privilege scope before it leaves the system. A HIGH-tier waiver risk halts transmission and requires explicit attorney authorization — generating a signed authorization receipt that proves the attorney reviewed and approved. Inadvertent transmission generates a clawback receipt for immediate FRE 502(b) use.",
  },
  {
    id: "ACPS-CR", gp: "GP-#539", pcm: "PCM-CCCCXXVI", patent: PATENT_539,
    name: "Privilege Sovereignty Declaration",
    shortDesc: "Annual seal of privilege handling across all AI-assisted matters. Proves privilege was claimed before inference, maintained at every node, and no waiver occurred without attorney authorization.",
    icon: ShieldCheck, accent: "violet" as const,
    claims: ["ACPS.1 — ACPP + ACPN + ACPD aggregation into annual privilege seal", "ACPS.2 — Matter-level rollup: per-matter privilege posture into firm-level ACPS-CR", "ACPS.3 — LONG-CR archival path: multi-year chain continuity", "ACPS.4 — Regulatory mapping to FRE 502, ABA Rule 1.6, and applicable state bar privilege rules"],
    standards: ["FRE 502", "ABA Model Rule 1.6", "ISO 42001 §6.1.2"],
    problem: "A firm's annual privilege report is a policy document. It cannot prove that privilege was claimed before AI processed any specific document, that no node commingled privileged content, or that every high-risk output was attorney-reviewed before transmission.",
    solution: "ACPS-CR is a cryptographic seal of all privilege receipts for the declaration period. It proves the complete privilege posture — not as an assertion, but as a chain from ACPP-CR through ACPN-CR to ACPD-CR. Regulators and courts see provable privilege, not claimed privilege.",
  },
];

export default function NucleusPrivilegePreservation() {
  const [openGap, setOpenGap] = useState<number | null>(null);
  const [modalInv, setModalInv] = useState<typeof INVENTIONS[0] | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      <div className="relative z-10 border-b border-border bg-card/60 px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-violet-500/10 border border-violet-500/30 rounded-lg">
              <Lock className="w-7 h-7 text-violet-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 tracking-widest">FAM-LP</span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/80 tracking-wider border border-border">GP-#536–#539 · PCM-CCCCXXIII–CCCCXXVI</span>
                <span className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/40 text-foreground/60 border border-border">GUARDIAN POSSE IP</span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">Attorney-Client Privilege Preservation Chain</h1>
              <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
                Cryptographic proof that privilege was claimed before AI processed the content,
                maintained at every inference node, and never inadvertently waived without
                attorney authorization. FRE 502, ABA Rule 1.6, and EU GDPR compliance — provable.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                <a href={`${BASE}nucleus-legal-execution`} className="inline-flex items-center gap-1.5 text-xs font-mono text-violet-400 hover:text-violet-300 transition-colors"><ExternalLink className="w-3 h-3" /> Legal Execution Chain (FAM-LX)</a>
                <a href={`${BASE}nucleus-distributed-legal`} className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"><ExternalLink className="w-3 h-3" /> Distributed Legal AI (FAM-DL)</a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-10 pb-24 space-y-12">

        <ScrollReveal>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />The Privilege Gap
          </div>
          <h2 className="text-2xl font-bold mb-2">AI processes privileged content. Privilege claims it never documented it.</h2>
          <p className="text-muted-foreground max-w-3xl mb-6 leading-relaxed">Privilege is not automatic. It must be claimed before content is shared with a third party — including an AI inference system. The existing Legal AI chain (LAGR, GP-#316) proves what the AI analyzed. It does not prove that privilege was properly claimed and maintained throughout.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PRIVILEGE_GAPS.map((g, i) => (
              <button key={i} onClick={() => setOpenGap(openGap === i ? null : i)}
                className="text-left border border-border/60 rounded-lg p-4 hover:border-violet-500/30 hover:bg-violet-500/5 transition-all group">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-mono font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400 border border-violet-500/30 tracking-widest mb-2 inline-block">{g.flag}</span>
                    <div className="text-sm font-semibold text-foreground">{g.title}</div>
                  </div>
                  <span className="text-muted-foreground text-xs shrink-0 mt-0.5">{openGap === i ? "▲" : "▼"}</span>
                </div>
                {openGap === i && <p className="mt-3 text-xs text-muted-foreground leading-relaxed border-t border-border/40 pt-3">{g.body}</p>}
              </button>
            ))}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />Four Novel Inventions
          </div>
          <h2 className="text-2xl font-bold mb-6">FAM-LP Patent Portfolio</h2>
        </ScrollReveal>

        <div className="space-y-4">
          {INVENTIONS.map((inv, i) => {
            const Icon = inv.icon;
            return (
              <ScrollReveal key={inv.id} delay={i * 70} from="up">
                <button onClick={() => setModalInv(inv)} className="w-full text-left border border-violet-500/40 hover:border-violet-500/60 bg-violet-500/5 rounded-xl p-5 transition-all cursor-pointer group">
                  <div className="flex items-start gap-4">
                    <div className="p-2 rounded-lg border border-violet-500/40 bg-violet-500/5 shrink-0"><Icon className="w-5 h-5 text-violet-400" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[13px] font-mono font-bold tracking-wider text-foreground/70">{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp} · {inv.pcm}</span>
                        <StageBadge stage={inv.patent.stage} />
                      </div>
                      <h3 className="text-base font-bold text-foreground mb-1">{inv.name}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">{inv.shortDesc}</p>
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {inv.standards.map(s => <span key={s} className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>
                </button>
              </ScrollReveal>
            );
          })}
        </div>

        <ScrollReveal delay={120}>
          <div className="border border-border/40 rounded-lg p-4 bg-muted/10 text-[13px] text-muted-foreground leading-relaxed">
            <span className="font-bold text-foreground">Guardian Posse IP Notice.</span>{" "}FAM-LP inventions GP-#536–#539 are in preparation for patent filing. All claims proprietary.
          </div>
        </ScrollReveal>
      </div>

      {modalInv && (
        <LandingModal open onClose={() => setModalInv(null)} title={modalInv.name} badge={`${modalInv.id} · ${modalInv.gp}`} accent="violet">
          <div className="space-y-5">
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-rose-400 mb-1">The Problem</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.problem}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-violet-400 mb-1">The Invention</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.solution}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">Patent Claims</div>
              <ul className="space-y-2">{modalInv.claims.map(c => <li key={c} className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />{c}</li>)}</ul>
            </div>
            <div className="flex flex-wrap gap-2">{modalInv.standards.map(s => <span key={s} className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>)}</div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground/60 pt-2 border-t border-border/30"><AlertTriangle className="w-3 h-3" />Guardian Posse IP — preparing for filing.</div>
          </div>
        </LandingModal>
      )}
    </div>
  );
}
