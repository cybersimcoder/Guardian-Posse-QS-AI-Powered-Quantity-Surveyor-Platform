import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "VRGR-CR",
    gp: "GP-#493",
    pcm: "PCM-CCCLXXX",
    title: "VR/Synthetic Domain Governance Root",
    summary:
      "Aggregates VR/synthetic domain chain heads (GP-#316–324: VR training compliance, synthetic identity binding, virtual evidence chain, VR session continuity, simulation fidelity receipt) into a single GCERT-CR bridge. VR operational receipts are now first-class Nucleus governance events.",
    claims: [
      "VRGR.1 VR chain head aggregation — training/identity/evidence/session/fidelity heads",
      "VRGR.2 VR session identity binding — headset ID + participant + scenario in governance root",
      "VRGR.3 CRTA alignment — VR session treated as evidence-class artifact",
      "VRGR.4 GCERT-CR reference path — VR ops evidence in governance chain",
    ],
    standards: "DoD MIL-STD-1379E VR training · NIST SP 800-63B identity · IEEE Std 1516",
  },
  {
    code: "VRBT-CR",
    gp: "GP-#494",
    pcm: "PCM-CCCLXXXI",
    title: "VR Session Drift Receipt",
    summary:
      "Chains consecutive VR session coverage epochs. Training sessions without a current simulation fidelity receipt feed BDRFT-CR; sessions exceeding authorised scenario deviation bounds trigger EMRG-CR. VR training compliance is continuously governed.",
    claims: [
      "VRBT.1 Session epoch binding — consecutive VR coverage verification",
      "VRBT.2 Fidelity cross-check — session without fidelity receipt → BDRFT-CR",
      "VRBT.3 EMRG-CR on scenario deviation breach",
      "VRBT.4 VRGR-CR head update on session completion",
    ],
    standards: "DoD MIL-STD-1379E § fidelity · IEEE Std 1516.3 · NATO MSG-136",
  },
  {
    code: "VRID-CR",
    gp: "GP-#495",
    pcm: "PCM-CCCLXXXII",
    title: "VR Identity Verification Receipt",
    summary:
      "Chains consecutive VR participant identity epochs. Sessions conducted without a NIST 800-63B-aligned identity binding receipt trigger AUTH-CR; sessions with identity drift between registration and session trigger BDRFT-CR.",
    claims: [
      "VRID.1 Identity epoch binding — consecutive participant identity coverage",
      "VRID.2 800-63B precedence check — session without identity binding → AUTH-CR",
      "VRID.3 BDRFT-CR integration — identity drift as governance dimension",
      "VRID.4 EMRG-CR on high-assurance identity gap",
    ],
    standards: "NIST SP 800-63B identity assurance · DoD MIL-STD-1379E · IEEE Std 1516",
  },
  {
    code: "VRSD-CR",
    gp: "GP-#496",
    pcm: "PCM-CCCLXXXIII",
    title: "VR/Synthetic Domain Sovereignty Declaration",
    summary:
      "Annual VR governance seal: chains VRGR-CR root + VRBT-CR session head + VRID-CR identity head into a single LONG-CR archival artifact satisfying DoD annual VR training compliance, IEEE Std 1516 annual simulation assessment, and NIST 800-63B annual identity review.",
    claims: [
      "VRSD.1 VRGR + VRBT + VRID aggregation into sovereignty declaration",
      "VRSD.2 LONG-CR archival path — 15-year retention alignment",
      "VRSD.3 DoD + IEEE annual VR evidence mapping",
      "VRSD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "DoD MIL-STD-1379E annual · IEEE Std 1516 annual · NIST 800-63B annual",
  },
];

