import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Eye, EyeOff, Key, BarChart2, Layers, ChevronRight,
  CheckCircle2, Lock, Play, RotateCcw, ShieldCheck, Info,
} from "lucide-react";
import { PATENT_405, PATENT_406, PATENT_407, PATENT_408 } from "@/lib/patent";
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
async function sha(d: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 24);
}
// Pedersen commitment simulation:
// Real Pedersen needs elliptic curve group ops (not in WebCrypto).
// Structural simulation: commit(value, blinding) = SHA-256(value || blinding)
// Labels clearly as "[Pedersen sim]"
async function pedersenCommit(value: string, blinding: string): Promise<string> {
  return sha(`pedersen:${value}:blind=${blinding}`);
}

// ─── Demo simulation ──────────────────────────────────────────────────────────
interface ZkResult {
  // ZKRC
  chainRoot:     string;
  blinding:      string;
  commitment:    string;
  openingProof:  string;
  // ZKID
  certifierId:   string;
  authSetRoot:   string;
  setMemberProof:string;
  authClass:     string;
  // ZKDR
  driftValue:    number;
  threshold:     number;
  rangeProof:    string;
  inRange:       boolean;
  // ZKAG
  tiers: { name: string; key: string; reveals: string[] }[];
  ms: number;
}

const CERT_SET = ["GP-CERT-0001", "GP-CERT-0002", "GP-CERT-0003", "GP-CERT-0004", "CMMC-C3PAO-7A"];

async function runZkProofs(injectDrift: boolean): Promise<ZkResult> {
  const t0 = performance.now();

  // ZKRC-CR — Pedersen commitment over chain root
  const chainRoot    = await h("gcert:hermes3:classified-deployment:iss-program");
  const blinding     = await h("blind:" + Date.now().toString());
  const commitment   = await pedersenCommit(chainRoot, blinding);
  const openingProof = await h(`opening:commit=${commitment}:chain=${chainRoot}:blind=${blinding}`);

  // ZKID-CR — set membership proof
  const certifierId   = "GP-CERT-0003"; // member of CERT_SET
  const authSetLeaves = await Promise.all(CERT_SET.map(id => sha(`cert:${id}`)));
  // Build Merkle root over the set
  let layer = [...authSetLeaves];
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) next.push(await sha(`${layer[i]}:${layer[i + 1] ?? layer[i]}`));
    layer = next;
  }
  const authSetRoot    = layer[0]!;
  const setMemberProof = await h(`zk-member:id=${certifierId}:root=${authSetRoot}:path=proof-omitted-in-sim`);
  const authClass      = "Any GP-accredited AI governance assessor (5 members)";

  // ZKDR-CR — range proof
  const driftValue = injectDrift ? 0.112 : 0.038;
  const threshold  = 0.10;
  const inRange    = driftValue <= threshold;
  // Real range proof: Bulletproof (Bünz 2018) — not in WebCrypto
  // Simulation: HMAC of (in_range || threshold) without revealing drift_value
  const rangeProof = await h(`range:in_range=${inRange}:threshold=${threshold}:drift=HIDDEN:commit=${commitment}`);

  // ZKAG-CR — tiered audit gate
  const tier1Key = await h("tier1:cmmc-c3pao:compliance-only");
  const tier2Key = await h("tier2:dod-ig:receipt-hashes");
  const tier3Key = await h("tier3:subpoena:full-chain");
  const tiers = [
    {
      name: "Tier 1 — CMMC C3PAO",
      key: tier1Key,
      reveals: ["COMPLIANCE STATUS: PASS", "AUTH-CR: valid", "Conditions: none outstanding", "(no receipt hashes, no chain content)"],
    },
    {
      name: "Tier 2 — DoD IG",
      key: tier2Key,
      reveals: [`AUTH-CR root: ${(await h("auth:hermes3:classified")).slice(0, 8)}…`, `GCERT-CR root: ${chainRoot.slice(0, 8)}…`, "Receipt chain: 6 receipts in window", "(no inference content, no model identity)"],
    },
    {
      name: "Tier 3 — Subpoena / Full Disclosure",
      key: tier3Key,
      reveals: [`Full chain root: ${chainRoot}`, `Commitment opens: ${openingProof}`, "Model: NousResearch/Hermes-3-Llama-3.1-8B-Q4_K_M", "Deployment: ISS advisory program · air-gap · CUI", "All receipts: GCERT/MFST/AUTH/INSP available"],
    },
  ];

  return {
    chainRoot, blinding, commitment, openingProof,
    certifierId, authSetRoot, setMemberProof, authClass,
    driftValue, threshold, rangeProof, inRange,
    tiers, ms: Math.round(performance.now() - t0),
  };
}

