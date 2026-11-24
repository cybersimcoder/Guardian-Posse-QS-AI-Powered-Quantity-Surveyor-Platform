import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "AGGR-CR",
    gp: "GP-#481",
    pcm: "PCM-CCCLXVIII",
    title: "Full Chain AI Governance Root",
    summary:
      "Aggregates the FAM-AG chain heads (AGPR / AGVR / AGSR / AGRR) into a single GCERT-CR bridge. Every AI governance event in the full-chain audit stack becomes a verifiable Nucleus governance event — not a quarterly AI risk review finding.",
    claims: [
      "AGGR.1 FAM-AG head aggregation — AGPR/AGVR/AGSR/AGRR combined into single root",
      "AGGR.2 AI system identity binding — model version + deployer in governance root",
      "AGGR.3 FAM-LG cross-reference — LLM Governance Chain bridge alignment",
      "AGGR.4 GCERT-CR reference path — AI governance in full-chain root",
    ],
    standards: "EU AI Act Art. 9/17 · NIST AI RMF 1.0 GOVERN · EO 14110 §4 · ISO/IEC 42001",
  },
  {
    code: "AGDV-CR",
    gp: "GP-#482",
    pcm: "PCM-CCCLXIX",
    title: "AI Governance Drift Receipt",
    summary:
      "Chains consecutive AGVR-CR epochs. AI governance gaps — periods where AI governance events occur without AGVR verification — feed BDRFT-CR. Sustained AI governance gaps trigger EMRG-CR. AI governance completeness is continuously enforced.",
    claims: [
      "AGDV.1 AGVR epoch binding — consecutive AI governance verification coverage",
      "AGDV.2 Provision gap detection — AI events without governance verification → BDRFT-CR",
      "AGDV.3 EMRG-CR trigger — sustained AI governance gap",
      "AGDV.4 BDRFT-CR integration — AI governance completeness as drift dimension",
    ],
    standards: "EU AI Act Art. 9 risk management · NIST AI RMF GOVERN.1 · EO 14110 §4(a)",
  },
  {
    code: "AGRV-CR",
    gp: "GP-#483",
    pcm: "PCM-CCCLXX",
    title: "AI Governance Review Verification Receipt",
    summary:
      "Chains consecutive AGRR-CR epochs. AI governance reviews produced without a preceding AGVR verification receipt are unverified reviews — an incomplete AI governance cycle triggering AUTH-CR. Safety-critical unverified AI reviews trigger EMRG-CR simultaneously.",
    claims: [
      "AGRV.1 AGRR epoch binding — consecutive AI governance review coverage",
      "AGRV.2 AGVR precedence check — review without verification → AUTH-CR",
      "AGRV.3 BDRFT-CR integration — AI governance review quality dimension",
      "AGRV.4 EMRG-CR on safety-critical unverified AI reviews",
    ],
    standards: "EU AI Act Art. 17 QMS · NIST AI RMF GOVERN.6 · ISO/IEC 42001 §9.3",
  },
  {
    code: "AG2SD-CR",
    gp: "GP-#484",
    pcm: "PCM-CCCLXXI",
    title: "Full Chain AI Governance Sovereignty Declaration",
    summary:
      "Annual FAM-AG governance seal: chains AGGR-CR root + AGDV-CR drift head + AGRV-CR review head into a single LONG-CR archival artifact satisfying EU AI Act Art. 17 annual QMS, NIST AI RMF GOVERN annual assessment, and EO 14110 §4 annual AI governance evidence.",
    claims: [
      "AG2SD.1 AGGR + AGDV + AGRV aggregation into sovereignty declaration",
      "AG2SD.2 LONG-CR archival path — 15-year retention alignment",
      "AG2SD.3 EU AI Act + NIST AI RMF annual evidence mapping",
      "AG2SD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "EU AI Act Art. 17 annual · NIST AI RMF GOVERN annual · EO 14110 §4 annual",
  },
];

export default function NucleusAiGovChain() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const aiGovRecord = {
      modelId: "nucleus-codec-v2.1",
      deployer: "guardian-posse@kojie.works",
      timestamp: new Date().toISOString(),
      governanceCycleComplete: scenario === "clean",
      euAiActRisk: "limited",
    };
    const agprReceipt = new TextEncoder().encode(JSON.stringify(aiGovRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, agprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "AGDV-CR: AI governance event without AGVR verification detected → BDRFT-CR + EMRG-CR triggered (EU AI Act Art. 9 / NIST AI RMF GOVERN.1)", tag });
    } else {
      setDemoResult({ ok: true, msg: "AGGR-CR accepted: AGPR provision + AGVR verification + AGRR review confirmed — Full Chain AI Governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-AG2</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#481–#484 · PREPARING</span>
        <span>PCM-CCCLXVIII–CCCLXXI</span>
        <span>FAM-AG BRIDGE · GP-#357–#360</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Full Chain AI Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-AG (GP-#357–360) produces cryptographic receipts for every phase of AI governance
            evidence: provision, verification, storage, and review. FAM-AG2 bridges all four into
            the Nucleus governance chain — making AI governance completeness and review verification
            first-class dimensions under EU AI Act Art. 9/17, NIST AI RMF GOVERN, and EO 14110 §4.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            FAM-AG receipts prove each AI governance phase in isolation. But a Nucleus GCERT-CR has no
            way to reference them — an AI governance event without verification and a review without
            a preceding AGVR are quarterly AI risk committee findings, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-AG2: AI governance completeness is an annual EU AI Act Art. 17 QMS review.
            Unverified governance cycles surface in NIST AI RMF GOVERN assessments.
            <br />
            <span className="text-primary">After FAM-AG2:</span>{" "}
            AGPR provision → AGGR-CR → GCERT-CR. AI governance gap → BDRFT-CR + EMRG-CR. Review without AGVR → AUTH-CR (EU AI Act Art. 17).
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-incident-mgmt" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← IRM Gov
          </Link>
          <Link href="/nucleus-drone-isr-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Drone &amp; UAS Gov →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-AG Foundation · 4 inventions · GP-#357–#360
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            AGPR-CR (Provision) · AGVR-CR (Verification) · AGSR-CR (Storage) · AGRR-CR (Review)
            <br />
            Each receipt is produced at its AI governance phase boundary. FAM-AG2 aggregates all four
            into a Nucleus GCERT-CR bridge. Pairs with FAM-LG (LLM Governance Chain) for model-level
            and system-level AI governance coverage across the full Nucleus stack.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-AG2 Bridge Inventions · GP-#481–#484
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — AGGR-CR &amp; AGDV-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates AGPR AI governance provision and AGDV drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Complete AI governance cycle (AGVR verified)"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Governance gap (AGVR absent)"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">AGGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-AG2 · 4 bridge inventions · GP-#481–#484 · PCM-CCCLXVIII–CCCLXXI · stage: preparing</div>
          <div>Foundation: FAM-AG (AGPR/AGVR/AGSR/AGRR) · GP-#357–#360 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
