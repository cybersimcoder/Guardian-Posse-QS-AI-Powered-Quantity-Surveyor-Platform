import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "MRGR-CR",
    gp: "GP-#489",
    pcm: "PCM-CCCLXXVI",
    title: "Maritime Operations Governance Root",
    summary:
      "Aggregates Maritime domain chain heads (GP-#304–315: maritime patrol, vessel tracking, port security, sea-lane enforcement, coastal surveillance, AIS compliance) into a single GCERT-CR bridge. Maritime operational receipts are now first-class Nucleus governance events.",
    claims: [
      "MRGR.1 Maritime chain head aggregation — patrol/tracking/port/sea-lane/AIS heads",
      "MRGR.2 Vessel identity binding — MMSI + flag state + operator in governance root",
      "MRGR.3 FAM-DRG cross-reference — maritime drone domain alignment",
      "MRGR.4 GCERT-CR reference path — maritime ops evidence in governance chain",
    ],
    standards: "IMO SOLAS Ch. V · USCG 33 CFR Part 164 · NATO STANAG 4697 · IMO AIS Resolution",
  },
  {
    code: "MRBT-CR",
    gp: "GP-#490",
    pcm: "PCM-CCCLXXVII",
    title: "Maritime Patrol Drift Receipt",
    summary:
      "Chains consecutive maritime patrol coverage epochs. Patrol gaps — AIS-declared coverage zones lacking a patrol verification receipt — feed BDRFT-CR. Sustained gaps in high-risk sea lanes trigger EMRG-CR. Maritime patrol compliance is continuously governed.",
    claims: [
      "MRBT.1 Patrol epoch binding — consecutive coverage verification",
      "MRBT.2 AIS gap check — coverage zone without patrol receipt → BDRFT-CR",
      "MRBT.3 EMRG-CR on high-risk lane gaps",
      "MRBT.4 MRGR-CR head update on patrol renewal",
    ],
    standards: "IMO SOLAS Ch. V Reg. 19 · USCG 33 CFR Part 164 · IMO MSC.1/Circ.1371",
  },
  {
    code: "MRPA-CR",
    gp: "GP-#491",
    pcm: "PCM-CCCLXXVIII",
    title: "Port Access Verification Receipt",
    summary:
      "Chains consecutive port access authorisation epochs. Vessels that berth without a current port-state control (PSC) clearance receipt trigger AUTH-CR; expired ISPS code declarations in the port access chain feed BDRFT-CR.",
    claims: [
      "MRPA.1 PSC epoch binding — consecutive port clearance coverage",
      "MRPA.2 ISPS cross-check — berth without PSC clearance → AUTH-CR",
      "MRPA.3 BDRFT-CR integration — port access quality as governance dimension",
      "MRPA.4 EMRG-CR on critical port access violations",
    ],
    standards: "IMO SOLAS Ch. XI-2 / ISPS Code · USCG 33 CFR Part 104 · EU Reg. 725/2004",
  },
  {
    code: "MRSD-CR",
    gp: "GP-#492",
    pcm: "PCM-CCCLXXIX",
    title: "Maritime Sovereignty Declaration",
    summary:
      "Annual Maritime governance seal: chains MRGR-CR root + MRBT-CR patrol head + MRPA-CR port access head into a single LONG-CR archival artifact satisfying IMO annual compliance, USCG annual port security review, and NATO STANAG 4697 annual operational assessment.",
    claims: [
      "MRSD.1 MRGR + MRBT + MRPA aggregation into sovereignty declaration",
      "MRSD.2 LONG-CR archival path — 15-year retention alignment",
      "MRSD.3 IMO + USCG annual evidence mapping",
      "MRSD.4 ZKAG-CR tiered disclosure gate",
    ],
    standards: "IMO SOLAS annual · USCG 33 CFR Part 104 annual · NATO STANAG 4697 annual",
  },
];

export default function NucleusMaritimeGov() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const maritimeRecord = {
      mmsi: "366998520",
      flagState: "USA",
      portOfCall: "Port of Houston",
      aisStatus: scenario === "clean" ? "AIS_ACTIVE" : "AIS_GAP",
      pscClearance: scenario === "clean",
      patrolCoverage: scenario === "clean" ? "VERIFIED" : "GAP_DETECTED",
      timestamp: new Date().toISOString(),
    };
    const mrprReceipt = new TextEncoder().encode(JSON.stringify(maritimeRecord));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, mrprReceipt);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "MRBT-CR: AIS coverage gap detected in high-risk sea lane → BDRFT-CR + EMRG-CR triggered (IMO SOLAS Ch. V Reg. 19)", tag });
    } else {
      setDemoResult({ ok: true, msg: "MRGR-CR accepted: patrol coverage verified + PSC clearance current + AIS active — Maritime governance receipt valid", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-primary font-semibold">FAM-MAR</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#489–#492 · PREPARING</span>
        <span>PCM-CCCLXXVI–CCCLXXIX</span>
        <span>MARITIME OPS BRIDGE · GP-#304–#315</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Maritime Operations Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            The Maritime domain chain (GP-#304–315) produces cryptographic receipts for maritime
            patrol coverage, vessel tracking, port security, sea-lane enforcement, coastal
            surveillance, and AIS compliance. FAM-MAR bridges all maritime operational receipts
            into the Nucleus governance chain — making patrol completeness and port access
            verification first-class continuous governance dimensions under IMO SOLAS, USCG
            33 CFR Part 104, and NATO STANAG 4697.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-primary">The integration gap</h2>
          <p className="text-sm text-muted-foreground">
            Each maritime receipt proves its operational phase in isolation. But a Nucleus GCERT-CR
            has no path to reference them — an AIS coverage gap and a vessel berthing without PSC
            clearance are port-state control write-ups, not governance events.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-MAR: Patrol coverage is validated during IMO PSC inspections. AIS gaps
            surface in annual flag-state reviews. Port access violations are USCG enforcement items.
            <br />
            <span className="text-primary">After FAM-MAR:</span>{" "}
            Maritime receipt → MRGR-CR → GCERT-CR. AIS gap → BDRFT-CR + EMRG-CR. Berth without PSC clearance → AUTH-CR (ISPS Code).
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-drone-isr-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Drone &amp; UAS Gov
          </Link>
          <Link href="/nucleus-vr-domain-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            VR Domain Gov →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Maritime Foundation · GP-#304–#315 · 6 operational domains
          </h2>
          <div className="rounded-xl border border-border/40 bg-card/20 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            Maritime Patrol (GP-#304–#307) · Vessel Tracking (GP-#308–#309) · Port Security
            (GP-#310–#311) · Sea-Lane Enforcement (GP-#312–#313) · Coastal Surveillance /
            AIS Compliance (GP-#314–#315)
            <br /><br />
            FAM-MAR aggregates all maritime chain heads into MRGR-CR, then applies continuous
            epoch-chaining for patrol drift and port access — the two highest-risk maritime
            governance dimensions. Aligns with FAM-DRG for vessel-launched drone operations.
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-MAR Bridge Inventions · GP-#489–#492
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
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — MRGR-CR &amp; MRBT-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates maritime operational receipt and patrol drift check.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Patrol verified + PSC clearance current"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ AIS gap in high-risk sea lane"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">MRGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-MAR · 4 bridge inventions · GP-#489–#492 · PCM-CCCLXXVI–CCCLXXIX · stage: preparing</div>
          <div>Foundation: Maritime domain chain · GP-#304–#315 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