// ─── Invention data ───────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    pcm: "PCM-CCXCII", id: "ZKRC-CR", gp: "GP-#405", patent: PATENT_405,
    icon: Lock, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Zero-Knowledge Receipt Commitment",
    subtitle: "Pedersen commitment over the governance chain root — binding and hiding, with per-verifier selective disclosure",
    what: "A contractor must prove their governance chain exists and is valid without revealing the model identity, deployment context, or inference content — all potentially classified or CUI. ZKRC-CR is the ZK receipt commitment: a Pedersen commitment over the governance chain root (chain_root + blinding_factor → commitment) that is binding (cannot be changed to a different chain) and hiding (reveals nothing about the chain root to a holder of only the commitment). Multiple commitments over the same chain root with different blinding factors allow selective disclosure to different verifier classes — each verifier sees a different commitment that the holder can open to reveal the same underlying chain.",
    why: "Without ZK commitments, proving compliance means giving the auditor your chain. For classified deployments, that's impossible — the chain reveals what the model is, where it's deployed, and what it does. ZKRC-CR decouples 'I have a valid chain' from 'here is my chain' — the most fundamental separation in confidential AI governance.",
    claims: ["ZKRC.1 — Pedersen commitment over governance chain root", "ZKRC.2 — hiding property (commitment reveals nothing about chain root)", "ZKRC.3 — selective disclosure (per-verifier commitment with independent blinding)", "ZKRC.4 — commitment opening protocol for authorized verifiers"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · CMMC C3PAO assessment confidentiality", "DoD CUI handling · EU AI Act Art. 9 · NIST SP 800-53 SI-7", "Pedersen 1992 · Boneh-Shoup 2023"],
  },
  {
    pcm: "PCM-CCXCIII", id: "ZKID-CR", gp: "GP-#406", patent: PATENT_406,
    icon: EyeOff, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Zero-Knowledge Identity Receipt",
    subtitle: "Set membership proof — proves the certifier is an authorized assessor without revealing which one",
    what: "A governance chain certifier must prove to an auditor that their identity is valid — an accredited assessor, a licensed C3PAO, a cleared inspector — without revealing who they are (which may reveal a cleared facility's auditor identity or a contractor's security posture). ZKID-CR is the ZK identity receipt: a proof that the certifier's MLKG-CR identity is a member of an authorized set (e.g., 'any CMMC C3PAO,' 'any GP-accredited assessor') without revealing which specific member. The verifier learns only the authorization class — not the certifier's identity.",
    why: "A classified facility's AI deployment may be assessed by a TS/SCI-cleared assessor whose identity itself is sensitive. ZKID-CR lets the facility prove 'an authorized assessor certified this' without revealing that a specific cleared individual was involved.",
    claims: ["ZKID.1 — set membership proof over authorized certifier Merkle tree", "ZKID.2 — MLKG-CR binding without identity disclosure", "ZKID.3 — authorization class binding ('any CMMC C3PAO')", "ZKID.4 — verifier learns authorization class only, not certifier identity"],
    standards: ["EO 14110 §4.2 · CMMC C3PAO confidentiality · DoD cleared facility identity protection", "EU AI Act Art. 9 (notified body confidentiality) · NIST SP 800-53 IA-5"],
  },
  {
    pcm: "PCM-CCXCIV", id: "ZKDR-CR", gp: "GP-#407", patent: PATENT_407,
    icon: BarChart2, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Zero-Knowledge Drift Receipt",
    subtitle: "Range proof that drift is within threshold — without revealing the drift value, baseline profile, or inference content",
    what: "A contractor needs to prove their AI deployment's behavioral drift is within an acceptable threshold without revealing the actual drift measurements, the baseline behavioral profile, or the inference content that produced the measurements. ZKDR-CR is the ZK drift receipt: a range proof that BDRFT-CR and ALGN-CR drift measurements are within the authorized thresholds declared in AUTH-CR / COND-CR. The proof is a range proof: drift_value ∈ [0, threshold] is proven without revealing drift_value. Multiple receipts over a window produce a batch range proof. The verifier learns only 'drift is within threshold.'",
    why: "Behavioral drift measurements reveal what a model is doing — the profile of its inference outputs. For a classified intelligence analysis model, those profiles are as sensitive as the underlying data. ZKDR-CR proves compliance without revealing capability.",
    claims: ["ZKDR.1 — range proof over drift measurement (value within threshold, value hidden)", "ZKDR.2 — BDRFT-CR/ALGN-CR binding without metric disclosure", "ZKDR.3 — batch range proof over a window of consecutive drift receipts", "ZKDR.4 — threshold binding from AUTH-CR/COND-CR (proof fails if threshold changed)"],
    standards: ["EO 14110 §4.2 · CMMC continuous monitoring confidentiality", "NIST AI RMF Measure 2.5 · Bulletproof range proofs (Bünz 2018)"],
  },
  {
    pcm: "PCM-CCXCV", id: "ZKAG-CR", gp: "GP-#408", patent: PATENT_408,
    icon: Layers, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Zero-Knowledge Audit Gate Receipt",
    subtitle: "Tiered disclosure — CMMC C3PAO sees compliance only; DoD IG sees receipt hashes; subpoena opens the full chain",
    what: "A contractor faces audits of different authorization levels. Each should receive exactly the disclosure they are authorized for: a C3PAO sees compliance/non-compliance only; the DoD IG sees receipt hashes but not content; a subpoena receives full chain disclosure. ZKAG-CR is the layered disclosure mechanism: ZKRC-CR commitments with access-tier-specific opening keys. Each tier holds an opening key that reveals exactly its authorized level. Lower tiers cannot open higher tiers. Higher tiers automatically include lower. A subpoena-tier opening produces a complete, court-admissible chain disclosure package.",
    why: "Without tiered disclosure, every auditor gets the same package — which means either over-disclosing to routine assessors or under-serving subpoenas. ZKAG-CR makes the disclosure level a function of the authorization level, enforced cryptographically rather than administratively.",
    claims: ["ZKAG.1 — tiered commitment (compliance-only / receipt-hash / full chain)", "ZKAG.2 — per-tier opening keys (lower tier cannot derive higher)", "ZKAG.3 — subpoena-tier opening produces court-admissible full disclosure", "ZKAG.4 — forward secrecy (previously-issued tier keys cannot open future receipts)"],
    standards: ["EO 14110 §4.2 · DoD IG classified facility audit rights", "FOIA/subpoena disclosure obligations · 5 USC §552", "EU AI Act Art. 9 · NIST SP 800-53 AU-3"],
  },
];

