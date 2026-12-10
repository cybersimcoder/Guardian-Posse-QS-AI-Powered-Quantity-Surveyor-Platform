import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "CCGR-CR",
    gp: "GP-#473",
    pcm: "PCM-CCCLX",
    title: "Change Control Chain Governance Root",
    summary:
      "Aggregates the FAM-CC chain heads (CCPR / CCVR / CCSR / CCRR) into a single GCERT-CR bridge. Every authorised change becomes a verifiable governance event — not an audit artifact discovered at the next C3PAO assessment.",
    claims: [
      "CCGR.1 FAM-CC head aggregation — CCPR/CCVR/CCSR/CCRR combined into single root",
      "CCGR.2 Change identity binding — ticket + approver in governance root",
      "CCGR.3 DCDD-CR cross-reference — DC change domain alignment",
      "CCGR.4 GCERT-CR reference path — change control in governance chain",
    ],
    standards: "NIST SP 800-53 CM-3/CM-4 · CMMC L2 CM.3.068 · ITIL v4 · FedRAMP CM",
  },
  {
    code: "CCDV-CR",
    gp: "GP-#474",
    pcm: "PCM-CCCLXI",
    title: "Change Control Drift Receipt",
    summary:
      "Chains consecutive CCVR-CR epochs. Unverified changes — CCPR provision without a CCVR verification receipt — feed BDRFT-CR. Sustained unverified changes trigger EMRG-CR. Change completeness is continuously governed.",
    claims: [
      "CCDV.1 CCVR epoch binding — consecutive change verification coverage",
      "CCDV.2 CCPR cross-check — provision without verification → BDRFT-CR",
      "CCDV.3 EMRG-CR trigger — accumulated unverified change mass",
      "CCDV.4 DCDD-CR integration — change drift alignment",
    ],
    standards: "NIST SP 800-53 CM-3 · CMMC L2 CM.3.068 · FedRAMP CM continuous monitoring",
  },
  {
    code: "CCIV-CR",
    gp: "GP-#475",
    pcm: "PCM-CCCLXII",
    title: "Change Impact Verification Receipt",
    summary:
      "Chains consecutive CCRR-CR epochs. Reviews without a preceding CCVR impact assessment are incomplete and trigger AUTH-CR. High-risk unreviewed changes trigger EMRG-CR simultaneously.",
    claims: [
      "CCIV.1 CCRR epoch binding — consecutive review coverage",
      "CCIV.2 Impact cross-check — review without CCVR → AUTH-CR",
      "CCIV.3 BDRFT-CR integration — review quality as governance dimension",
      "CCIV.4 EMRG-CR on high-risk unreviewed changes",
    ],
    standards: "NIST SP 800-53 CM-4 · CMMC L2 CM.3.068/SA.3.169 · ITIL RFC impact assessment",
  },
  {
    code: "CC2SD-CR",
    gp: "GP-#476",
    pcm: "PCM-CCCLXIII",
    title: "Change Control Sovereignty Declaration",
    summary:
      "Annual change control governance seal: chains CCGR-CR root + CCDV-CR drift head + CCIV-CR impact head into a single LONG-CR archival artifact satisfying NIST CM annual controls, FedRAMP CM annual review, and CMMC L2 CM.3.068 annual assessment.",
    claims: [
      "CC2SD.1 CCGR + CCDV + CCIV aggregation into sovereignty declaration",
      "CC2SD.2 LONG-CR archival path — 15-year retention alignment",
      "CC2SD.3 NIST CM annual evidence mapping",
      "CC2SD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "NIST SP 800-53 CM annual · FedRAMP CM · CMMC L2 CM.3.068 annual",
  },
];

export default function NucleusChangeControl() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const changeRecord = {
      ticketId: "CHG-2026-0714",
      approver: "security-board@kojie.works",
      timestamp: new Date().toISOString(),
      impactVerified: scenario === "clean",
    };
    const ccprReceipt = new TextEncoder().encode(JSON.stringify(changeRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, ccprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "CCIV-CR: Change review without CCVR impact assessment → AUTH-CR triggered (CM-4 violation)", tag });
    } else {
      setDemoResult({ ok: true, msg: "CCGR-CR accepted: CCPR provision + CCVR verification + CCRR review confirmed — change control receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-CC2</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#473–#476 · PREPARING</span>
        <span>PCM-CCCLX–CCCLXIII</span>
        <span>FAM-CC BRIDGE · GP-#349–#352</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Change Control Chain Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-CC (GP-#349–352) produces cryptographic receipts for every phase of change
            management: provision, verification, storage, and review. FAM-CC2 bridges all four into
            the Nucleus governance chain — making change completeness and impact verification
            first-class governance dimensions under NIST SP 800-53 CM and CMMC L2 CM.3.068.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            FAM-CC receipts prove each change management phase in isolation. But a Nucleus GCERT-CR
            has no way to reference them — an unverified change and a review without impact
            assessment are ITIL/C3PAO findings, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-CC2: Change completeness is measured at annual C3PAO assessments. Unverified
            changes are backlog items. Impact assessment gaps surface in FedRAMP CM reviews.
            <br />
            <span className="text-primary">After FAM-CC2:</span>{" "}
            CCPR provision → CCGR-CR → GCERT-CR. Unverified change → BDRFT-CR. Review without CCVR → AUTH-CR (CM-4).
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-full-chain-extended" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Full Chain Extended
          </Link>
          <Link href="/nucleus-incident-mgmt" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            IRM Gov →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-CC Foundation · 4 inventions · GP-#349–#352
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            CCPR-CR (Provision) · CCVR-CR (Verification) · CCSR-CR (Storage) · CCRR-CR (Review)
            <br />
            Each receipt is produced at its phase boundary. FAM-CC2 aggregates all four into a
            Nucleus GCERT-CR bridge — creating a single continuous change control governance stream.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-CC2 Bridge Inventions · GP-#473–#476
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — CCGR-CR &amp; CCIV-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates CCPR change provision and CCIV impact check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Clean change (CCVR verified)"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Review without impact assessment"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">CCGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div className="flex items-center justify-between">
            <span>FAM-CC2 · 4 bridge inventions · GP-#473–#476 · PCM-CCCLX–CCCLXIII · stage: preparing</span>
          </div>
          <div>Foundation: FAM-CC (CCPR/CCVR/CCSR/CCRR) · GP-#349–#352 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
