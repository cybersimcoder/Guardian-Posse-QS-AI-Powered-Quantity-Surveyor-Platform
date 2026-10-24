import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Network, AlertTriangle, ShieldAlert, FileCheck2, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_425, PATENT_426, PATENT_427, PATENT_428 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface OtChainHeads { ndr: string; dmz: string; ewt: string; zef: string; itb: string; iam: string }
interface ZoneEvent { zone: string; from: number; to: number; crossing: boolean; ewtTag: string }
interface OtResult {
  scenario: "nominal" | "breach";
  site: string; system: string;
  chainHeads: OtChainHeads;
  zoneEvents: ZoneEvent[];
  kwwDrift: number; indrHead: string; indrFlag: boolean;
  csirHead: string;
  otgrRoot: string; gcertRef: string;
  otsdSeal: string;
  ms: number;
}

async function runOtGov(scenario: "nominal" | "breach"): Promise<OtResult> {
  const t0 = performance.now();
  const site = "substation-alpha-2026-Q3";
  const system = "OT-SCADA-GRID-CTRL-01";

  // FAM-ND chain heads
  const ndr = await h(`ndr:site=${site}:threat=none:ics-baseline=ok`);
  const dmz = await h(`dmz:site=${site}:rules=16:violations=${scenario === "breach" ? 1 : 0}`);
  const ewt = await h(`ewt:site=${site}:watchdog-epoch=1:crossing=${scenario === "breach"}`);
  const zef = await h(`zef:site=${site}:zone-assertion=ok:micro-seg=active`);
  // FAM-IT bridge heads
  const itb = await h(`itb:site=${site}:dmz-fw=compliant:ias-sync=ok`);
  const iam = await h(`iam:site=${site}:role-binding=engineer:mfa=totp`);
  const chainHeads: OtChainHeads = { ndr, dmz, ewt, zef, itb, iam };

  // Zone crossing events (Purdue L0–L4)
  const zoneData = scenario === "breach"
    ? [{ zone: "L0→L2", crossing: false }, { zone: "L2→L3", crossing: true }, { zone: "L3→L4", crossing: false }]
    : [{ zone: "L0→L2", crossing: false }, { zone: "L2→L3", crossing: false }, { zone: "L3→L4", crossing: false }];
  let prevEwt = ewt;
  const zoneEvents: ZoneEvent[] = await Promise.all(zoneData.map(async (z, i) => {
    const ewtTag = await h(`ewt-epoch:prev=${prevEwt}:zone=${z.zone}:crossing=${z.crossing}:t=${i}`);
    prevEwt = ewtTag;
    return { zone: z.zone, from: i, to: i + 1, crossing: z.crossing, ewtTag };
  }));
  const kwwDrift = scenario === "breach" ? 0.7341 : 0.9812;
  const indrFlag = zoneEvents.some(e => e.crossing);
  const indrHead = await h(`indr:ewt-head=${prevEwt}:zef=${zef}:kww=${kwwDrift}:flag=${indrFlag}`);

  // CSIR-CR (cross-layer incident root)
  const csirHead = await h(`csir:ndr=${ndr}:dmz=${dmz}:severity=${scenario === "breach" ? "HIGH" : "NONE"}:sector=NERC-CIP`);

  // OTGR-CR + GCERT-CR
  const otgrRoot = await h(`otgr:ndr=${ndr}:dmz=${dmz}:ewt=${ewt}:zef=${zef}:itb=${itb}:iam=${iam}:site=${site}`);
  const gcertRef = await h(`gcert-evidence:otgr=${otgrRoot}:site=${site}`);

  // OTSD-CR annual seal
  const otsdSeal = await h(`otsd:otgr=${otgrRoot}:indr=${indrHead}:csir=${csirHead}:period=2026-Q3:sector=NERC-CIP`);

  return { scenario, site, system, chainHeads, zoneEvents, kwwDrift, indrHead, indrFlag, csirHead, otgrRoot, gcertRef, otsdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-ND", pcm: "PCM-CIX–CXII", gp: "GP-#218–221", title: "OT Network Defense", desc: "NDR detection, DMZ enforcement, EWT zone watchdog, ZEF zero-trust enforcement for Purdue L0–L4." },
  { fam: "FAM-IT", pcm: "PCM-CXXIX–CXXXII", gp: "GP-#234–237", title: "IT/OT Bridge", desc: "DMZ firewall, IAM role binding, data-exchange framing, remote-access sovereignty for IT/OT convergence zones." },
  { fam: "OT-L2", pcm: "PCM-OT-I–III", gp: "OT Compliance", title: "OT Compliance L2", desc: "Purdue topology map, 16-rule firewall policy, 10-item segmentation checklist, CNTA live receipt." },
];

const FAM_OT = [
  { pcm: "PCM-CCCXII", id: "OTGR-CR", gp: "GP-#425", patent: PATENT_425, icon: Network, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "OT/ICS Governance Root",
    subtitle: "Aggregates FAM-ND network defense + FAM-IT bridge heads + Purdue zone map into a single GCERT-CR bridge — ICS AI in the governance chain for the first time",
    what: "FAM-ND (NDR/DMZ/EWT/ZEF, GP-#218–#221) and FAM-IT (DMZ/IAM/DXF/RAS, GP-#234–#237) produce zone-segmentation, EWT watchdog, DMZ enforcement, and IT/OT IAM receipts. No primitive aggregates them into a Nucleus governance root. OTGR-CR is that root: binds FAM-ND network defense chain heads + FAM-IT bridge heads + OT Compliance L2 zone map into a single GCERT-CR bridge. Power grid SCADA, water treatment control, gas pipeline AI — for the first time their operational receipts are part of a governance chain that can be authorised by AUTH-CR and archived in LONG-CR.",
    claims: ["OTGR.1 — FAM-ND aggregation (NDR/DMZ/EWT/ZEF chain heads)", "OTGR.2 — FAM-IT aggregation (IT/OT bridge heads)", "OTGR.3 — Purdue-zone binding (L0–L4 topology in governance root)", "OTGR.4 — GCERT-CR reference path (ICS AI in governance chain)"],
    standards: ["IEC 62443 · NIST SP 800-82r3 · NERC CIP · EU NIS2 Annex I", "EU AI Act Annex III (critical infrastructure AI) · NIST AI RMF GOVERN"] },
  { pcm: "PCM-CCCXIII", id: "INDR-CR", gp: "GP-#426", patent: PATENT_426, icon: AlertTriangle, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Industrial Network Drift Receipt",
    subtitle: "Chains consecutive EWT watchdog epochs + ZEF boundary events, KWW-weighted, feeds BDRFT-CR — unauthorized zone crossing triggers EMRG-CR",
    what: "The EWT watchdog (PCM-CXI) detects cross-zone anomalies. The ZEF zero-trust enforcement receipt (PCM-CXII) records zone boundary crossing events. But each anomaly is an isolated event — there is no primitive that chains these into a continuous governance receipt feeding BDRFT-CR. INDR-CR chains consecutive EWT epochs and ZEF boundary events, applies KWW decay for idle-period amplification, and feeds into BDRFT-CR as an ICS network health dimension. An unauthorized L2→L3 crossing is now a provable governance event that triggers EMRG-CR with zone-aware severity, not a silent SIEM alert.",
    claims: ["INDR.1 — EWT epoch binding (consecutive watchdog coverage)", "INDR.2 — ZEF event aggregation (zone boundary crossing chain)", "INDR.3 — KWW-weighted drift (idle-time amplification)", "INDR.4 — BDRFT-CR + EMRG-CR integration with zone-aware severity"],
    standards: ["IEC 62443-3-3 SR 1.3/SR 5.1 · NERC CIP-007/010", "NIST SP 800-82r3 · ICS-CERT Advisory baseline"] },
  { pcm: "PCM-CCCXIV", id: "CSIR-CR", gp: "GP-#427", patent: PATENT_427, icon: ShieldAlert, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Critical Sector Incident Root",
    subtitle: "Cross-layer incident root: OT-layer NDR/DMZ + IT-layer SIT/REP heads, sector-aware severity gate, EMRG-CR trigger for ICS incidents spanning both layers",
    what: "The NDR detection receipt (PCM-CIX) and DMZ enforcement receipt (PCM-CX) capture OT-layer intrusion and segmentation events. FAM-DA (WAN/SIT/REP/SYN) records distributed system health. But ICS incidents span both OT and IT layers — no primitive produces a cross-layer incident root that escalates to EMRG-CR with sector-appropriate severity. CSIR-CR chains NDR-CR + DMZ-CR (OT layer) + SIT-CR/REP-CR (IT layer) into a cross-layer incident root. Severity is sector-aware: NERC CIP events, IEC 62443 security levels, and NIST 800-82 impact tiers each gate a different EMRG-CR trigger level. The first cross-layer OT/IT incident governance primitive with Nucleus chain integration.",
    claims: ["CSIR.1 — OT layer aggregation (NDR + DMZ heads)", "CSIR.2 — IT layer binding (SIT + REP heads)", "CSIR.3 — sector-aware severity gate (NERC/IEC/NIST tier mapping)", "CSIR.4 — EMRG-CR trigger with cross-layer incident root"],
    standards: ["IEC 62443 · NIST SP 800-82r3 · NERC CIP-008", "EU NIS2 Art. 21/23 · EU AI Act Art. 9 incident escalation"] },
  { pcm: "PCM-CCCXV", id: "OTSD-CR", gp: "GP-#428", patent: PATENT_428, icon: FileCheck2, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "OT Sovereignty Declaration",
    subtitle: "Annual ICS/OT governance seal: OTGR + INDR + CSIR in one LONG-CR artifact — NERC CIP / IEC 62443 / NIST 800-82 evidence bundle",
    what: "OTGR-CR, INDR-CR, and CSIR-CR together prove ICS governance across network defense, drift monitoring, and incident response. But regulated ICS/SCADA operators require an annual declaration artifact — a cryptographic proof that the deployed OT AI system maintained governance across the full reporting period. OTSD-CR is that seal: chains OTGR-CR root + INDR-CR drift head + CSIR-CR incident head into a single LONG-CR archival artifact. Sector-specific compliance evidence maps OTSD-CR into NERC CIP · IEC 62443 · NIST 800-82 regulatory evidence bundles. An OT compliance auditor can verify OTSD-CR in one check without reviewing hundreds of raw operational logs.",
    claims: ["OTSD.1 — OTGR + INDR + CSIR aggregation (full OT posture seal)", "OTSD.2 — LONG-CR archival path (annual OT governance archive)", "OTSD.3 — sector compliance mapping (NERC/IEC/NIST evidence bundle)", "OTSD.4 — ZKAG-CR tiered disclosure (OT posture without topology reveal)"],
    standards: ["NERC CIP-002/007/010/013 · IEC 62443 · NIST SP 800-82r3", "EU NIS2 Art. 21 · CISA ICS-CERT Baseline · EU AI Act Annex III"] },
];

type Tab = "zones" | "drift" | "incident" | "seal";

function OtGovDemo() {
  const [result, setResult] = useState<OtResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"nominal" | "breach">("nominal");
  const [tab, setTab] = useState<Tab>("zones");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runOtGov(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "zones", label: "Zone Events" }, { id: "drift", label: "INDR Drift" },
    { id: "incident", label: "CSIR Root" }, { id: "seal", label: "OTSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["nominal", "breach"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "nominal" ? "Nominal (no crossing)" : "Zone Breach (L2→L3)"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run OT Gov Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "breach" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "breach" ? "⚠ ZONE BREACH" : "✓ NOMINAL"}
            </span>
            <span>·</span><span>{result.site}</span>
            <span>·</span><span>{result.ms}ms</span>
          </div>
          <div className="flex gap-2 flex-wrap">
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded text-[13px] font-mono border transition-colors ${tab === t.id ? "bg-primary/20 border-primary/50 text-primary" : "border-border/30 text-muted-foreground hover:border-primary/30"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="rounded-lg bg-background/60 border border-border/30 p-4 font-mono text-[13px] space-y-2">
            {tab === "zones" && (
              <>
                <div className="text-muted-foreground mb-2">Purdue Zone Crossing Events:</div>
                {result.zoneEvents.map((z, i) => (
                  <div key={i} className={`flex items-center gap-3 ${z.crossing ? "text-red-400" : "text-green-400"}`}>
                    <span>{z.crossing ? "⚠" : "✓"}</span>
                    <span className="w-16">{z.zone}</span>
                    <span className="text-muted-foreground">EWT-epoch: {z.ewtTag}</span>
                    {z.crossing && <span className="text-red-400 font-semibold">UNAUTHORIZED</span>}
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2 space-y-1">
                  {Object.entries(result.chainHeads).map(([k, v]) => (
                    <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                  ))}
                </div>
              </>
            )}
            {tab === "drift" && (
              <>
                <div className="text-muted-foreground mb-2">INDR-CR Industrial Network Drift:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">KWW weight</span><span className={result.kwwDrift < 0.85 ? "text-amber-300" : "text-green-400"}>{result.kwwDrift.toFixed(4)}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Drift flag</span><span className={result.indrFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.indrFlag ? "TRUE → BDRFT-CR EVENT" : "false"}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">INDR head</span><span className="text-primary/80">{result.indrHead}</span></div>
                {result.indrFlag && <div className="text-amber-300 mt-1">→ EMRG-CR triggered (zone-aware severity: HIGH)</div>}
              </>
            )}
            {tab === "incident" && (
              <>
                <div className="text-muted-foreground mb-2">CSIR-CR Cross-Layer Incident Root:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">OT: NDR</span><span className="text-primary/80">{result.chainHeads.ndr}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">OT: DMZ</span><span className="text-primary/80">{result.chainHeads.dmz}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">CSIR root</span><span className="text-primary/80">{result.csirHead}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Sector</span><span className="text-cyan-300">NERC CIP (grid)</span></div>
                {result.scenario === "breach" && <div className="text-red-400 mt-1">→ EMRG-CR triggered — NERC CIP-008 incident severity: HIGH</div>}
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">OTGR-CR → GCERT-CR → OTSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">OTGR root</span><span className="text-primary/80">{result.otgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">OTSD seal</span><span className="text-violet-400 font-semibold">{result.otsdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Period</span><span className="text-green-400">2026-Q3 → LONG-CR archive</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_425 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusOtGov() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        {/* breadcrumb */}
        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {[["FAM-OT", null], ["GUARDIAN POSSE IP", null], ["GP-#425–#428 · PREPARING", null], ["PCM-CCCXII–CCCXV", null]].map(([label], i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        {/* hero */}
        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">OT/ICS AI Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-ND (network defense) and FAM-IT (IT/OT bridge) produce zone-level receipts for every Purdue layer. FAM-OT bridges all of them into the Nucleus governance chain — making power grid, water treatment, and gas pipeline AI governable for the first time.
          </p>
        </div>

        {/* integration gap */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-ND receipts prove network defense at the Purdue layer level. FAM-IT receipts prove IT/OT convergence integrity. But a Nucleus GCERT-CR has no way to reference them — there is no bridge receipt that aggregates ICS operational evidence into the governance chain.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-OT:</span> SCADA/ICS AI deployments operate with zero Nucleus governance chain. "We have ICS security" is a policy claim, not a cryptographic fact.</div>
            <div><span className="text-primary">After FAM-OT:</span> OTGR-CR → GCERT-CR → AUTH-CR. Power grid, water treatment, and pipeline AI are governed, authorisable, and archivable.</div>
          </div>
        </div>

        {/* prev / next */}
        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-embedded-ai"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Embedded AI Gov</span></Link>
          <Link href="/nucleus-codec-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Codec Gov →</span></Link>
        </div>

        {/* foundation accordion */}
        <div>
          <button onClick={() => setFoundOpen(v => !v)}
            className="w-full flex items-center justify-between py-3 text-left group">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">OT Defense & Bridge Foundation <span className="text-sm font-normal text-muted-foreground">· 3 evidence families</span></div>
              <div className="text-xs text-muted-foreground font-mono">FAM-ND · FAM-IT · OT Compliance L2</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[110px]">
                    <span className="text-[13px] font-mono text-primary border border-primary/30 px-1.5 py-0.5 rounded">{f.fam}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.gp}</span>
                  </div>
                  <div>
                    <div className="font-medium text-sm mb-1">{f.title}</div>
                    <div className="text-xs text-muted-foreground">{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* FAM-OT inventions */}
        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-OT — Four OT Governance Bridge Inventions</h2>
          {FAM_OT.map(inv => {
            const Icon = inv.icon;
            const isOpen = open === inv.id;
            return (
              <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg} transition-colors`}>
                <button className="w-full p-5 flex items-start gap-4 text-left" onClick={() => setOpen(isOpen ? null : inv.id)}>
                  <div className={`mt-0.5 p-2 rounded-lg border ${inv.border} ${inv.bg}`}><Icon className={`w-5 h-5 ${inv.color}`} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.color}`}>{inv.pcm}</span>
                      <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                      <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                      <PatentBadge p={inv.patent} />
                    </div>
                    <div className="font-semibold text-sm">{inv.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{inv.subtitle}</div>
                  </div>
                  <ChevronRight className={`w-4 h-4 mt-1 text-muted-foreground flex-shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 space-y-4 border-t border-border/20 pt-4">
                    <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs font-semibold mb-2 text-foreground/70">Claims</div>
                        <ul className="space-y-1">{inv.claims.map((c, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><ArrowRight className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary/50" />{c}</li>)}</ul>
                      </div>
                      <div>
                        <div className="text-xs font-semibold mb-2 text-foreground/70">Standards</div>
                        <ul className="space-y-1">{inv.standards.map((s, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500/60" />{s}</li>)}</ul>
                      </div>
                    </div>
                    <button
                      className="text-[13px] font-mono text-primary hover:text-primary/70 underline underline-offset-2 transition-colors"
                      onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
                    >
                      Bridge Structural Brief ↗
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Live demo */}
        <div className="space-y-3">
          <h2 className="text-2xl font-bold">Live Web Crypto Demo</h2>
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain running in your browser — no server. Switch scenarios to see zone breach governance events.</p>
          <OtGovDemo />
        </div>

        {/* Patent summary */}
        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-OT</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_OT.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · patents GP-#425–#428 · PCM-CCCXII–CCCXV · stage: preparing
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
