import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "XDGR-CR",
    gp: "GP-#501",
    pcm: "PCM-CCCLXXXVIII",
    title: "Cross-Domain Operational Sovereignty Root",
    summary:
      "Aggregates the four operational domain governance roots (DRGR-CR / MRGR-CR / VRGR-CR / ISGR-CR) into a single GCERT-CR cross-domain bridge. GP-#282–332 operational receipts now form one continuous cross-domain governance stream. Any domain gap propagates to the cross-domain root.",
    claims: [
      "XDGR.1 Four-domain root aggregation — DRGR/MRGR/VRGR/ISGR into single cross-domain root",
      "XDGR.2 Cross-domain identity binding — mission ID spanning drone/maritime/VR/ISR in one receipt",
      "XDGR.3 FAM-ZC alignment — SpiderClaw C2 cyber as cross-domain root peer",
      "XDGR.4 GCERT-CR reference path — joint operational evidence in governance chain",
    ],
    standards: "DoD JADC2 · NATO Allied Joint Publication 3.3 · USCG/FAA/NGA joint ops doctrine",
  },
  {
    code: "XDBT-CR",
    gp: "GP-#502",
    pcm: "PCM-CCCLXXXIX",
    title: "Cross-Domain Operational Drift Receipt",
    summary:
      "Chains cross-domain coverage epochs. A mission epoch where any of the four operational domains (drone/maritime/VR/ISR) lacks a governance receipt feeds BDRFT-CR. Joint operations with no cross-domain synchronisation receipt trigger EMRG-CR. Multi-domain readiness is continuously governed.",
    claims: [
      "XDBT.1 Cross-domain epoch binding — four-domain concurrent coverage check",
      "XDBT.2 Domain gap propagation — any domain gap → BDRFT-CR at cross-domain root",
      "XDBT.3 EMRG-CR on multi-domain synchronisation failure",
      "XDBT.4 XDGR-CR head update on joint ops cycle",
    ],
    standards: "DoD JADC2 § joint readiness · NATO AJP 3.3 § synchronisation · USCG ICS doctrine",
  },
  {
    code: "XDAS-CR",
    gp: "GP-#503",
    pcm: "PCM-CCCXC",
    title: "Cross-Domain Authority Synchronisation Receipt",
    summary:
      "Chains cross-domain command authority epochs. Joint operations where command authority (JFACC/JFMCC/JFLCC) lacks synchronised governance receipts across all domains trigger AUTH-CR. Authority gaps at domain boundaries are cryptographically provable from the cross-domain root.",
    claims: [
      "XDAS.1 Authority epoch binding — JFACC/JFMCC/JFLCC concurrent authority coverage",
      "XDAS.2 Authority gap check — domain without current authority receipt → AUTH-CR",
      "XDAS.3 BDRFT-CR integration — authority synchronisation quality dimension",
      "XDAS.4 EMRG-CR on contested authority gap",
    ],
    standards: "DoD JADC2 authority chain · NATO AJP 3.3 § command authorities · CJCSI 3710.01C",
  },
  {
    code: "XDSD-CR",
    gp: "GP-#504",
    pcm: "PCM-CCCXCI",
    title: "Cross-Domain Operational Sovereignty Declaration",
    summary:
      "Annual cross-domain governance seal: chains XDGR-CR root + XDBT-CR drift head + XDAS-CR authority head into a single LONG-CR archival artifact. One artifact satisfies DoD JADC2 annual joint readiness review, NATO AJP 3.3 annual assessment, and all four domain annual sovereignty declarations.",
    claims: [
      "XDSD.1 XDGR + XDBT + XDAS aggregation — supersedes four individual domain SD-CRs",
      "XDSD.2 LONG-CR archival path — 15-year retention, single artifact for all domains",
      "XDSD.3 DoD + NATO annual joint ops evidence mapping",
      "XDSD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "DoD JADC2 annual · NATO AJP 3.3 annual · CJCSI 3710.01C annual · ICS doctrine annual",
  },
];

