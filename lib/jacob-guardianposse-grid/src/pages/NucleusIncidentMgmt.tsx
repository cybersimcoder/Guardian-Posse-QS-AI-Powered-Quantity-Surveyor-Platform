import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "IMGR-CR",
    gp: "GP-#477",
    pcm: "PCM-CCCLXIV",
    title: "Incident Response Management Governance Root",
    summary:
      "Aggregates the FAM-IRM chain heads (IMPR / IMVR / IMSR / IMRR) into a single GCERT-CR bridge. Every incident resolution becomes a verifiable governance event — not a finding in the next IR exercise or SOC quarterly review.",
    claims: [
      "IMGR.1 FAM-IRM head aggregation — IMPR/IMVR/IMSR/IMRR combined into single root",
      "IMGR.2 Incident identity binding — ticket + severity + responder in governance root",
      "IMGR.3 FAM-IR cross-reference — INC-CR/CTN-CR/EVD-CR/RCA-CR bridge alignment",
      "IMGR.4 GCERT-CR reference path — IR management in governance chain",
    ],
    standards: "NIST SP 800-53 IR-4/IR-5/IR-6 · CMMC L2 IR.2.092 · CISA Incident Response",
  },
  {
    code: "IMDV-CR",
    gp: "GP-#478",
    pcm: "PCM-CCCLXV",
    title: "Incident Management Drift Receipt",
    summary:
      "Chains consecutive IMVR-CR epochs. Unresolved incident epochs — incidents recorded via IMPR without IMVR resolution verification within the SLA window — feed BDRFT-CR. Sustained SLA breaches trigger EMRG-CR.",
    claims: [
      "IMDV.1 IMVR epoch binding — consecutive IR verification coverage",
      "IMDV.2 SLA cross-check — provision without timely verification → BDRFT-CR",
      "IMDV.3 EMRG-CR trigger — sustained SLA breach",
      "IMDV.4 DCDD-CR integration — DC incident + IR drift alignment",
    ],
    standards: "NIST SP 800-53 IR-4/IR-8 · CMMC L2 IR.2.092/IR.3.098 · FedRAMP IR controls",
  },
  {
    code: "IMRV-CR",
    gp: "GP-#479",
    pcm: "PCM-CCCLXVI",
    title: "Incident Resolution Verification Receipt",
    summary:
      "Chains consecutive IMRR-CR epochs. Incident reviews without a preceding IMVR verification receipt are unverified reviews — an incomplete incident closure triggering AUTH-CR. Critical unverified closures trigger EMRG-CR simultaneously.",
    claims: [
      "IMRV.1 IMRR epoch binding — consecutive IR review coverage",
      "IMRV.2 IMVR precedence check — review without resolution verification → AUTH-CR",
      "IMRV.3 BDRFT-CR integration — IR closure quality as governance dimension",
      "IMRV.4 EMRG-CR on critical unverified closures",
    ],
    standards: "NIST SP 800-53 IR-4/IR-5 · CMMC L2 IR.3.098 · FedRAMP IR-4 closure requirements",
  },
  {
    code: "IM2SD-CR",
    gp: "GP-#480",
    pcm: "PCM-CCCLXVII",
    title: "Incident Response Management Sovereignty Declaration",
    summary:
      "Annual IRM governance seal: chains IMGR-CR root + IMDV-CR drift head + IMRV-CR verification head into a single LONG-CR archival artifact satisfying NIST IR annual controls, FedRAMP IR annual assessment, and CMMC L2 IR annual review.",
    claims: [
      "IM2SD.1 IMGR + IMDV + IMRV aggregation into sovereignty declaration",
      "IM2SD.2 LONG-CR archival path — 15-year retention alignment",
      "IM2SD.3 NIST IR annual evidence mapping",
      "IM2SD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "NIST SP 800-53 IR annual · FedRAMP IR · CMMC L2 IR practices annual",
  },
];

export default function NucleusIncidentMgmt() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const incidentRecord = {
      incidentId: "INC-2026-0714",
      severity: "P2",
      responder: "ir-team@kojie.works",
      timestamp: new Date().toISOString(),
      slaHours: 4,
      resolvedWithin: scenario === "clean",
    };
    const imprReceipt = new TextEncoder().encode(JSON.stringify(incidentRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, imprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "IMDV-CR: Incident SLA breach detected — IMVR verification absent within 4h window → BDRFT-CR + EMRG-CR triggered (IR-4)", tag });
    } else {
      setDemoResult({ ok: true, msg: "IMGR-CR accepted: IMPR provision + IMVR resolution verification + IMRR review confirmed — IRM governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-IRM2</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#477–#480 · PREPARING</span>
        <span>PCM-CCCLXIV–CCCLXVII</span>
        <span>FAM-IRM BRIDGE · GP-#353–#356</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Incident Response Management Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-IRM (GP-#353–356) produces cryptographic receipts for every phase of incident
            management: provision, verification, storage, and review. FAM-IRM2 bridges all four into
            the Nucleus governance chain — making incident SLA compliance and resolution verification
            first-class governance dimensions under NIST SP 800-53 IR and CMMC L2 IR.2.092/IR.3.098.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            FAM-IRM receipts prove each incident management phase in isolation. But a Nucleus GCERT-CR
            has no way to reference them — an SLA breach and an unverified incident closure are SOC
            quarterly findings, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-IRM2: IR SLA compliance is an annual NIST IR-4 self-assessment. Unverified
            closures are post-incident review items. Sustained SLA breaches surface in FedRAMP IR reviews.
            <br />
            <span className="text-primary">After FAM-IRM2:</span>{" "}
            IMPR provision → IMGR-CR → GCERT-CR. SLA breach → BDRFT-CR + EMRG-CR. Closure without IMVR → AUTH-CR (IR-4).
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-change-control" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Change Control
          </Link>
          <Link href="/nucleus-ai-gov-chain" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            AI Gov Chain →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-IRM Foundation · 4 inventions · GP-#353–#356
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            IMPR-CR (Provision) · IMVR-CR (Verification) · IMSR-CR (Storage) · IMRR-CR (Review)
            <br />
            Each receipt is produced at its incident management phase boundary. FAM-IRM2 aggregates
            all four into a Nucleus GCERT-CR bridge — creating a single continuous IR governance stream.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-IRM2 Bridge Inventions · GP-#477–#480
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — IMGR-CR &amp; IMDV-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates IMPR incident provision and SLA drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Clean incident (IMVR within SLA)"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ SLA breach (IMVR absent)"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">IMGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-IRM2 · 4 bridge inventions · GP-#477–#480 · PCM-CCCLXIV–CCCLXVII · stage: preparing</div>
          <div>Foundation: FAM-IRM (IMPR/IMVR/IMSR/IMRR) · GP-#353–#356 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
