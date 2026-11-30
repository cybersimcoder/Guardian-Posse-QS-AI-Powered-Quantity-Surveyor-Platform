import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "DRGR-CR",
    gp: "GP-#485",
    pcm: "PCM-CCCLXXII",
    title: "Drone & UAS Governance Root",
    summary:
      "Aggregates Drone/UAS/ISR chain heads (GP-#282–303: swarm authorisation, BVLOS, air-sea fusion, vessel-launched drone auth, maritime exclusion zone drone, ISR relay) into a single GCERT-CR bridge. Drone operational receipts are now first-class Nucleus governance events.",
    claims: [
      "DRGR.1 Drone/UAS chain head aggregation — swarm/BVLOS/ASEFR/VLDAR/MEZDR/ISR heads",
      "DRGR.2 Airspace identity binding — UAS tail + waiver + operator identity in governance root",
      "DRGR.3 FAM-ZC cross-reference — SpiderClaw C2 cyber alignment for drone relay",
      "DRGR.4 GCERT-CR reference path — drone operational evidence in governance chain",
    ],
    standards: "14 CFR Part 107 · FAA BVLOS ARC · NATO STANAG 4671 · DoD UAS CONOPS",
  },
  {
    code: "DRBT-CR",
    gp: "GP-#486",
    pcm: "PCM-CCCLXXIII",
    title: "BVLOS Timeline Drift Receipt",
    summary:
      "Chains consecutive BVLOS waiver epochs. BVLOS operations conducted after waiver expiry feed BDRFT-CR; sustained operations without renewed waiver trigger EMRG-CR and AUTH-CR simultaneously. Drone BVLOS operational compliance is now continuously governed.",
    claims: [
      "DRBT.1 BVLOS epoch binding — consecutive waiver coverage",
      "DRBT.2 Waiver expiry check — operation after expiry → BDRFT-CR",
      "DRBT.3 EMRG-CR + AUTH-CR dual trigger on expired BVLOS operation",
      "DRBT.4 DRGR-CR head update on waiver renewal cycle",
    ],
    standards: "14 CFR §107.205 BVLOS waiver · FAA UAS Integration Roadmap · DoD BVLOS CONOPS",
  },
  {
    code: "DRSW-CR",
    gp: "GP-#487",
    pcm: "PCM-CCCLXXIV",
    title: "Drone Swarm Authorization Drift Receipt",
    summary:
      "Chains consecutive swarm authorisation epochs. Swarm missions flown without a current mission-level authorisation receipt trigger AUTH-CR; swarms operating beyond authorised member-count feed BDRFT-CR. Swarm governance is continuously enforced, not post-mission reviewed.",
    claims: [
      "DRSW.1 Swarm epoch binding — consecutive swarm authorisation coverage",
      "DRSW.2 Mission auth cross-check — flight without authorisation → AUTH-CR",
      "DRSW.3 Member-count drift — expansion beyond authorised nodes → BDRFT-CR",
      "DRSW.4 EMRG-CR on authorisation-gap swarm operation",
    ],
    standards: "FAA Part 107 Swarm OPS · NATO STANAG 4586 · DoD Directive 3000.09 LAWS",
  },
  {
    code: "DRSD-CR",
    gp: "GP-#488",
    pcm: "PCM-CCCLXXV",
    title: "Drone & UAS Governance Sovereignty Declaration",
    summary:
      "Annual Drone/UAS governance seal: chains DRGR-CR root + DRBT-CR BVLOS head + DRSW-CR swarm head into a single LONG-CR archival artifact satisfying FAA annual BVLOS waiver reporting, DoD UAS CONOPS annual compliance, and NATO STANAG 4671 annual airworthiness review.",
    claims: [
      "DRSD.1 DRGR + DRBT + DRSW aggregation into sovereignty declaration",
      "DRSD.2 LONG-CR archival path — 15-year retention alignment",
      "DRSD.3 FAA + DoD annual UAS compliance mapping",
      "DRSD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "14 CFR Part 107 annual · FAA UAS Roadmap · DoD UAS CONOPS annual · STANAG 4671",
  },
];

