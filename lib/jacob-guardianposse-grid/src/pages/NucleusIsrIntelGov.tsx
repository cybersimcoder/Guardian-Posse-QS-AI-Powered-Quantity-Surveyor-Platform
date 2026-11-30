import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "ISGR-CR",
    gp: "GP-#497",
    pcm: "PCM-CCCLXXXIV",
    title: "ISR Intelligence Chain Governance Root",
    summary:
      "Aggregates ISR intelligence domain chain heads (GP-#325–332: ISR tasking, intelligence product receipt, target identification, ISR relay continuity, source validation, dissemination auth) into a single GCERT-CR bridge. ISR intelligence receipts are now first-class Nucleus governance events.",
    claims: [
      "ISGR.1 ISR chain head aggregation — tasking/product/target/relay/source/dissem heads",
      "ISGR.2 ISR product identity binding — mission ID + classification + analyst in governance root",
      "ISGR.3 FAM-DRG + FAM-MAR cross-reference — ISR platform alignment",
      "ISGR.4 GCERT-CR reference path — ISR intelligence evidence in governance chain",
    ],
    standards: "ICD 206 source validation · DCID 1/7 dissemination · NATO STANAG 2511 · DoD ISR CONOPS",
  },
  {
    code: "ISBT-CR",
    gp: "GP-#498",
    pcm: "PCM-CCCLXXXV",
    title: "ISR Tasking Drift Receipt",
    summary:
      "Chains consecutive ISR tasking coverage epochs. Intelligence products produced without a current tasking receipt feed BDRFT-CR; relay continuity gaps — relay receipt absent during an active collection window — trigger EMRG-CR. ISR collection discipline is continuously governed.",
    claims: [
      "ISBT.1 Tasking epoch binding — consecutive ISR coverage verification",
      "ISBT.2 Product cross-check — product without tasking receipt → BDRFT-CR",
      "ISBT.3 EMRG-CR on relay continuity gap",
      "ISBT.4 ISGR-CR head update on tasking cycle renewal",
    ],
    standards: "ICD 206 § collection tasking · DoD ISR CONOPS § relay · NATO STANAG 2511",
  },
  {
    code: "ISDA-CR",
    gp: "GP-#499",
    pcm: "PCM-CCCLXXXVI",
    title: "ISR Dissemination Authorization Receipt",
    summary:
      "Chains consecutive ISR dissemination authorisation epochs. Intelligence products disseminated without a current DCID 1/7-aligned authorisation receipt trigger AUTH-CR; products with source validation gaps feed BDRFT-CR.",
    claims: [
      "ISDA.1 Dissemination epoch binding — consecutive auth coverage",
      "ISDA.2 DCID 1/7 precedence check — dissemination without auth → AUTH-CR",
      "ISDA.3 BDRFT-CR integration — source validation quality dimension",
      "ISDA.4 EMRG-CR on critical dissemination without authorisation",
    ],
    standards: "DCID 1/7 dissemination auth · ICD 206 source validation · DoD TS-SCI policy",
  },
  {
    code: "ISSD-CR",
    gp: "GP-#500",
    pcm: "PCM-CCCLXXXVII",
    title: "ISR Intelligence Sovereignty Declaration",
    summary:
      "Annual ISR governance seal: chains ISGR-CR root + ISBT-CR tasking head + ISDA-CR dissemination head into a single LONG-CR archival artifact satisfying ICD 206 annual compliance, DoD ISR CONOPS annual review, and NATO STANAG 2511 annual ISR standards assessment.",
    claims: [
      "ISSD.1 ISGR + ISBT + ISDA aggregation into sovereignty declaration",
      "ISSD.2 LONG-CR archival path — 15-year retention alignment",
      "ISSD.3 ICD + DoD ISR annual evidence mapping",
      "ISSD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "ICD 206 annual · DoD ISR CONOPS annual · NATO STANAG 2511 annual",
  },
];

export default function NucleusIsrIntelGov() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const isrRecord = {
      missionId: "ISR-2026-0714-007",
      classification: "SECRET",
      analyst: "intel-team@kojie.works",
      taskingReceipt: scenario === "clean",
      disseminationAuth: scenario === "clean",
      relayActive: true,
      timestamp: new Date().toISOString(),
    };
    const isprReceipt = new TextEncoder().encode(JSON.stringify(isrRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, isprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "ISBT-CR: ISR product produced without current tasking receipt → BDRFT-CR triggered; relay continuity gap → EMRG-CR (ICD 206 §)", tag });
    } else {
      setDemoResult({ ok: true, msg: "ISGR-CR accepted: tasking receipt current + dissemination auth verified (DCID 1/7) + relay active — ISR intelligence governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-ISR</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#497–#500 · PREPARING</span>
        <span>PCM-CCCLXXXIV–CCCLXXXVII</span>
        <span>ISR INTELLIGENCE BRIDGE · GP-#325–#332</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">ISR Intelligence Chain Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            The ISR intelligence domain chain (GP-#325–332) produces cryptographic receipts for
            ISR tasking authority, intelligence product provenance, target identification,
            relay continuity, source validation, and dissemination authorisation. FAM-ISR bridges
            all ISR intelligence receipts into the Nucleus governance chain — making collection
            discipline and dissemination authorisation first-class continuous governance dimensions
            under ICD 206, DCID 1/7, DoD ISR CONOPS, and NATO STANAG 2511.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            Each ISR receipt proves its collection or dissemination phase in isolation. But a Nucleus
            GCERT-CR has no path to reference them — an untasked product and a dissemination without
            DCID 1/7 authorisation are intelligence oversight findings, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-ISR: Collection discipline is validated in annual ICD 206 reviews. Dissemination
            auth gaps surface in TS-SCI oversight audits. ISR evidence is siloed from operational
            governance chains.
            <br />
            <span className="text-primary">After FAM-ISR:</span>{" "}
            ISR product receipt → ISGR-CR → GCERT-CR. Untasked product → BDRFT-CR + EMRG-CR. Dissemination without DCID 1/7 auth → AUTH-CR.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-vr-domain-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← VR Domain Gov
          </Link>
          <Link href="/nucleus-cross-domain-ops" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Cross-Domain Ops →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            ISR Intelligence Foundation · GP-#325–#332 · 6 operational domains
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            ISR Tasking (GP-#325–#326) · Intelligence Product (GP-#327) · Target Identification
            (GP-#328) · ISR Relay Continuity (GP-#329) · Source Validation (GP-#330) ·
            Dissemination Auth (GP-#331–#332)
            <br /><br />
            FAM-ISR aggregates all ISR chain heads into ISGR-CR, then applies continuous epoch-chaining
            for collection tasking and dissemination authorisation. Aligns with FAM-DRG (drone ISR
            platform) and FAM-MAR (maritime ISR platform) for cross-platform ISR governance.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-ISR Bridge Inventions · GP-#497–#500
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — ISGR-CR &amp; ISBT-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates ISR product receipt and tasking drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Tasking receipt current + DCID 1/7 auth"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Product without tasking + relay gap"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">ISGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-ISR · 4 bridge inventions · GP-#497–#500 · PCM-CCCLXXXIV–CCCLXXXVII · stage: preparing</div>
          <div>Foundation: ISR intelligence chain · GP-#325–#332 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
