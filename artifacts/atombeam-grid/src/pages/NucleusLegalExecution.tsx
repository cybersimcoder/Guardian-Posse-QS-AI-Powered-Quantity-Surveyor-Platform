/**
 * /nucleus-legal-execution
 * FAM-LX — Legal AI Execution & Authority Chain
 * GP-#532–#535 · PCM-CCCCXIX–CCCCXXII
 *
 * Governs when AI takes action — files a brief, sends a contract, executes a
 * settlement — with cryptographic chain of custody on every execution event.
 */
import { useState } from "react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PATENT_532, PATENT_533, PATENT_534, PATENT_535 } from "@/lib/patent";
import { FileSignature, Link2, RotateCcw, ShieldOff, CheckCircle2, AlertTriangle, ExternalLink, ArrowRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

function StageBadge({ stage }: { stage: string }) {
  const cls = stage === "submitted" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
    : stage === "pending" ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/30"
    : "bg-muted/40 text-foreground/70 border-border";
  return <span className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded border tracking-wider uppercase ${cls}`}>{stage === "preparing" ? "PREPARING" : stage.toUpperCase()}</span>;
}

const EXECUTION_GAPS = [
  { title: "Unauthorized execution", body: "An AI system files an amended complaint in a federal case. The supervising attorney is on vacation. There is no record of who authorized the AI to file, under what scope, or whether the attorney delegated that authority. The filing is real; the authorization chain does not exist.", flag: "UNAUTH_EXECUTION" },
  { title: "Delegation chain gaps", body: "A partner authorized an associate to use AI for contract drafting. The associate's authority expires after the engagement closes. The AI continues to draft and send contracts for three months under the expired delegation. No system detected the gap.", flag: "DELEGATION_GAP" },
  { title: "Execution scope breach", body: "AI authorized to draft settlement offer letters instead files a binding acceptance of a $2.3M claim — an act outside the authorized action type. The LAGR chain has no execution receipt because no execution governance exists.", flag: "SCOPE_BREACH" },
  { title: "Post-revocation execution", body: "An attorney is suspended by the state bar. Their credentials remain in the AI system for 11 days. The AI executes 14 filings under the suspended attorney's authorization before the system is manually updated.", flag: "POST_REVOCATION" },
];

const INVENTIONS = [
  {
    id: "LAEX-CR", gp: "GP-#532", pcm: "PCM-CCCCXIX", patent: PATENT_532,
    name: "Legal AI Execution Receipt",
    shortDesc: "Issued at the moment AI executes a legal action — filing, contract send, settlement acceptance. Binds action type, scope, authorizing attorney credential, and timestamp.",
    icon: FileSignature, accent: "amber" as const,
    claims: ["LAEX.1 — Action-type binding: filing / contract / settlement each a distinct LAEX category", "LAEX.2 — Attorney-credential chain: authorizing credential must be in LAGR before LAEX-CR issues", "LAEX.3 — Scope boundary check: out-of-scope action → LAEX_SCOPE_BREACH before execution", "LAEX.4 — Immutable timestamp: LAEX-CR cannot be back-dated; chain head at execution is the anchor"],
    standards: ["ABA Model Rule 5.3", "EU AI Act Art. 22", "NIST AI RMF GOVERN 1.1"],
    problem: "AI files a brief. There is no receipt. Who authorized it? What scope was granted? Was the model version the one the attorney approved? None of these questions are answerable without LAEX-CR.",
    solution: "LAEX-CR is issued before any AI execution action reaches an external system. It binds the action type, scope, authorizing attorney, and model version into the LAGR chain. An execution attempt that fails the authorization check generates LAEX_SCOPE_BREACH and halts — not a log entry after the fact.",
  },
  {
    id: "LACA-CR", gp: "GP-#533", pcm: "PCM-CCCCXX", patent: PATENT_533,
    name: "Legal AI Chain of Authority",
    shortDesc: "Binds the full delegation chain from supervising attorney → associate → paralegal → AI. No execution valid without a verifiable chain reaching an authorized human.",
    icon: Link2, accent: "volt" as const,
    claims: ["LACA.1 — Delegation chain binding: each principal → agent link is a signed LACA node", "LACA.2 — Gap detection: missing or expired delegation → LACA_AUTHORITY_GAP before execution", "LACA.3 — Multi-level authority: partnership, outside counsel, co-counsel each get their own node", "LACA.4 — Revocation propagation: revoking any node propagates to all downstream nodes"],
    standards: ["ABA Model Rule 5.1", "EU AI Act Art. 14", "CJEU Case C-203/22"],
    problem: "An associate authorizes AI to draft and send contracts. The associate's authority is informal — a Slack message from the partner. The partner denies it. There is no LACA chain. The AI's actions are unverifiable.",
    solution: "LACA-CR requires every delegation link to be signed by the delegating principal. The chain from supervising attorney to AI system is cryptographically provable end-to-end. A gap at any link — expiration, revocation, missing signature — halts execution with LACA_AUTHORITY_GAP.",
  },
  {
    id: "LARS-CR", gp: "GP-#534", pcm: "PCM-CCCCXXI", patent: PATENT_534,
    name: "Legal AI Revocation & Suspension",
    shortDesc: "Records the moment AI execution authority is revoked or suspended — bar action, conflict discovery, model version change. No post-revocation execution possible.",
    icon: ShieldOff, accent: "rose" as const,
    claims: ["LARS.1 — Revocation event receipt: timestamp + basis + revoking authority all bound in LARS-CR", "LARS.2 — Suspension vs. revocation: SUSPENDED halts; REVOKED terminates permanently", "LARS.3 — Retroactive effect boundary: which prior executions remain valid is explicit in LARS-CR", "LARS.4 — Re-authorization receipt: reinstated authority requires signed LARS-CR before AI resumes"],
    standards: ["ABA Model Rule 1.16", "EU AI Act Art. 16", "GDPR Art. 7(3)"],
    problem: "Attorney is suspended by the state bar on a Tuesday. Their AI authorization is revoked on Friday — 72 hours later — after manual discovery. In those 72 hours, the AI executes 14 filings. None of those executions have a provable authorization gap.",
    solution: "LARS-CR is issued the moment revocation or suspension occurs, with a timestamp that is bound into the LACA chain. Any LAEX-CR attempted after the LARS-CR timestamp for that credential is rejected at the chain level — not by a human reviewing a log three days later.",
  },
  {
    id: "LAXD-CR", gp: "GP-#535", pcm: "PCM-CCCCXXII", patent: PATENT_535,
    name: "Legal AI Execution Sovereignty Declaration",
    shortDesc: "Annual seal of all execution receipts, authority chains, and revocations for an engagement or practice group. One artifact satisfies bar AI reporting, EU AI Act Art. 9, and ABA FO 512.",
    icon: RotateCcw, accent: "cyan" as const,
    claims: ["LAXD.1 — LAEX + LACA + LARS aggregation into annual sovereignty seal", "LAXD.2 — Practice-group scope: one LAXD-CR per practice group, not per matter", "LAXD.3 — LONG-CR archival path: multi-year chain continuity", "LAXD.4 — Regulatory mapping: each execution category maps to governing standard"],
    standards: ["ABA Formal Opinion 512", "EU AI Act Art. 9(4)", "ISO 42001 §9.1"],
    problem: "A law firm's AI governance report is a 40-page narrative. It cannot prove that every AI-executed action had authority, that every revocation was timely, or that no scope breach occurred. It is a claim, not a proof.",
    solution: "LAXD-CR is a cryptographic seal: all LAEX receipt roots, LACA chain heads, and LARS events for the declaration period aggregate into a single sovereignty receipt. Regulators get one artifact that proves the entire execution posture — provable, not asserted.",
  },
];

export default function NucleusLegalExecution() {
  const [openGap, setOpenGap] = useState<number | null>(null);
  const [modalInv, setModalInv] = useState<typeof INVENTIONS[0] | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      <div className="relative z-10 border-b border-border bg-card/60 px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
              <FileSignature className="w-7 h-7 text-amber-400" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 tracking-widest">FAM-LX</span>
                <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-muted/40 text-foreground/80 tracking-wider border border-border">GP-#532–#535 · PCM-CCCCXIX–CCCCXXII</span>
                <span className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/40 text-foreground/60 tracking-wider border border-border">GUARDIAN POSSE IP</span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">Legal AI Execution & Authority Chain</h1>
              <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
                Four inventions for when AI takes action — not just analyzes. Every filing, contract
                execution, and settlement acceptance gets a cryptographic chain of authority proving
                who authorized it, under what scope, and whether that authority was still valid.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                <a href={`${BASE}legal-ai-governance`} className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-400 hover:text-amber-300 transition-colors"><ExternalLink className="w-3 h-3" /> LAGR Foundation (GP-#316)</a>
                <a href={`${BASE}nucleus-distributed-legal`} className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"><ExternalLink className="w-3 h-3" /> Distributed Legal AI</a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 mt-10 pb-24 space-y-12">

        <ScrollReveal>
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />The Execution Gap
          </div>
          <h2 className="text-2xl font-bold mb-2">Analysis is governed. Execution is not.</h2>
          <p className="text-muted-foreground max-w-3xl mb-6 leading-relaxed">LAGR (GP-#316) governs every AI inference event — every analysis, every citation check, every confidence score. It cannot govern what happens when AI stops analyzing and starts acting. The moment AI sends a contract, files a brief, or accepts a settlement, governance disappears.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {EXECUTION_GAPS.map((g, i) => (
              <button key={i} onClick={() => setOpenGap(openGap === i ? null : i)}
                className="text-left border border-border/60 rounded-lg p-4 hover:border-amber-500/30 hover:bg-amber-500/5 transition-all group">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 tracking-widest mb-2 inline-block">{g.flag}</span>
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
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />Four Novel Inventions
          </div>
          <h2 className="text-2xl font-bold mb-6">FAM-LX Patent Portfolio</h2>
        </ScrollReveal>

        <div className="space-y-4">
          {INVENTIONS.map((inv, i) => {
            const Icon = inv.icon;
            const ac: Record<string, string> = { amber: "border-amber-500/40 hover:border-amber-500/60 bg-amber-500/5 text-amber-400", volt: "border-[#d4ff00]/30 hover:border-[#d4ff00]/50 bg-[#d4ff00]/5 text-[#d4ff00]", rose: "border-rose-500/40 hover:border-rose-500/60 bg-rose-500/5 text-rose-400", cyan: "border-cyan-500/40 hover:border-cyan-500/60 bg-cyan-500/5 text-cyan-400" };
            return (
              <ScrollReveal key={inv.id} delay={i * 70} from="up">
                <button onClick={() => setModalInv(inv)} className={`w-full text-left border rounded-xl p-5 transition-all cursor-pointer group ${ac[inv.accent]}`}>
                  <div className="flex items-start gap-4">
                    <div className={`p-2 rounded-lg border ${ac[inv.accent]} shrink-0`}><Icon className="w-5 h-5" /></div>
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
            <span className="font-bold text-foreground">Guardian Posse IP Notice.</span>{" "}
            FAM-LX inventions GP-#532–#535 are in preparation for patent filing. All claims proprietary.
          </div>
        </ScrollReveal>
      </div>

      {modalInv && (
        <LandingModal open onClose={() => setModalInv(null)} title={modalInv.name} badge={`${modalInv.id} · ${modalInv.gp}`} accent={modalInv.accent}>
          <div className="space-y-5">
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-rose-400 mb-1">The Problem</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.problem}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-amber-400 mb-1">The Invention</div><p className="text-sm text-muted-foreground leading-relaxed">{modalInv.solution}</p></div>
            <div><div className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">Patent Claims</div>
              <ul className="space-y-2">{modalInv.claims.map(c => <li key={c} className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />{c}</li>)}</ul>
            </div>
            <div className="flex flex-wrap gap-2">{modalInv.standards.map(s => <span key={s} className="text-[13px] font-mono px-2 py-0.5 rounded bg-muted/30 text-muted-foreground border border-border/50">{s}</span>)}</div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground/60 pt-2 border-t border-border/30"><AlertTriangle className="w-3 h-3" />Guardian Posse IP — preparing for filing.</div>
          </div>
        </LandingModal>
      )}
    </div>
  );
}
