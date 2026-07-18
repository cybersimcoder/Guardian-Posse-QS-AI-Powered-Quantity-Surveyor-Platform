import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Network, Users, ArrowLeftRight, FileStack, ChevronRight,
  CheckCircle2, AlertTriangle, Play, RotateCcw, ShieldAlert,
} from "lucide-react";
import { PATENT_401, PATENT_402, PATENT_403, PATENT_404 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────
const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── Organizations in the demo ────────────────────────────────────────────────
const ORGS = [
  { id: "org-a", name: "Apex Defense Systems", role: "Prime Contractor", shortRole: "Prime" },
  { id: "org-b", name: "Vantage Analytics LLC", role: "Subcontractor", shortRole: "Sub" },
];
const PROGRAM = "DARPA Joint ISR-AI Program · JT-2026-047";
const SHARED_MODEL = "NousResearch/Hermes-3-Llama-3.1-8B-Q4_K_M";

interface OrgChain { name: string; gcertRoot: string; authRoot: string; bdrftScore: number; mfstRoot: string }
interface FedResult {
  orgChains:    OrgChain[];
  fgovReceipt:  string;
  peerReceipt:  string;
  syncReceipt?: string;
  xorgReceipt:  string;
  hasDrift:     boolean;
  driftOrgName: string;
  syncAck:      { org: string; delta: string; divergence: boolean }[];
  ms: number;
}

async function runFederated(injectDrift: boolean): Promise<FedResult> {
  const t0 = performance.now();
  const mfstRoot = await h("mfst:hermes3:gguf:q4_k_m:registry-verified");

  const orgChains: OrgChain[] = await Promise.all(ORGS.map(async (org, i) => {
    const gcertRoot = await h(`gcert:${org.id}:hermes3:period=jul2026`);
    const authRoot  = await h(`auth:${org.id}:chain=${gcertRoot}:mfst=${mfstRoot}`);
    // Inject drift only for org-b when flag is set
    const bdrftScore = injectDrift && i === 1 ? 0.14 : 0.038 + i * 0.003;
    return { name: org.name, gcertRoot, authRoot, bdrftScore, mfstRoot };
  }));

  const charterHash = await h("federation-charter:jt-2026-047:max-drift=0.10:audit-quarterly");
  const fgovReceipt = await h(`fgov:program=${PROGRAM}:a=${orgChains[0]!.gcertRoot}:b=${orgChains[1]!.gcertRoot}:mfst=${mfstRoot}:charter=${charterHash}`);

  // PEER-CR — equivalence assertion
  const aScore = orgChains[0]!.bdrftScore;
  const bScore = orgChains[1]!.bdrftScore;
  const equivalent = Math.abs(aScore - bScore) < 0.05;
  const peerReceipt = await h(`peer:a=${orgChains[0]!.authRoot}:b=${orgChains[1]!.authRoot}:equiv=${equivalent}:mfst=${mfstRoot}:fgov=${fgovReceipt}`);

  // SYNC-CR — if drift detected, propagate
  let syncReceipt: string | undefined;
  const syncAck: { org: string; delta: string; divergence: boolean }[] = [];
  if (injectDrift) {
    const driftSignal = await h(`bdrft:${ORGS[1]!.id}:score=0.14:threshold-exceeded`);
    syncReceipt = await h(`sync:signal=${driftSignal}:targets=${ORGS[0]!.id}:fgov=${fgovReceipt}`);
    // Org A responds with their own drift state
    const orgADelta = Math.abs(aScore - bScore).toFixed(3);
    const divergent = parseFloat(orgADelta) > 0.05;
    syncAck.push({ org: ORGS[0]!.name, delta: orgADelta, divergence: divergent });
  }

  // XORG-CR — joint audit receipt
  const longCrA = await h(`long-cr:${ORGS[0]!.id}:q2-2026`);
  const longCrB = await h(`long-cr:${ORGS[1]!.id}:q2-2026`);
  const xorgReceipt = await h(`xorg:fgov=${fgovReceipt}:long-a=${longCrA}:long-b=${longCrB}:temporal-gap=none:auditor=GP-JOINT-IG`);

  return {
    orgChains, fgovReceipt, peerReceipt, syncReceipt, xorgReceipt,
    hasDrift: injectDrift, driftOrgName: ORGS[1]!.name,
    syncAck, ms: Math.round(performance.now() - t0),
  };
}

// ─── Invention data ───────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    pcm: "PCM-CCLXXXVIII", id: "FGOV-CR", gp: "GP-#401", patent: PATENT_401,
    icon: Network, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Federated Governance Root",
    subtitle: "Multi-org chain root that binds independent governance chains into a verifiable federated posture for a joint program office",
    what: "Multi-organization AI deployments — DoD prime/sub contractors, coalition partners, enterprise subsidiaries — run the same model under separate governance chains. No existing framework defines a multi-org governance root. FGOV-CR binds N organization GCERT-CR roots (each independently valid) with their MLKG-CR org identities, the shared model MFST-CR, the federation charter hash (agreed governance policy, permitted divergence thresholds, audit schedule), and a single FGOV-CR root that a joint program office can verify in one receipt check. Any participating org's REVK-CR propagates a federation alert.",
    why: "A joint program office today must audit each contractor independently and manually reconcile the results. FGOV-CR gives them a single receipt that is valid only when all participating orgs are independently compliant and within federation charter thresholds.",
    claims: ["FGOV.1 — multi-org GCERT-CR binding with org identity refs", "FGOV.2 — shared model identity (MFST-CR) binding across federation", "FGOV.3 — federation charter hash (policy + divergence thresholds)", "FGOV.4 — REVK-CR alert propagation to all federation participants"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · DoD coalition AI policy", "NATO STANAG AI governance analogue · FedRAMP multi-agency ATO"],
  },
  {
    pcm: "PCM-CCLXXXIX", id: "PEER-CR", gp: "GP-#402", patent: PATENT_402,
    icon: ArrowLeftRight, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Peer Governance Receipt",
    subtitle: "Bilateral equivalence attestation — proves Org A's governance is equivalent to Org B's for a joint program, with two-party computation",
    what: "Within a federation, organizations need to bilaterally attest that their governance postures are equivalent — not just that each is independently compliant. PEER-CR is the bilateral equivalence receipt: Org A and Org B present their GCERT-CR roots; a jointly-computed PEER-CR binds both roots, the equivalence assertion (same MFST-CR, within-threshold BDRFT-CR delta, aligned ALGN-CR baseline), and both organizations' authorizing official signatures. Critical property: PEER-CR cannot be issued unilaterally — both parties must contribute. A program office can accept a single PEER-CR as evidence both orgs are equivalently governed.",
    why: "Independent compliance doesn't mean equivalent posture. Two orgs can each have valid GCERT-CRs while running at opposite ends of the permitted drift range. PEER-CR closes this with the equivalence assertion — the bilateral computation that neither party can fake.",
    claims: ["PEER.1 — bilateral root binding (Org A GCERT-CR + Org B GCERT-CR)", "PEER.2 — equivalence assertion (model/drift/alignment within charter thresholds)", "PEER.3 — two-party computation requirement (cannot be issued unilaterally)", "PEER.4 — joint program office acceptance (single PEER-CR covers both orgs)"],
    standards: ["EO 14110 §4.2 · DoD prime/sub AI governance", "NATO STANAG · FedRAMP multi-agency authorization"],
  },
  {
    pcm: "PCM-CCXC", id: "SYNC-CR", gp: "GP-#403", patent: PATENT_403,
    icon: Users, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Governance Sync Receipt",
    subtitle: "Federation drift propagation — when one org's BDRFT-CR fires, all federation members receive and acknowledge the signal with cryptographic provenance",
    what: "When one federation member's BDRFT-CR or ALGN-CR crosses a threshold, other members may exhibit the same drift because they share the same model or fine-tuning lineage. No mechanism exists for propagating AI governance drift signals across org boundaries with cryptographic provenance. SYNC-CR is the federation drift propagation receipt: the triggering member's BDRFT-CR root is bound into a SYNC-CR distributed to all peers. Each peer responds with their own current drift state and a divergence delta. Members with identical models but different drift deltas to the same signal identify a configuration divergence requiring PEER-CR re-attestation.",
    why: "A supply chain compromise or model update that affects one federation member likely affects all members running the same model. SYNC-CR propagates the governance signal — not just the alert — so every member can respond with a cryptographic acknowledgment that they received it, checked their own state, and either confirm alignment or flag divergence.",
    claims: ["SYNC.1 — drift signal propagation receipt (BDRFT-CR/ALGN-CR ref + federation target list)", "SYNC.2 — peer acknowledgment receipt (received signal + own drift state + divergence delta)", "SYNC.3 — configuration divergence detection (same signal, different delta)", "SYNC.4 — PEER-CR re-attestation trigger on divergence detection"],
    standards: ["EO 14110 §4.2 · DoD AI risk monitoring · NIST AI RMF Govern 6.2", "Coalition information sharing protocols"],
  },
  {
    pcm: "PCM-CCXCI", id: "XORG-CR", gp: "GP-#404", patent: PATENT_404,
    icon: FileStack, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Cross-Org Audit Receipt",
    subtitle: "Joint audit package — binds all orgs' LONG-CR archives into a single temporally-ordered, gap-verified machine-readable audit record",
    what: "A joint program IG audit requires evidence from all participating orgs' governance chains in one coherent package. Producing this manually requires each org to export receipts, a human to combine and correlate them, and the result is an unverified compilation. XORG-CR binds each org's LONG-CR roots into a joint audit archive with the FGOV-CR root as the federation anchor, a joint temporal ordering proof (receipts from all orgs sorted by timestamp with no gaps), and the joint auditor signature. Any LONG-CR absent from XORG-CR creates a verifiable gap — absence is not just noted, it is proven.",
    why: "The ability to prove absence — 'Org B has no LONG-CR for Q1 2026' — is as important as proving presence. XORG-CR makes both machine-verifiable in a single receipt that a DoD IG auditor can check in seconds.",
    claims: ["XORG.1 — multi-org LONG-CR binding with FGOV-CR anchor", "XORG.2 — joint temporal ordering proof (no-gap verification)", "XORG.3 — absence detection (missing LONG-CR creates verifiable gap)", "XORG.4 — joint auditor signature binding (MLKG-CR ref)"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · DoD IG joint audit procedures", "GAO AI audit framework · FedRAMP joint authorization"],
  },
];

// ─── Demo component ───────────────────────────────────────────────────────────
function FederatedDemo() {
  const [result, setResult] = useState<FedResult | null>(null);
  const [running, setRunning] = useState(false);
  const [injectDrift, setInjectDrift] = useState(false);

  const run = useCallback(async (drift: boolean) => {
    setRunning(true); setResult(null);
    setResult(await runFederated(drift));
    setRunning(false);
  }, []);

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[10px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">{PROGRAM}</span>
        </div>
        <div className="text-sm text-muted-foreground">Two-org federation running Hermes 3 for a joint DoD program</div>
      </div>

      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-3 items-center">
        <button onClick={() => setInjectDrift(false)}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${!injectDrift ? "text-primary border-primary/40 bg-primary/10" : "text-muted-foreground border-border/40 hover:border-border"}`}>
          Clean federation
        </button>
        <button onClick={() => setInjectDrift(true)}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${injectDrift ? "text-amber-300 border-amber-500/40 bg-amber-500/10" : "text-muted-foreground border-border/40 hover:border-border"}`}>
          Inject drift in subcontractor
        </button>
        <button onClick={() => run(injectDrift)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" /> {running ? "Computing…" : "Run federation"}
        </button>
      </div>

      {!result && !running && <div className="px-5 py-8 text-center text-sm text-muted-foreground">Press <span className="text-primary font-mono">Run federation</span> to generate the full multi-org governance chain.</div>}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building federated governance receipts…</div>}

      {result && (
        <div className="p-5 space-y-5">
          {/* Org chains */}
          <div className="grid sm:grid-cols-2 gap-3">
            {result.orgChains.map((oc, i) => {
              const driftHigh = oc.bdrftScore > 0.10;
              return (
                <div key={i} className={`rounded-lg border p-4 space-y-2 text-xs ${driftHigh ? "border-amber-500/30 bg-amber-500/5" : "border-border/30 bg-background/60"}`}>
                  <div className={`font-semibold ${driftHigh ? "text-amber-300" : "text-foreground/90"}`}>{oc.name}</div>
                  <div className="text-muted-foreground/50 text-[10px]">{ORGS[i]!.role}</div>
                  {[
                    ["GCERT-CR root", oc.gcertRoot],
                    ["AUTH-CR root",  oc.authRoot],
                    ["MFST-CR root",  oc.mfstRoot],
                    ["BDRFT score",   oc.bdrftScore.toFixed(3) + (driftHigh ? " ⚠ above threshold" : " ✓ within 0.10")],
                  ].map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <span className="text-muted-foreground/50 w-24 shrink-0">{k}</span>
                      <span className={`font-mono break-all ${typeof v === "string" && v.includes("⚠") ? "text-amber-300" : "text-foreground/70"}`}>{v}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* FGOV + PEER */}
          <div className="space-y-2">
            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs">
              <span className="text-muted-foreground/50">FGOV-CR: </span><span className="text-primary">{result.fgovReceipt}</span>
            </div>
            <div className={`rounded border px-4 py-3 font-mono text-xs ${result.hasDrift ? "border-amber-500/20 bg-amber-500/5" : "border-violet-500/20 bg-violet-500/5"}`}>
              <span className="text-muted-foreground/50">PEER-CR </span>
              <span className={result.hasDrift ? "text-amber-300" : "text-violet-300"}>
                ({result.hasDrift ? "DIVERGENT — re-attestation required" : "EQUIVALENT ✓"}):
              </span>{" "}
              <span className="text-foreground/70">{result.peerReceipt}</span>
            </div>
          </div>

          {/* SYNC-CR if drift */}
          {result.syncReceipt && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-sm font-semibold text-amber-300">SYNC-CR propagated — {result.driftOrgName} BDRFT-CR threshold exceeded</span>
              </div>
              <div className="rounded border border-amber-500/20 bg-background/40 px-4 py-3 font-mono text-xs">
                <span className="text-muted-foreground/50">SYNC-CR: </span><span className="text-amber-300">{result.syncReceipt}</span>
              </div>
              {result.syncAck.map(ack => (
                <div key={ack.org} className={`rounded border p-3 text-xs space-y-1 ${ack.divergence ? "border-red-500/20 bg-red-500/5" : "border-green-500/20 bg-green-500/5"}`}>
                  <div className={`font-semibold ${ack.divergence ? "text-red-400" : "text-green-400"}`}>
                    {ack.org} acknowledgment: drift delta Δ{ack.delta} — {ack.divergence ? "DIVERGENT — PEER-CR re-attestation triggered" : "ALIGNED — within charter threshold"}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* XORG */}
          <div className="rounded border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 font-mono text-xs">
            <span className="text-muted-foreground/50">XORG-CR (joint audit): </span><span className="text-cyan-300">{result.xorgReceipt}</span>
            <div className="text-muted-foreground/40 mt-1 text-[10px]">Both orgs' LONG-CR Q2-2026 bound · temporal gap = none · joint auditor signed</div>
          </div>

          <div className="text-[10px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · Web Crypto HMAC-SHA-256</div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function NucleusFederatedGov() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <PageMeta
        title="FAM-FG Federated Governance"
        description="Cryptographic federation of independent AI governance chains into a jointly-verifiable posture. FGOV-CR, PEER-CR, SYNC-CR, XORG-CR. Guardian Posse GP-#401–#404."
        path="/nucleus-federated-gov"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">

        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-FG", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[10px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[10px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#401–#404 · PREPARING</span>
            <span className="text-[10px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXXXVIII–CCXCI</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">Federated Governance</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            Joint programs, prime/sub contracting structures, and coalition AI deployments require multi-organization governance. FAM-FG defines the cryptographic primitives for federating independent governance chains into a jointly-verifiable posture — one receipt for the program office, bilateral equivalence attestation, cross-boundary drift propagation, and a machine-readable joint audit archive.
          </p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6 text-sm text-muted-foreground">
            <span className="text-primary font-semibold">The joint program audit gap:</span> A DARPA program office with two AI contractors today gets two separate compliance reports, reconciled manually. Neither report proves the orgs are running equivalent governance — just that each passed its own audit. FGOV-CR + PEER-CR gives the program office a single cryptographic receipt that covers both.
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-deployment-auth" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              ← Deployment Auth
            </Link>
            <Link href="/nucleus-zk-proofs" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Zero-Knowledge Proofs →
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-cyan-300 border border-cyan-500/30 rounded px-3 py-1.5 hover:bg-cyan-500/10 transition-colors">
              Federation Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
          <div>
            <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
            <div className="space-y-3">
              {INVENTIONS.map((inv, i) => {
                const Icon = inv.icon; const open = openIdx === i;
                return (
                  <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                    <button onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                      <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}><Icon className={`w-4 h-4 ${inv.color}`} /></div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                          <span className={`text-[10px] font-mono ${inv.color}`}>{inv.id}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">{inv.gp}</span>
                          <span className="text-[10px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">{inv.gp} · {inv.patent.stage.toUpperCase()}</span>
                        </div>
                        <div className="font-semibold">{inv.title}</div>
                        <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                      </div>
                      <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                    </button>
                    {open && (
                      <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                        <p className="text-sm text-muted-foreground">{inv.what}</p>
                        <p className="text-sm text-muted-foreground italic">{inv.why}</p>
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div className="space-y-1">{inv.claims.map(c => <div key={c} className="text-xs font-mono text-foreground/80 flex gap-2"><span className={inv.color}>·</span>{c}</div>)}</div>
                          <div className="space-y-1">{inv.standards.map(s => <div key={s} className="text-xs text-muted-foreground flex gap-2"><span className={inv.color}>·</span>{s}</div>)}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
          <div>
            <h2 className="text-xl font-bold mb-2">Live Federated Governance Demo</h2>
            <p className="text-sm text-muted-foreground mb-5">
              Two organizations (prime contractor + subcontractor) running Hermes 3 for a joint DoD ISR program. Run clean to see the full federation chain. Inject drift to trigger SYNC-CR propagation and PEER-CR divergence detection.
            </p>
            <FederatedDemo />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
          <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-FG · Patent Summary</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {INVENTIONS.map(inv => (
                <div key={inv.id} className="flex items-center gap-3">
                  <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                  <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                  <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
              Next free: <span className="font-mono text-primary/70">GP-#405 · PCM-CCXCII</span> (FAM-ZK Zero-Knowledge Governance Proofs)
            </div>
          </div>
        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-deployment-auth" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Deployment Auth</Link>
          <Link href="/nucleus-zk-proofs" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Zero-Knowledge Proofs →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Federated Governance — Joint Program Brief"
        badge="FAM-FG · GP-#401–#404 · PREPARING"
        accent="cyan"
      >
        <p>FAM-FG closes the multi-organization AI governance gap: today's joint programs produce two separate compliance reports, reconciled manually, with no cryptographic proof that the orgs are running equivalent governance.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-cyan-300 uppercase tracking-wider mb-2">Four novel receipts</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-cyan-300">FGOV-CR</span> — Joint federation receipt covering all orgs, issued to the program office as a single cryptographic artifact</div>
              <div><span className="font-mono text-cyan-300">PEER-CR</span> — Bilateral equivalence attestation proving both orgs are within the same charter governance constraints</div>
              <div><span className="font-mono text-cyan-300">SYNC-CR</span> — Cross-boundary drift propagation; when one org exceeds threshold, all partners receive a cryptographically-bound notification</div>
              <div><span className="font-mono text-cyan-300">XORG-CR</span> — Joint audit archive receipt; re-derivable by the program office auditor without access to either org's internal chain</div>
            </div>
          </div>
          <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-1">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Target deployments</div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div>· DARPA program offices with prime + subcontractor AI deployments</div>
              <div>· DoD acquisition programs requiring multi-org governance equivalence proof</div>
              <div>· Coalition AI deployments across national and organizational boundaries</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: CMMC multi-org governance · EU AI Act Art. 28 operator chain · NIST AI RMF GOVERN 6.2</div>
        </div>
      </LandingModal>
    </div>
  );
}
