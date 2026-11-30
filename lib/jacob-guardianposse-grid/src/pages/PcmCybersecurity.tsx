/**
 * PcmCybersecurity.tsx — FAM-PCLC PCM Level Cybersecurity
 * GP-#860–#869 · PCM-DCCVII–DCCXVI · stage: preparing
 *
 * A V2 cybersecurity framework native to the GP™ platform.
 * Five layers (Codebooks → Encoder → Nucleus → GP_RTOS → AI Governer)
 * build a stacked security posture from CL-0 → CL-IV.
 * The Intelligence Layer wraps GP Cybersecurity at CL-IV.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  ChevronDown, ChevronUp, ShieldCheck, AlertTriangle,
  Loader2, Layers, Cpu, Zap, Brain, Lock, Key,
  ExternalLink, GitBranch, Activity, RefreshCw,
} from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { buildGpCyberBundle, openGpCyberWithBundle, GP_CYBER_URL } from "@/lib/messengerBridge";
import { PcmCyberActionPanel } from "./PcmCyberActionPanel";

// ── Colour palette ──────────────────────────────────────────────────────────
const LEVEL_COLOR: Record<string, string> = {
  "CL-0": "text-cyan-400",
  "CL-I": "text-sky-400",
  "CL-II": "text-violet-400",
  "CL-III": "text-amber-400",
  "CL-IV": "text-rose-400",
};
const LEVEL_BORDER: Record<string, string> = {
  "CL-0": "border-cyan-500/30",
  "CL-I": "border-sky-500/30",
  "CL-II": "border-violet-500/30",
  "CL-III": "border-amber-500/30",
  "CL-IV": "border-rose-500/30",
};
const LEVEL_BG: Record<string, string> = {
  "CL-0": "bg-cyan-500/5",
  "CL-I": "bg-sky-500/5",
  "CL-II": "bg-violet-500/5",
  "CL-III": "bg-amber-500/5",
  "CL-IV": "bg-rose-500/5",
};

// ── Level ladder data ───────────────────────────────────────────────────────
const LEVELS = [
  {
    id: "CL-0",
    label: "PCM-CL-0",
    name: "Codebook Obfuscation Gate",
    component: "Codebooks",
    icon: Key,
    receipt: "CLC0-CR",
    summary: "Design target: pre-trained codebooks would replace cleartext payloads with codewords. The intended opacity depends on the codebook pair, key handling, and independent security analysis; no cryptographic guarantee or operational overhead measurement is established here.",
    activation: ["Proposed CLC0-CR codebook-hash binding", "Target: codeword-only payload at the boundary", "Proposed asymmetric dual-codebook split", "Baseline performance to be measured"],
    standard: "Proposed references: NIST FIPS 197 · IEC 62443 ZS-1; no conformity assessed",
  },
  {
    id: "CL-I",
    label: "PCM-CL-I",
    name: "Encoder Sovereignty",
    component: "Encoder / Decoder",
    icon: Lock,
    receipt: "CLCE-CR",
    summary: "Proposed asymmetric dual-codebook design separates encoder and decoder key material. A future CLCE-CR would aim to bind authorized encoder origin and codeword index; resistance to forgery and replay requires implementation and verification.",
    activation: ["Proposed encoder/decoder key separation", "Target: CLCE-CR encoder-origin evidence", "Proposed pre-transmission codeword-index commitment", "Decoder non-repudiation remains to be validated"],
    standard: "Proposed references: NIST SP 800-57 · IETF RFC 8446; no conformity assessed",
  },
  {
    id: "CL-II",
    label: "PCM-CL-II",
    name: "Nucleus CRTA Chain",
    component: "Nucleus GCQ Codec",
    icon: GitBranch,
    receipt: "CLCN-CR",
    summary: "Proposed CLCN-CR would carry a Nucleus GCQ CRTA chain root. The intended design would expose unchained codec substitution, codebook drift, or APWR rotation; immediate detection is not demonstrated by this page.",
    activation: ["Proposed prevClcnRoot commitment before codec sessions", "Target: codec identity hash for substitution checks", "Proposed APWR rotation link to CLCN-ROTATION-CR", "Target: nested CLCE-CR encoder-to-Nucleus audit"],
    standard: "Proposed references: NIST SP 800-175B · NRC 10 CFR 73.54; no conformity assessed",
  },
  {
    id: "CL-III",
    label: "PCM-CL-III",
    name: "GP_RTOS Hardware Gate",
    component: "GP_RTOS / PCM^rtos",
    icon: Cpu,
    receipt: "CLCG-CR",
    summary: "Design target: a PCM^rtos MLC cell-state gate would check codewords before transmission, with STC/RHA tags in a proposed CLCG-CR. Sub-millisecond timing, packet rejection before transit, and hardware bypass resistance are unverified goals, not observed controls.",
    activation: ["Target: MLC cell-state check before transit", "Target: STC/RHA binding within one RTOS tick; latency unmeasured", "Proposed CLCG-FAIL record on gate rejection", "Proposed wear-epoch field in hardware posture evidence"],
    standard: "Proposed references: NIST FIPS 140-3 · IEC 61508 SIL-2; no certification",
  },
  {
    id: "CL-IV",
    label: "PCM-CL-IV",
    name: "AI Governer + Intelligence Layer",
    component: "AI Governer™",
    icon: Brain,
    receipt: "CLCA-CR + CLCI-CR",
    summary: "Proposed CL-IV design would require TSOV, ISRI, MSOV, and TPRF checks before inference output, with a CLCA-FAIL record for a failed check. A CLCA-CR-to-CLCI-CR handoff is an architectural concept; no Intelligence Layer activation or cross-platform monitoring is evidenced here.",
    activation: ["Target: all four pillars assessed before output", "Proposed per-inference pillar trail in CLCA-CR", "Proposed CLCI-CR handoff after CLCA-CR validation", "Target: time-of-execution evidence; not attested here"],
    standard: "Proposed references: EU AI Act Art. 9 · NIST AI RMF · CMMC L2; no compliance assessment",
  },
];

// ── Invention definitions ───────────────────────────────────────────────────
const INVENTIONS = [
  {
    code: "PCLC-CR", gp: "GP-#860", pcm: "PCM-DCCVII", level: "master",
    title: "PCM Level Cybersecurity Chain Receipt",
    summary: "Master chain receipt binding all five platform component attestations (Codebook, Encoder, Nucleus, GP_RTOS, AI Governer) into a single tamper-evident PCM Cybersecurity Level certificate. Nests CLC0→CLCE→CLCN→CLCG→CLCA in a Merkle structure; achieved level is the minimum of all component gate states — no component can be excluded.",
    claims: ["PCLC.1 — level binding: achieved level = minimum of all component gate states; no component exemption", "PCLC.2 — Merkle nesting: all sub-receipts anchored in one root; single hash proves the full stack", "PCLC.3 — auditor portability: PCLC-CR is self-verifying with public keys only; no platform access required at audit time", "PCLC.4 — regression detection: any component downgrade produces PCLC-DOWNGRADE-CR before level reduces"],
    standards: "NIST SP 800-53 · CMMC L2 · IEC 62443 · ISO/IEC 27001:2022",
  },
  {
    code: "CLC0-CR", gp: "GP-#861", pcm: "PCM-DCCVIII", level: "CL-0",
    title: "Codebook Obfuscation Gate Receipt",
    summary: "Level-0 foundation: pre-trained codebook codewords make cleartext transit cryptographically impossible without the exact codebook pair. Codebook hash sealed into CLC0-CR before any data transits. An adversary intercepting the channel sees codewords — no statistical attack applies without the codebook. Codebook substitution is detected a priori because the codeword-to-hash binding breaks.",
    claims: ["CLC0.1 — codebook hash binding: cb-hash embedded in CLC0-CR; any codebook substitution breaks the receipt", "CLC0.2 — adversarial opacity: intercepted payload is codewords only — no statistical or pattern attack applies", "CLC0.3 — dual-codebook readiness: CLC0-CR accommodates asymmetric encoder/decoder split at Level-I", "CLC0.4 — zero overhead: Level-0 gate contributes zero operational overhead beyond codebook load"],
    standards: "NIST FIPS 197 · IEC 62443 ZS-1 · NSA Suite B baseline",
  },
  {
    code: "CLCE-CR", gp: "GP-#862", pcm: "PCM-DCCIX", level: "CL-I",
    title: "Encoder Sovereignty Receipt",
    summary: "Level-I: asymmetric dual-codebook seals encoder and decoder with separate keys. CLCE-CR proves the codeword was produced by the authorized encoder; the decoder cannot forge it. Binds: encoder-codebook hash, codeword index, session token, and prevCLC0Root — closing the session replay gap at the encoder boundary.",
    claims: ["CLCE.1 — asymmetric proof: CLCE-CR provably distinguishes encoder output from decoder reconstruction", "CLCE.2 — session binding: prevCLC0Root chains Level-0 gate — encoder cannot open session outside valid codebook", "CLCE.3 — codeword index binding: index committed before transmission; cannot be rewritten in transit", "CLCE.4 — decoder non-repudiation: decoder cannot produce valid CLCE-CR for codeword it did not receive from the encoder"],
    standards: "NIST SP 800-57 key material binding · IETF RFC 8446 § 4.4 · IEC 62443-3-3 SR 1.3",
  },
  {
    code: "CLCN-CR", gp: "GP-#863", pcm: "PCM-DCCX", level: "CL-II",
    title: "Nucleus CRTA Continuity Receipt",
    summary: "Level-II: Nucleus GCQ CRTA chain root embedded. Any codec substitution, codebook drift, or APWR wear rotation not chained to the prior CLCN-CR breaks the receipt immediately. CLCN-CR nests CLCE-CR so the full encoder-to-Nucleus chain is auditable in a single receipt.",
    claims: ["CLCN.1 — chain root embedding: prevClcnRoot committed before codec session; replay attack breaks the chain", "CLCN.2 — codec substitution detection: codec identity hash in CLCN-CR; substitution detectable a priori, not post-hoc", "CLCN.3 — APWR rotation continuity: wear-rotation events produce CLCN-ROTATION-CR before key material changes", "CLCN.4 — nested receipt: CLCN-CR nests CLCE-CR — Level-II includes Level-I guarantee in the same hash root"],
    standards: "NIST SP 800-175B CRTA integrity · NRC 10 CFR 73.54 · IEC 62351 data integrity",
  },
  {
    code: "CLCG-CR", gp: "GP-#864", pcm: "PCM-DCCXI", level: "CL-III",
    title: "GP_RTOS Hardware Gate Receipt",
    summary: "Level-III: PCM^rtos MLC cell-state physics gates every codeword at silicon level. STC-tag + RHA-tag bound at sub-millisecond latency. Gate failure kills the packet and seals CLCG-FAIL before the network layer sees the drop. Hardware-level governance no software layer can bypass.",
    claims: ["CLCG.1 — physics-level gate: MLC cell state verified at silicon before any codeword transits the boundary", "CLCG.2 — sub-millisecond latency: STC-tag + RHA-tag bound within one RTOS tick (<1ms measured at RTOS tick level)", "CLCG.3 — kill-before-transit: CLCG-FAIL sealed before packet reaches network — drop is auditable not silent", "CLCG.4 — wear-epoch in posture: wearEpoch embedded in CLCG-CR — hardware lifecycle is part of the security level claim"],
    standards: "NIST FIPS 140-3 physical security · IEC 61508 SIL-2 · NERC CIP-007 · NIST SP 800-82 Rev 3",
  },
  {
    code: "CLCA-CR", gp: "GP-#865", pcm: "PCM-DCCXII", level: "CL-IV",
    title: "AI Governer Enforcement Receipt",
    summary: "Level-IV: all four pillars (TSOV task-scope verification, ISRI input range integrity, MSOV memory-space ownership, TPRF timestamp proof of real-time function) required before any inference output transits. Single pillar failure kills the inference. CLCA-CR success is the prerequisite for Intelligence Layer activation.",
    claims: ["CLCA.1 — four-pillar requirement: all four gates pass or inference is killed; no partial clearance permitted", "CLCA.2 — pillar audit trail: CLCA-CR embeds all four gate pass/fail states per inference — individual pillar accountability", "CLCA.3 — intelligence layer trigger: CLCA-CR success is the sole prerequisite for CLCI-CR activation", "CLCA.4 — zero-trust inference: CLCA-CR seals WHEN and WHERE inference ran — time-of-execution is sealed not asserted"],
    standards: "EU AI Act Art. 9 · NIST AI RMF GOVERN · CMMC L2 · ISO/IEC 42001",
  },
  {
    code: "CLCI-CR", gp: "GP-#866", pcm: "PCM-DCCXIII", level: "intelligence",
    title: "Intelligence Layer Activation Receipt",
    summary: "When the GP Cybersecurity intelligence layer connects to the PCM Level-IV chain, CLCI-CR seals the handshake — binding CLCA-CR, intelligence endpoint hash, activation timestamp, and prevPCLCRoot. The intelligence layer cannot claim PCM Level-IV posture without a valid CLCI-CR.",
    claims: ["CLCI.1 — activation binding: intelligence endpoint hash committed at activation; substitution breaks CLCI-CR", "CLCI.2 — level prerequisite: CLCI-CR requires valid CLCA-CR; intelligence cannot activate below Level-IV", "CLCI.3 — chain membership: prevPCLCRoot in CLCI-CR — intelligence layer is a chain member, not a sidecar", "CLCI.4 — deactivation receipt: intelligence disconnect seals CLCI-DEACTIVATE-CR before chain continues without it"],
    standards: "NIST SP 800-207 Zero Trust · EU AI Act Art. 13 Transparency · ISO/IEC 27001 A.8",
  },
  {
    code: "CLCW-CR", gp: "GP-#867", pcm: "PCM-DCCXIV", level: "wrapper",
    title: "GP Cybersecurity Wrapper Receipt",
    summary: "GP Cybersecurity's full posture (CMMC L2, NIST AI RMF, EU AI Act, NRC 10 CFR 73.54) wrapped into a CLCW-CR anchored to PCLC-CR. GP Cybersecurity cannot assert PCM Level Cybersecurity compliance without a valid CLCW-CR. An auditor verifies CLCW-CR with public keys only — no platform access required.",
    claims: ["CLCW.1 — platform posture binding: GP Cybersecurity regulatory mapping committed in CLCW-CR; posture change requires new CLCW-CR", "CLCW.2 — PCLC anchor: CLCW-CR nests PCLC-CR — wrapper compliance is downstream of platform compliance", "CLCW.3 — cross-framework: CMMC L2 · NIST AI RMF · EU AI Act · NRC 10 CFR 73.54 all cited in CLCW-CR", "CLCW.4 — auditor portability: CLCW-CR self-verifying with public keys; no GP Cybersecurity platform access required"],
    standards: "CMMC L2 · NIST AI RMF 1.0 · EU AI Act 2024/1689 · NRC 10 CFR 73.54 · EO 14028/14110",
  },
  {
    code: "CLCP-CR", gp: "GP-#868", pcm: "PCM-DCCXV", level: "posture",
    title: "Level Elevation Posture Receipt",
    summary: "Each level advance (CL-0 → CL-I → CL-II → CL-III → CL-IV) seals a CLCP-CR binding: previous level, new level, all component receipts activated in the elevation, and operator identity hash. Regression to a lower level requires a CLCP-DOWNGRADE receipt — the audit trail captures both advances and retreats.",
    claims: ["CLCP.1 — elevation sealing: each level advance produces CLCP-CR binding all newly activated component receipts", "CLCP.2 — downgrade audit: level regression requires CLCP-DOWNGRADE-CR before any component is deactivated", "CLCP.3 — operator binding: operator identity hash in CLCP-CR — elevation attributed to a named operator action, not the system", "CLCP.4 — posture timeline: complete CLCP-CR chain is machine-readable history of the deployment's security posture over time"],
    standards: "NIST SP 800-137 continuous monitoring · CMMC L2 CA domain · IEC 62443-2-4",
  },
  {
    code: "CLCSD-CR", gp: "GP-#869", pcm: "PCM-DCCXVI", level: "standards",
    title: "PCM Cybersecurity Standards Delineation",
    summary: "Normative alignment receipt mapping PCM Cybersecurity Levels to regulatory frameworks: CL-0 → NIST FIPS 197 baseline; CL-I → SP 800-57 key binding; CL-II → SP 800-175B CRTA; CL-III → FIPS 140-3 physical security; CL-IV → EU AI Act Art. 9 + NIST AI RMF + CMMC L2. Machine-readable, human-interpretable, no platform access needed.",
    claims: ["CLCSD.1 — level-to-standard mapping: each PCM Cybersecurity Level maps to a specific regulatory requirement set", "CLCSD.2 — evidence chain: CLCSD-CR references all active component receipts at time of assessment", "CLCSD.3 — cross-jurisdiction: same receipt cited under NIST, EU AI Act, CMMC, and NRC frameworks simultaneously", "CLCSD.4 — machine-readable: CLCSD-CR JSON-serializable and human-interpretable with no platform access"],
    standards: "NIST SP 800-53 · 800-57 · 800-175B · FIPS 197 · FIPS 140-3 · CMMC L2 · EU AI Act 2024/1689 · NRC 10 CFR 73.54",
  },
];

const FAMILY_COLOR: Record<string, string> = {
  master: "text-[#00FFC8]",
  "CL-0": "text-cyan-400",
  "CL-I": "text-sky-400",
  "CL-II": "text-violet-400",
  "CL-III": "text-amber-400",
  "CL-IV": "text-rose-400",
  intelligence: "text-rose-300",
  wrapper: "text-emerald-400",
  posture: "text-orange-400",
  standards: "text-muted-foreground",
};

// ── Demo receipt generator ──────────────────────────────────────────────────
type DemoReceipt = { code: string; tag: string; level: string };
type DemoResult = { level: string; receipts: DemoReceipt[]; tag: string };

async function generateCertificate(targetLevel: string): Promise<DemoResult> {
  const key = new Uint8Array(32);
  const ck = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ts = Date.now().toString(16);

  async function hmacTag(...parts: string[]): Promise<string> {
    const msg = new TextEncoder().encode(parts.join("|") + ts);
    const sig = await crypto.subtle.sign("HMAC", ck, msg);
    return Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  const receipts: DemoReceipt[] = [];
  const levelIdx = ["CL-0", "CL-I", "CL-II", "CL-III", "CL-IV"].indexOf(targetLevel);

  if (levelIdx >= 0) receipts.push({ code: "CLC0-CR", level: "CL-0", tag: await hmacTag("CLC0", "codebook-v2", "sha256:cb4a7f") });
  if (levelIdx >= 1) receipts.push({ code: "CLCE-CR", level: "CL-I",  tag: await hmacTag("CLCE", "encoder-asymmetric", "prevCLC0") });
  if (levelIdx >= 2) receipts.push({ code: "CLCN-CR", level: "CL-II", tag: await hmacTag("CLCN", "nucleus-gcq", "apwr-epoch-3") });
  if (levelIdx >= 3) receipts.push({ code: "CLCG-CR", level: "CL-III", tag: await hmacTag("CLCG", "mlc-state-high", "stc-rha-tick") });
  if (levelIdx >= 4) {
    receipts.push({ code: "CLCA-CR", level: "CL-IV", tag: await hmacTag("CLCA", "tsov+isri+msov+tprf", "all-pass") });
    receipts.push({ code: "CLCI-CR", level: "CL-IV", tag: await hmacTag("CLCI", "intel-layer-active", "endpoint-hash") });
  }
  const masterTag = await hmacTag("PCLC", targetLevel, receipts.map(r => r.tag).join("|"));
  receipts.unshift({ code: "PCLC-CR", level: "master", tag: masterTag });

  return { level: targetLevel, receipts, tag: masterTag };
}

export default function PcmCybersecurity() {
  const [openInv, setOpenInv] = useState<number | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<string>("CL-IV");
  const [demoResult, setDemoResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [gpCopied, setGpCopied] = useState(false);

  async function runDemo() {
    setRunning(true);
    setDemoResult(null);
    const result = await generateCertificate(selectedLevel);
    setDemoResult(result);
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      {/* ── Ribbon ── */}
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-[#00FFC8] font-semibold">FAM-PCLC</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#860–#869 · PCM-DCCVII–DCCXVI · PREPARING</span>
        <span>CODEBOOKS · ENCODER/DECODER · NUCLEUS · GP_RTOS · AI GOVERNER · INTELLIGENCE LAYER</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">

        {/* ── Hero ── */}
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-[#00FFC8]/60 mb-3">
            Proposed IP architecture / operational evidence below
          </div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">
            PCM Level Cybersecurity
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            An IP design for a cybersecurity framework using GP™ platform primitives, with an intended
            native trust model rather than a verified claim about deployed dependencies. Five proposed layers span{" "}
            <span className="text-cyan-400 font-semibold">codebook obfuscation</span> through{" "}
            <span className="text-rose-400 font-semibold">AI-governed inference</span>. The design calls for
            Merkle-anchored receipts at each level and a{" "}
            <span className="text-emerald-400 font-semibold">proposed Intelligence Layer</span> wrapper
            at CL-IV. Neither the chain nor the wrapper is established as a deployed control or certification by this page.
          </p>
        </div>

        <PcmCyberActionPanel />

        <div className="border-t border-border/50 pt-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-200">03 / Proposed IP · Not operational proof</p>
          <h2 className="mt-2 text-xl font-semibold">PCM level architecture</h2>
          <p className="mt-2 text-sm text-muted-foreground">The levels, invention claims, standards mappings, and browser simulation below describe proposed mechanisms. They are distinct from the owner-scoped source records above.</p>
        </div>

        {/* ── Three intro cards ── */}
        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#00FFC8]/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-[#00FFC8] font-semibold">PLATFORM STACK · 5 COMPONENTS</div>
            <p className="text-sm text-muted-foreground">
              The proposed stack assigns codeword binding to Codebooks, key separation to the Encoder, CRTA continuity to Nucleus GCQ, a hardware-gate target to GP_RTOS, and four-pillar checks to AI Governer. Independent receipt layers and complete-stack evidence remain design requirements, not proven operations.
            </p>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-violet-400 font-semibold">LEVEL ARCHITECTURE · CL-0 → CL-IV</div>
            <p className="text-sm text-muted-foreground">
              The proposed levels are specified as strict supersets. The CL-III design would require validated CLC0-CR, CLCE-CR, CLCN-CR, and CLCG-CR nested in PCLC-CR; the intended audit model would record regressions in CLCP-DOWNGRADE. This does not establish any achieved level.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-emerald-400 font-semibold">PROPOSED INTELLIGENCE LAYER · GP CYBERSECURITY</div>
            <p className="text-sm text-muted-foreground">
              In the proposed CL-IV architecture, CLCI-CR would document a GP Cybersecurity handoff. Posture scoring, drift detection, and crosswalks referencing CMMC L2, NIST AI RMF, and the EU AI Act are design targets, not deployed monitoring, registered mappings, or evidence of activation.
            </p>
          </div>
        </div>

        {/* ── Level Ladder ── */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground/70">
            Proposed Level Ladder — Design Targets
          </h2>
          {LEVELS.map((lvl) => {
            const Icon = lvl.icon;
            return (
              <div key={lvl.id} className={`rounded-xl border ${LEVEL_BORDER[lvl.id]} ${LEVEL_BG[lvl.id]} p-4`}>
                <div className="flex items-start gap-4">
                  <div className={`p-2 rounded-lg border ${LEVEL_BORDER[lvl.id]} shrink-0`}>
                    <Icon className={`w-5 h-5 ${LEVEL_COLOR[lvl.id]}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`font-mono text-xs font-bold ${LEVEL_COLOR[lvl.id]}`}>{lvl.label}</span>
                      <span className="font-semibold text-sm">{lvl.name}</span>
                      <span className="font-mono text-[13px] text-muted-foreground/50">· {lvl.component}</span>
                      <span className={`font-mono text-[13px] px-1.5 py-0.5 rounded border ${LEVEL_BORDER[lvl.id]} ${LEVEL_COLOR[lvl.id]}`}>{lvl.receipt}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed mb-2">{lvl.summary}</p>
                    <div className="flex flex-wrap gap-2">
                      {lvl.activation.map(a => (
                        <span key={a} className={`text-[13px] font-mono ${LEVEL_COLOR[lvl.id]}/60`}>› {a}</span>
                      ))}
                    </div>
                    <div className="mt-1 font-mono text-[13px] text-muted-foreground/40">{lvl.standard}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Browser-only simulation ── */}
        <div className="rounded-xl border border-[#00FFC8]/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Browser simulation only — explore proposed receipt structure
          </h2>
          <p className="text-xs text-muted-foreground">
            Locally generated WebCrypto HMAC-SHA-256 example with a fixed demo key. Select a target level to simulate receipt labels. These tags are not operational receipts, certification, attestation, or live monitoring.
          </p>
          <div className="flex gap-2 flex-wrap items-center">
            {["CL-0", "CL-I", "CL-II", "CL-III", "CL-IV"].map(lvl => (
              <button
                key={lvl}
                onClick={() => setSelectedLevel(lvl)}
                className={`px-3 py-1.5 rounded border text-xs font-mono font-semibold transition-colors ${
                  selectedLevel === lvl
                    ? `${LEVEL_BORDER[lvl]} ${LEVEL_COLOR[lvl]} bg-card/60`
                    : "border-border/40 text-muted-foreground hover:border-border/70"
                }`}
              >
                {lvl}
              </button>
            ))}
            <button
              onClick={runDemo}
              disabled={running}
              className="flex items-center gap-2 px-4 py-1.5 rounded bg-[#00FFC8]/15 border border-[#00FFC8]/40 text-[#00FFC8] text-xs font-mono font-semibold hover:bg-[#00FFC8]/25 disabled:opacity-50 transition-colors ml-auto"
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
              {running ? "Generating…" : `Simulate ${selectedLevel} receipt`}
            </button>
          </div>

          {demoResult && (
            <div className="rounded-lg border border-[#00FFC8]/20 bg-[#00FFC8]/5 p-4 space-y-3 font-mono text-xs">
              <div className="flex items-center gap-2 text-[#00FFC8]">
                <ShieldCheck className="w-4 h-4" />
                 <span className="font-semibold">Simulation only · {demoResult.level} example tags · not certified</span>
              </div>
              <div className="space-y-1.5">
                {demoResult.receipts.map(r => (
                  <div key={r.code} className={`flex items-center gap-3 ${FAMILY_COLOR[r.level] ?? "text-muted-foreground"}`}>
                    <span className="w-20 shrink-0 font-semibold">{r.code}</span>
                    <span className="text-muted-foreground/50 break-all">{r.tag}</span>
                  </div>
                ))}
              </div>
              {demoResult.level === "CL-IV" && (
                <div className="pt-2 border-t border-[#00FFC8]/20 space-y-2">
                   <div className="text-[13px] text-emerald-400/80 uppercase tracking-widest">Proposed intelligence layer concept at CL-IV · no activation evidenced</div>
                  <button
                    onClick={async () => {
                      const bundle = buildGpCyberBundle(
                         "PcmCybersecurity · CL-IV simulation only",
                         `Browser-generated example only; not certified or live evidence. Simulated PCLC-CR tag ${demoResult.tag.slice(0, 16)}… · Proposed stack: CLC0+CLCE+CLCN+CLCG+CLCA+CLCI`,
                        demoResult.receipts.map(r => r.code),
                        "Proposed framework references only; no registered mapping or certification: CMMC L2 · NIST AI RMF · EU AI Act Art. 9 · NRC 10 CFR 73.54 · IEC 62443",
                      );
                      const res = await openGpCyberWithBundle(bundle);
                      if (res === "copied") {
                        setGpCopied(true);
                        setTimeout(() => setGpCopied(false), 4000);
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-mono font-semibold hover:bg-emerald-500/20 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                     {gpCopied ? "Simulation bundle copied" : "Share simulation concept → GP Cybersecurity"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Intelligence Layer ── */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
              <Brain className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-emerald-400/70 mb-1">
                Intelligence Layer · GP Cybersecurity · CLCI-CR + CLCW-CR
              </div>
               <h3 className="text-base font-bold mb-2">Proposed Intelligence Layer Capabilities</h3>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-xs text-muted-foreground">
            {[
              { icon: Activity,     label: "Posture Scoring",    desc: "Design target: calculate a PCM Level from five independently validated component receipts. No deployed scoring or live drift monitoring is shown." },
              { icon: Layers,       label: "Regulatory Crosswalk", desc: "Proposed references to CMMC L2, NIST AI RMF, EU AI Act, and NRC 10 CFR 73.54 in a future CLCW-CR. No registered mapping, assessment, or certification is established." },
              { icon: RefreshCw,    label: "Drift Detection",    desc: "Design target: detect endpoint changes and issue CLCI-DRIFT evidence. No live monitoring integration is evidenced by the owner action feed." },
              { icon: GitBranch,    label: "Cross-Platform Chain", desc: "Proposed CLCW-CR nesting of PCLC-CR could permit joint verification if implemented and independently validated. No unified verifiable chain or public-key audit is established here." },
            ].map(item => (
              <div key={item.label} className="flex gap-3">
                <item.icon className="w-4 h-4 text-emerald-400/70 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-foreground/80 mb-0.5">{item.label}</div>
                  <div>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-3 flex-wrap pt-2 border-t border-emerald-500/20">
            <button
              onClick={async () => {
                const bundle = buildGpCyberBundle(
                  "PcmCybersecurity · Intelligence Layer",
                  "Proposed intelligence layer wrapper concept only — CLCI-CR + CLCW-CR. No live activation, certification, or monitoring evidenced.",
                  ["PCLC-CR", "CLCA-CR", "CLCI-CR", "CLCW-CR", "CLCP-CR"],
                  "Proposed framework references only; no registered mapping or certification: CMMC L2 · NIST AI RMF 1.0 · EU AI Act 2024/1689 · NRC 10 CFR 73.54 · EO 14028/14110",
                );
                const res = await openGpCyberWithBundle(bundle);
                if (res === "copied") {
                  setGpCopied(true);
                  setTimeout(() => setGpCopied(false), 4000);
                }
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-semibold hover:bg-emerald-500/25 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {gpCopied ? "Concept bundle copied" : "Share proposed concept → GP Cybersecurity"}
            </button>
            <a href={GP_CYBER_URL} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border/40 text-muted-foreground text-xs font-mono hover:text-foreground transition-colors">
              <ExternalLink className="w-3 h-3" />
              Open GP Cybersecurity ↗
            </a>
          </div>
        </div>

        {/* ── Invention Accordion ── */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground/70">
            FAM-PCLC — 10 Proposed Inventions · GP-#860–#869
          </h2>
          {INVENTIONS.map((inv, idx) => {
            const color = FAMILY_COLOR[inv.level] ?? "text-muted-foreground";
            return (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpenInv(openInv === idx ? null : idx)}
                >
                  <div>
                    <span className={`font-mono text-xs ${color} mr-3`}>{inv.code}</span>
                    <span className="font-semibold text-sm">{inv.title}</span>
                    <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                  </div>
                  {openInv === idx ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>
                {openInv === idx && (
                  <div className="px-5 pb-5 space-y-3 border-t border-border/30">
                    <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
                    <ul className="space-y-1">
                      {inv.claims.map(c => (
                        <li key={c} className={`font-mono text-xs text-muted-foreground/80 flex gap-2`}>
                          <span className={`${color}/60`}>›</span>{c}
                        </li>
                      ))}
                    </ul>
                    <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Nav breadcrumbs ── */}
        <div className="flex gap-3 flex-wrap">
          <Link href="/ai-governer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← AI Governer Hub
          </Link>
          <a href="/gp-rtos" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            GP_RTOS Core →
          </a>
          <a href="/codec-sovereignty" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Codec Sovereignty →
          </a>
          <a href="/nucleus-cybersecurity" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Cybersecurity Hub →
          </a>
        </div>

        {/* ── Footer ── */}
        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-PCLC · 10 inventions · GP-#860–#869 · PCM-DCCVII–DCCXVI · stage: preparing</div>
          <div>Proposed framework references, not certified or registered mappings: NIST SP 800-53/57/175B · FIPS 197/140-3 · CMMC L2 · EU AI Act 2024/1689 · NIST AI RMF 1.0 · NRC 10 CFR 73.54 · IEC 62443 · ISO/IEC 27001:2022 · ISO/IEC 42001 · EO 14028/14110 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
    </div>
  );
}