export default function NucleusDroneIsrGov() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const uasRecord = {
      uasTailId: "UAS-GUARDIAN-0714",
      missionType: scenario === "clean" ? "BVLOS-WAIVER" : "BVLOS-EXPIRED",
      waiverExpiry: scenario === "clean" ? new Date(Date.now() + 86400000).toISOString() : new Date(Date.now() - 3600000).toISOString(),
      swarmCount: 4,
      authorisedCount: scenario === "clean" ? 6 : 3,
      timestamp: new Date().toISOString(),
    };
    const drprReceipt = new TextEncoder().encode(JSON.stringify(uasRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, drprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "DRBT-CR: BVLOS waiver expired 1h ago — continued operation triggers BDRFT-CR + EMRG-CR + AUTH-CR (14 CFR §107.205)", tag });
    } else {
      setDemoResult({ ok: true, msg: "DRGR-CR accepted: BVLOS waiver current + swarm count within authorised limit — Drone/UAS governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-DRG</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#485–#488 · PREPARING</span>
        <span>PCM-CCCLXXII–CCCLXXV</span>
        <span>DRONE/ISR BRIDGE · GP-#282–#303</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Drone &amp; UAS Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            The Drone/ISR chain (GP-#282–303) produces cryptographic receipts for every operational
            phase: swarm authorisation, BVLOS waiver compliance, air-sea ISR fusion, vessel-launched
            drone authorisation, maritime exclusion zone enforcement, and ISR relay continuity.
            FAM-DRG bridges the aggregate drone/UAS operational evidence into the Nucleus governance
            chain — making BVLOS compliance and swarm authorisation first-class continuous governance
            dimensions under 14 CFR Part 107, FAA BVLOS ARC, and DoD UAS CONOPS.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            Each drone/ISR receipt proves its operational phase in isolation. But a Nucleus GCERT-CR
            has no path to reference them — an expired BVLOS waiver and an unauthorised swarm expansion
            are post-mission review findings, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-DRG: BVLOS compliance is validated at waiver renewal time. Swarm authorisation
            gaps surface in post-mission AAR. UAS operational evidence is siloed from C2 cyber evidence.
            <br />
            <span className="text-primary">After FAM-DRG:</span>{" "}
            Drone operational receipt → DRGR-CR → GCERT-CR. BVLOS expiry → BDRFT-CR + EMRG-CR + AUTH-CR (14 CFR §107.205). Swarm over-count → BDRFT-CR.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-ai-gov-chain" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← AI Gov Chain
          </Link>
          <Link href="/nucleus-autonomous-update" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Autonomous Update →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Drone/ISR Foundation · GP-#282–#303 · 6 operational domains
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            Drone Swarm Auth (GP-#282–#285) · BVLOS Compliance (GP-#286–#289) · Air-Sea ISR Fusion
            (GP-#290–#293) · Vessel-Launched Drone Auth (GP-#294–#297) · Maritime Exclusion Zone
            Drone (GP-#298–#301) · ISR Relay Continuity (GP-#302–#303)
            <br /><br />
            FAM-DRG aggregates all chain heads into DRGR-CR, then applies continuous epoch-chaining
            for BVLOS timeline and swarm authorisation — the two highest-risk operational dimensions.
            Aligns with SpiderClaw C2 cyber chain (GP-#138–143) for drone C2 link security coverage.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-DRG Bridge Inventions · GP-#485–#488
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — DRGR-CR &amp; DRBT-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates UAS operational receipt and BVLOS timeline drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Valid BVLOS waiver + swarm within limit"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Expired BVLOS waiver (post-expiry ops)"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">DRGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-DRG · 4 bridge inventions · GP-#485–#488 · PCM-CCCLXXII–CCCLXXV · stage: preparing</div>
          <div>Foundation: Drone/ISR chain · GP-#282–#303 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