export default function NucleusVrDomainGov() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const vrRecord = {
      sessionId: "VRS-2026-0714-001",
      headsetId: "QUEST-PRO-GP-001",
      participant: "trainee@kojie.works",
      scenario: "nuclear-decom-sim-v3",
      fidelityScore: scenario === "clean" ? 0.94 : 0.61,
      identityBound: scenario === "clean",
      timestamp: new Date().toISOString(),
    };
    const vrprReceipt = new TextEncoder().encode(JSON.stringify(vrRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, vrprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "VRBT-CR: VR session fidelity score 0.61 below threshold — simulation deviation detected → BDRFT-CR + EMRG-CR triggered (MIL-STD-1379E)", tag });
    } else {
      setDemoResult({ ok: true, msg: "VRGR-CR accepted: session fidelity 0.94 verified + identity bound (NIST 800-63B) + scenario within deviation bounds — VR governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-VRD</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#493–#496 · PREPARING</span>
        <span>PCM-CCCLXXX–CCCLXXXIII</span>
        <span>VR/SYNTHETIC BRIDGE · GP-#316–#324</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">VR / Synthetic Domain Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            The VR/synthetic domain chain (GP-#316–324) produces cryptographic receipts for VR
            training compliance, synthetic identity binding, virtual evidence chains, session
            continuity, and simulation fidelity. FAM-VRD bridges all VR operational receipts into
            the Nucleus governance chain — making simulation fidelity and participant identity
            verification first-class continuous governance dimensions under DoD MIL-STD-1379E,
            IEEE Std 1516, and NIST SP 800-63B.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            Each VR receipt proves its operational phase in isolation. But a Nucleus GCERT-CR has
            no path to reference them — a simulation fidelity failure and a session with unbound
            participant identity are training records, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-VRD: Simulation fidelity is validated at quarterly training reviews. Identity
            binding gaps surface in annual NIST 800-63B assessments. VR training evidence is siloed
            from operational governance.
            <br />
            <span className="text-primary">After FAM-VRD:</span>{" "}
            VR session receipt → VRGR-CR → GCERT-CR. Fidelity below threshold → BDRFT-CR + EMRG-CR. Session without identity binding → AUTH-CR.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-maritime-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Maritime Gov
          </Link>
          <Link href="/nucleus-isr-intel-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ISR Intelligence Gov →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            VR/Synthetic Foundation · GP-#316–#324 · 5 operational domains
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            VR Training Compliance (GP-#316–#317) · Synthetic Identity Binding (GP-#318–#319) ·
            Virtual Evidence Chain (GP-#320–#321) · VR Session Continuity (GP-#322) ·
            Simulation Fidelity Receipt (GP-#323–#324)
            <br /><br />
            FAM-VRD aggregates all VR chain heads into VRGR-CR, then applies continuous epoch-chaining
            for session drift and identity verification — the two highest-risk VR governance dimensions.
            VR evidence is elevated to the same governance class as operational receipts (CRTA alignment).
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-VRD Bridge Inventions · GP-#493–#496
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-primary mr-3">{inv.code}</span>
                    <span className="font-semibold text-sm">{inv.title}</span>
                    <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                  </div>
                  {open === i ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>
                {open === i && (
                  <div className="px-5 pb-5 space-y-3 border-t border-border/30">
                    <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
                    <ul className="space-y-1">
                      {inv.claims.map(c => (
                        <li key={c} className="font-mono text-xs text-muted-foreground/80 flex gap-2">
                          <span className="text-primary/60">›</span>{c}
                        </li>
                      ))}
                    </ul>
                    <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
                      className="mt-1 text-[13px] font-mono border border-primary/30 text-primary/80 rounded px-2 py-1 hover:bg-primary/10 transition-colors"
                    >
                      Bridge Structural Brief ↗
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-primary/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — VRGR-CR &amp; VRBT-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates VR session receipt and simulation fidelity drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Fidelity 0.94 + identity bound"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Fidelity 0.61 (below threshold)"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">VRGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-VRD · 4 bridge inventions · GP-#493–#496 · PCM-CCCLXXX–CCCLXXXIII · stage: preparing</div>
          <div>Foundation: VR/synthetic domain chain · GP-#316–#324 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