export default function NucleusCrossDomainOps() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const xdRecord = {
      missionId: "JOINT-OPS-2026-0714",
      domains: ["DRONE", "MARITIME", "VR", "ISR"],
      domainReceipts: {
        drone: true,
        maritime: scenario === "clean",
        vr: true,
        isr: scenario === "clean",
      },
      authoritySync: scenario === "clean",
      jfacc: "JFACC-001",
      timestamp: new Date().toISOString(),
    };
    const xdReceipt = new TextEncoder().encode(JSON.stringify(xdRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, xdReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "XDBT-CR: Maritime + ISR domain receipts absent during joint ops epoch → BDRFT-CR propagated to cross-domain root + EMRG-CR triggered (DoD JADC2)", tag });
    } else {
      setDemoResult({ ok: true, msg: "XDGR-CR accepted: all 4 domain receipts present + authority sync verified (JFACC) — Cross-domain operational governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-XD</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#501–#504 · PREPARING</span>
        <span>PCM-CCCLXXXVIII–CCCXCI</span>
        <span>CROSS-DOMAIN ROOT · GP-#282–#332</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Cross-Domain Operational Sovereignty</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-XD is the top-level governance root for all operational domain chains (GP-#282–332).
            It aggregates the four domain governance roots — DRGR-CR (Drone/UAS), MRGR-CR (Maritime),
            VRGR-CR (VR/Synthetic), ISGR-CR (ISR Intelligence) — into a single GCERT-CR cross-domain
            bridge. Any domain governance gap now propagates directly to the cross-domain root,
            making joint multi-domain readiness a continuously governed dimension under DoD JADC2,
            NATO AJP 3.3, and CJCSI 3710.01C.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            Each domain governance root (DRGR/MRGR/VRGR/ISGR) proves its domain in isolation.
            But a joint operations scenario with a maritime domain gap and an ISR dissemination
            failure is a JADC2 readiness finding — not a cross-domain governance event.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-XD: Joint readiness is assessed in annual JADC2 readiness reviews. Domain
            authority synchronisation gaps surface in post-exercise AARs. Cross-domain governance
            evidence requires four separate annual SD-CR submissions.
            <br />
            <span className="text-primary">After FAM-XD:</span>{" "}
            Any domain receipt gap → XDBT-CR → BDRFT-CR at cross-domain root + EMRG-CR. Authority sync gap → XDAS-CR → AUTH-CR (CJCSI 3710.01C). One XDSD-CR replaces four domain annual submissions.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-isr-intel-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← ISR Intelligence Gov
          </Link>
          <Link href="/nucleus-drone-isr-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Drone &amp; UAS Gov →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Cross-Domain Foundation · GP-#282–#332 · 4 domain governance roots
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            DRGR-CR — Drone &amp; UAS Governance Root (FAM-DRG, GP-#485)
            <br />
            MRGR-CR — Maritime Operations Governance Root (FAM-MAR, GP-#489)
            <br />
            VRGR-CR — VR/Synthetic Domain Governance Root (FAM-VRD, GP-#493)
            <br />
            ISGR-CR — ISR Intelligence Chain Governance Root (FAM-ISR, GP-#497)
            <br /><br />
            XDGR-CR aggregates all four into one cross-domain governance root. XDBT-CR monitors
            concurrent domain coverage. XDAS-CR enforces command authority synchronisation.
            XDSD-CR produces a single annual sovereignty declaration covering all 51 operational
            receipts (GP-#282–332) — one artifact, four domains, all annual compliance satisfied.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-XD Bridge Inventions · GP-#501–#504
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — XDGR-CR &amp; XDBT-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates joint ops cross-domain receipt and multi-domain drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ All 4 domain receipts present + authority sync"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Maritime + ISR domain gaps during joint ops"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">XDGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-XD · 4 bridge inventions · GP-#501–#504 · PCM-CCCLXXXVIII–CCCXCI · stage: preparing</div>
          <div>Foundation: GP-#282–#332 (51 operational inventions, 4 domain roots) · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