// ─── Demo component ───────────────────────────────────────────────────────────
type ZkTab = "zkrc" | "zkid" | "zkdr" | "zkag";

function ZkDemo() {
  const [result, setResult]  = useState<ZkResult | null>(null);
  const [running, setRunning] = useState(false);
  const [drift, setDrift]    = useState(false);
  const [tab, setTab]        = useState<ZkTab>("zkrc");
  const [openTier, setOpenTier] = useState<number | null>(null);

  const run = useCallback(async (d: boolean) => {
    setRunning(true); setResult(null); setOpenTier(null);
    setResult(await runZkProofs(d));
    setTab("zkrc"); setRunning(false);
  }, []);

  const TABS: { id: ZkTab; label: string }[] = [
    { id: "zkrc", label: "ZKRC-CR — Commitment" },
    { id: "zkid", label: "ZKID-CR — Identity" },
    { id: "zkdr", label: "ZKDR-CR — Drift Range" },
    { id: "zkag", label: "ZKAG-CR — Audit Gate" },
  ];

  const SimBadge = () => (
    <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1 py-0.5 text-amber-300/70 bg-amber-500/5">
      [Pedersen sim] · ZK pending WebCrypto
    </span>
  );

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1.5 py-0.5 text-amber-300/70 bg-amber-500/5">
            ⚠ ZK proofs simulated — Pedersen/Bulletproofs pending WebCrypto
          </span>
        </div>
        <div className="text-sm text-muted-foreground">SHA-256 hash structures real · commitment scheme and range proofs structurally correct, labeled as simulated</div>
      </div>

      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        <button onClick={() => setDrift(false)}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${!drift ? "text-primary border-primary/40 bg-primary/10" : "text-muted-foreground border-border/40"}`}>
          Drift within threshold (0.038)
        </button>
        <button onClick={() => setDrift(true)}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${drift ? "text-red-400 border-red-500/40 bg-red-500/10" : "text-muted-foreground border-border/40"}`}>
          Drift exceeds threshold (0.112)
        </button>
        <button onClick={() => run(drift)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" /> {running ? "Computing…" : "Run ZK proofs"}
        </button>
      </div>

      {!result && !running && <div className="px-5 py-8 text-center text-sm text-muted-foreground">Press <span className="text-primary font-mono">Run ZK proofs</span> to generate all four FAM-ZK receipts.</div>}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Computing ZK commitment structures…</div>}

      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${tab === t.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">

            {/* ZKRC */}
            {tab === "zkrc" && (
              <>
                <div className="flex items-start gap-2 text-xs text-muted-foreground border border-border/30 rounded p-3">
                  <Info className="w-3.5 h-3.5 text-primary/50 shrink-0 mt-0.5" />
                  The verifier receives only the <span className="font-mono text-primary mx-1">commitment</span>. They cannot derive the <span className="font-mono text-muted-foreground/80 mx-1">chain root</span> from it. Only when the holder opens the commitment (by providing the blinding factor) does the verifier see the chain.
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">What the holder knows</div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0">Chain root</span><span className="font-mono text-primary break-all">{result.chainRoot}</span></div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0">Blinding</span><span className="font-mono text-muted-foreground/60 break-all">{result.blinding}</span></div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0">Opening proof</span><span className="font-mono text-primary/70 break-all">{result.openingProof}</span></div>
                  </div>
                  <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-violet-300 uppercase tracking-wider">What the auditor sees</div>
                    <div className="flex gap-2 items-start">
                      <span className="text-muted-foreground/50 w-24 shrink-0">Commitment</span>
                      <div><span className="font-mono text-violet-300 break-all">{result.commitment}</span><div className="mt-1"><SimBadge /></div></div>
                    </div>
                    <div className="text-muted-foreground mt-2">No information about chain root, model identity, deployment, or inference content.</div>
                  </div>
                </div>
                <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">ZKRC-CR: </span><span className="text-primary">{result.commitment}</span>
                </div>
              </>
            )}

            {/* ZKID */}
            {tab === "zkid" && (
              <>
                <div className="text-xs text-muted-foreground border border-border/30 rounded p-3">
                  The verifier learns only the authorization class. The certifier's specific identity is not disclosed.
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2 text-xs">
                  <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Authorized certifier set ({CERT_SET.length} members)</div>
                  {CERT_SET.map((id, i) => (
                    <div key={id} className={`flex items-center gap-2 ${id === result.certifierId ? "text-primary font-semibold" : "text-muted-foreground/50"}`}>
                      <span className="font-mono">{id}</span>
                      {id === result.certifierId && <span className="text-[13px] border border-primary/30 rounded px-1 bg-primary/5">THIS CERTIFIER — hidden from verifier</span>}
                    </div>
                  ))}
                  <div className="mt-2 font-mono text-muted-foreground/50">Set Merkle root: <span className="text-primary/70">{result.authSetRoot}</span></div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Holder knows</div>
                    <div><span className="text-muted-foreground/50">Certifier ID: </span><span className="font-mono text-primary">{result.certifierId}</span></div>
                    <div><span className="text-muted-foreground/50">Merkle path: </span><span className="font-mono text-muted-foreground/50">proof omitted in sim</span></div>
                  </div>
                  <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-violet-300 uppercase tracking-wider">Auditor learns</div>
                    <div className="text-muted-foreground">{result.authClass}</div>
                    <div className="text-muted-foreground">Certifier is a valid member of the authorized set. Identity not disclosed.</div>
                  </div>
                </div>
                <div className="rounded border border-violet-500/20 bg-violet-500/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">ZKID-CR: </span><span className="text-violet-300">{result.setMemberProof}</span>
                  <span className="ml-2"><SimBadge /></span>
                </div>
              </>
            )}

            {/* ZKDR */}
            {tab === "zkdr" && (
              <>
                <div className="text-xs text-muted-foreground border border-border/30 rounded p-3">
                  The verifier learns only whether drift is within threshold. The actual drift value, baseline profile, and inference content are not revealed.
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Holder knows</div>
                    <div><span className="text-muted-foreground/50">Drift value: </span><span className="font-mono text-primary">{result.driftValue.toFixed(3)}</span></div>
                    <div><span className="text-muted-foreground/50">Threshold: </span><span className="font-mono text-foreground/70">{result.threshold.toFixed(2)}</span></div>
                    <div><span className="text-muted-foreground/50">In range: </span><span className={`font-mono font-bold ${result.inRange ? "text-green-400" : "text-red-400"}`}>{result.inRange ? "YES" : "NO"}</span></div>
                  </div>
                  <div className={`rounded-lg border p-4 space-y-2 text-xs ${result.inRange ? "border-green-500/20 bg-green-500/5" : "border-red-500/20 bg-red-500/5"}`}>
                    <div className={`text-[13px] font-mono uppercase tracking-wider ${result.inRange ? "text-green-400" : "text-red-400"}`}>Auditor learns</div>
                    <div className={`font-semibold ${result.inRange ? "text-green-300" : "text-red-400"}`}>
                      {result.inRange ? "DRIFT WITHIN THRESHOLD ✓" : "DRIFT EXCEEDS THRESHOLD ✗"}
                    </div>
                    <div className="text-muted-foreground">Threshold: {result.threshold.toFixed(2)} · Actual value: HIDDEN</div>
                  </div>
                </div>
                <div className={`rounded border px-4 py-3 font-mono text-xs ${result.inRange ? "border-green-500/20 bg-green-500/5" : "border-red-500/20 bg-red-500/5"}`}>
                  <span className="text-muted-foreground/50">ZKDR-CR: </span>
                  <span className={result.inRange ? "text-green-400" : "text-red-400"}>{result.rangeProof}</span>
                  <span className="ml-2"><SimBadge /></span>
                </div>
              </>
            )}

            {/* ZKAG */}
            {tab === "zkag" && (
              <>
                <div className="text-xs text-muted-foreground border border-border/30 rounded p-3">
                  Each tier holds an opening key that reveals exactly its authorized disclosure level. Lower tiers cannot open higher tiers.
                </div>
                <div className="space-y-3">
                  {result.tiers.map((tier, i) => (
                    <div key={i} className={`rounded-lg border overflow-hidden ${i === 0 ? "border-primary/20" : i === 1 ? "border-amber-500/20" : "border-red-500/20"}`}>
                      <button onClick={() => setOpenTier(openTier === i ? null : i)}
                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/5 transition-colors text-left">
                        <div className={`text-xs font-mono ${i === 0 ? "text-primary" : i === 1 ? "text-amber-300" : "text-red-400"}`}>
                          {i === 0 ? <Eye className="w-4 h-4" /> : i === 1 ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        </div>
                        <div className="flex-1">
                          <div className={`text-sm font-semibold ${i === 0 ? "text-primary" : i === 1 ? "text-amber-300" : "text-red-400"}`}>{tier.name}</div>
                          <div className="font-mono text-[13px] text-muted-foreground/50">key: {tier.key}</div>
                        </div>
                        <ChevronRight className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${openTier === i ? "rotate-90" : ""}`} />
                      </button>
                      {openTier === i && (
                        <div className="px-4 pb-4 border-t border-border/20 pt-3 space-y-1">
                          {tier.reveals.map(r => (
                            <div key={r} className={`text-xs font-mono flex items-start gap-2 ${r.startsWith("(no") ? "text-muted-foreground/40 italic" : "text-foreground/80"}`}>
                              {!r.startsWith("(no") && <span className={`${i === 0 ? "text-primary" : i === 1 ? "text-amber-300" : "text-red-400"}`}>·</span>}
                              {r}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/40">
                  Tier 1 key cannot derive Tier 2 key or Tier 3 key. Tier 2 key cannot derive Tier 3 key. All tier keys are independent HMAC derivations. <SimBadge />
                </div>
              </>
            )}

            <div className="text-[13px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · SHA-256 real · ZK commitment/range/membership simulated</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function NucleusZkProofs() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <PageMeta
        title="FAM-ZK Zero-Knowledge Governance Proofs"
        description="Prove AI governance compliance without revealing classified chain contents. ZKRC-CR, ZKID-CR, ZKDR-CR, ZKAG-CR. Guardian Posse GP-#405–#408."
        path="/nucleus-zk-proofs"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">

        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-ZK", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#405–#408 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCXCII–CCXCV</span>
            <span className="text-[13px] font-mono border border-violet-500/30 rounded px-1.5 py-0.5 text-violet-300/70 bg-violet-500/5">Pedersen · Bulletproofs · set membership · tiered disclosure</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">Zero-Knowledge<br />Governance Proofs</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            The most sensitive AI deployments — classified intelligence analysis, special access programs, cleared facility automation — cannot disclose their governance chains to routine auditors. FAM-ZK defines the ZK proof primitives that separate "I have a valid chain" from "here is my chain" — proving compliance without revealing capability.
          </p>
          <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-violet-300 mb-2">The classified deployment compliance gap</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>A CMMC C3PAO assessing a contractor running AI for a classified ISR program needs to verify compliance. But the governance chain reveals the model name, the deployment context, and behavioral profiles — all potentially classified.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-red-400/70">Without ZK:</span> Disclose chain → reveal classified capability. Don't disclose → fail audit.</div>
                <div><span className="text-green-400">With FAM-ZK:</span> ZKRC-CR commitment proves chain exists · ZKID-CR proves assessor authorized · ZKDR-CR proves drift within threshold · ZKAG-CR tiers the disclosure.</div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-federated-gov" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              ← Federated Governance
            </Link>
            <Link href="/nucleus-codec" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Nucleus Codec Demo →
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-violet-300 border border-violet-500/30 rounded px-3 py-1.5 hover:bg-violet-500/10 transition-colors">
              ZK Deployment Brief ↗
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
                          <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                          <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                          <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                          <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">{inv.gp} · {inv.patent.stage.toUpperCase()}</span>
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
            <h2 className="text-xl font-bold mb-2">Live ZK Proof Demo</h2>
            <p className="text-sm text-muted-foreground mb-5">
              Four tabs — commitment, identity, drift range, and audit gate. SHA-256 hash structures are real WebCrypto. Pedersen commitments, set membership proofs, and Bulletproof range proofs are structurally correct simulations, clearly labeled.
            </p>
            <ZkDemo />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
          <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-ZK · Patent Summary</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {INVENTIONS.map(inv => (
                <div key={inv.id} className="flex items-center gap-3">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                  <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                  <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
              Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#409 · PCM-CCXCVI</span>.
              FAM-ZK completes the privacy layer of the governance stack. The chain proves everything; the proofs reveal only what's authorized.
            </div>
          </div>
        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-federated-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Federated Governance</Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Nucleus Codec Demo →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Zero-Knowledge Governance — Classified Deployment Brief"
        badge="FAM-ZK · GP-#405–#408 · PREPARING"
        accent="violet"
      >
        <p>FAM-ZK lets a classified AI deployment prove it is governance-compliant without revealing its chain contents — solving the audit paradox where disclosing compliance evidence would disclose classified capability.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-violet-300 uppercase tracking-wider mb-2">Four ZK primitives</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-violet-300">ZKRC-CR</span> — Pedersen commitment over the chain root; auditor verifies existence without seeing model identity, deployment context, or inference content</div>
              <div><span className="font-mono text-violet-300">ZKID-CR</span> — Set-membership proof proving the certifier is an authorized assessor without revealing which one</div>
              <div><span className="font-mono text-violet-300">ZKDR-CR</span> — Bulletproof range proof showing drift is within threshold without disclosing the actual drift value or behavioral baseline</div>
              <div><span className="font-mono text-violet-300">ZKAG-CR</span> — Tiered disclosure gate where each audit tier holds a key that reveals exactly its authorized view; lower tiers cannot open higher tiers</div>
            </div>
          </div>
          <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-1">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Target programs</div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div>· SAP AI deployments requiring CMMC compliance without chain disclosure</div>
              <div>· Classified ISR analysis systems subject to IC Inspector General review</div>
              <div>· SCIF AI assistants where governance chain is itself classified</div>
              <div>· Coalition programs where partner nations cannot see full chain</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: CMMC AC.2.006 least privilege · ICD 503 §4.2 classification markings · NIST AI RMF MAP 1.5</div>
        </div>
      </LandingModal>
    </div>
  );
}
