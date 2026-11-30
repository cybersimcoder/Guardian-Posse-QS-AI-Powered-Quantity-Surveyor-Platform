import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { TrendingUp, AlertTriangle, CheckCircle, Info, DollarSign } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-noi-valuation-bridge`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: `not a valid number: "${raw}"` };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

function fmtUsd(n: number) {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

export default function DataCenterNOIValuationBridge() {
  // Phased capacity
  const [phase1_mw, setPhase1Mw]     = useState("15");
  const [phase2_mw, setPhase2Mw]     = useState("35");
  const [phase3_mw, setPhase3Mw]     = useState("50");
  const [capex_per_mw_usd, setCapex] = useState("9500000");

  // Revenue / NOI
  const [lease_rate_kw_mo, setLease] = useState("180");
  const [opex_pct_of_rev, setOpex]   = useState("28");
  const [lease_up_months, setLeaseUp] = useState("18");

  // Cap rates
  const [cap_low_pct,  setCapLow]  = useState("5.0");
  const [cap_mid_pct,  setCapMid]  = useState("6.5");
  const [cap_high_pct, setCapHigh] = useState("8.0");

  const fields = { phase1_mw, phase2_mw, phase3_mw, capex_per_mw_usd, lease_rate_kw_mo, opex_pct_of_rev, lease_up_months, cap_low_pct, cap_mid_pct, cap_high_pct };
  const parsed: Record<keyof typeof fields, ReturnType<typeof parseStrict>> = {
    phase1_mw: parseStrict(phase1_mw),
    phase2_mw: parseStrict(phase2_mw),
    phase3_mw: parseStrict(phase3_mw),
    capex_per_mw_usd: parseStrict(capex_per_mw_usd),
    lease_rate_kw_mo: parseStrict(lease_rate_kw_mo),
    opex_pct_of_rev: parseStrict(opex_pct_of_rev),
    lease_up_months: parseStrict(lease_up_months),
    cap_low_pct: parseStrict(cap_low_pct),
    cap_mid_pct: parseStrict(cap_mid_pct),
    cap_high_pct: parseStrict(cap_high_pct),
  };
  const errs: string[] = [];
  for (const [k, r] of Object.entries(parsed)) {
    if (!r.ok) { errs.push(`${k}: ${r.reason}`); continue; }
    if (r.value < 0) errs.push(`${k}: must be ≥ 0`);
  }
  if (parsed.opex_pct_of_rev.ok && (parsed.opex_pct_of_rev.value > 100)) errs.push("opex %: must be ≤ 100");
  if (parsed.cap_low_pct.ok && parsed.cap_mid_pct.ok && parsed.cap_high_pct.ok) {
    if (!(parsed.cap_low_pct.value < parsed.cap_mid_pct.value && parsed.cap_mid_pct.value < parsed.cap_high_pct.value))
      errs.push("cap rates: must be strictly increasing low → mid → high");
  }
  if (parsed.lease_up_months.ok && (parsed.lease_up_months.value > 60 || parsed.lease_up_months.value < 1)) errs.push("lease-up months: must be in [1, 60]");

  const result = useMemo(() => {
    if (errs.length > 0) return null;
    const phases = [parsed.phase1_mw.value, parsed.phase2_mw.value, parsed.phase3_mw.value];
    const total_mw = phases.reduce((a, b) => a + b, 0);
    const capex_per_mw = parsed.capex_per_mw_usd.value;
    const lease_per_kw_mo = parsed.lease_rate_kw_mo.value;
    const opex_frac = parsed.opex_pct_of_rev.value / 100;
    const stabilized_revenue = total_mw * 1000 * lease_per_kw_mo * 12;     // $/yr
    const stabilized_opex    = stabilized_revenue * opex_frac;             // $/yr
    const stabilized_noi     = stabilized_revenue - stabilized_opex;       // $/yr
    const capex_phase = phases.map(mw => mw * capex_per_mw);
    const capex_total = capex_phase.reduce((a, b) => a + b, 0);
    // Stabilized valuation under three cap rates
    const val_low  = stabilized_noi / (parsed.cap_low_pct.value / 100);
    const val_mid  = stabilized_noi / (parsed.cap_mid_pct.value / 100);
    const val_high = stabilized_noi / (parsed.cap_high_pct.value / 100);
    // Yield-on-cost (development yield)
    const yoc_mid  = stabilized_noi / capex_total;
    const dev_spread_bps = (yoc_mid - parsed.cap_mid_pct.value / 100) * 10000;
    // Phase-1-only proof scenario (what the deck calls "make the bridge credible")
    const p1_revenue = phases[0] * 1000 * lease_per_kw_mo * 12;
    const p1_noi     = p1_revenue * (1 - opex_frac);
    const p1_capex   = capex_phase[0];
    const p1_yoc     = p1_noi / p1_capex;
    return {
      phases, total_mw, capex_per_mw, capex_phase, capex_total,
      stabilized_revenue, stabilized_opex, stabilized_noi,
      val_low, val_mid, val_high,
      yoc_mid, dev_spread_bps,
      p1_revenue, p1_noi, p1_capex, p1_yoc,
      lease_up_months: parsed.lease_up_months.value,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase1_mw, phase2_mw, phase3_mw, capex_per_mw_usd, lease_rate_kw_mo, opex_pct_of_rev, lease_up_months, cap_low_pct, cap_mid_pct, cap_high_pct]);

  const verdict = useMemo(() => {
    if (!result) return null;
    if (result.dev_spread_bps >= 250) return { tag: `BANKABLE — development spread ${result.dev_spread_bps.toFixed(0)} bps over mid-cap (≥ 250 bps target)`, cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle };
    if (result.dev_spread_bps >= 100) return { tag: `MARGINAL — development spread ${result.dev_spread_bps.toFixed(0)} bps over mid-cap (target ≥ 250 bps)`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", Icon: AlertTriangle };
    return { tag: `NOT INVESTABLE — development spread ${result.dev_spread_bps.toFixed(0)} bps over mid-cap is below institutional hurdle`, cls: "text-red-400 bg-red-400/10 border-red-400/30", Icon: AlertTriangle };
  }, [result]);

  return (
    <>
      <SiteMeta
        title="Data Center NOI → Valuation Bridge (cap-rate sensitivity) | Kojie"
        description="Build the NOI-to-valuation bridge for a phased data center investment: phased CapEx, lease rate per kW-month, opex ratio, lease-up window, and a three-point cap-rate sensitivity (5% / 6.5% / 8%) with yield-on-cost and development spread vs market cap."
        keywords="data center NOI, data center valuation, cap rate, yield on cost, development spread, AI data center underwriting, phased CapEx S-curve"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5" /> SITE UNDERWRITING · NOI BRIDGE
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          NOI → Valuation<br /><span className="text-primary">Bridge</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Translates phased capacity (MW per phase) and a per-kW-month lease rate into stabilized NOI, then valuation
          under low / mid / high cap-rate scenarios. Computes development yield-on-cost and the spread vs market cap —
          the bankability test institutional capital actually applies.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2">Phased capacity (MW per phase)</p>
            <div className="grid grid-cols-3 gap-4">
              <div><Label className="text-xs">Phase 1</Label><Input value={phase1_mw} onChange={e => setPhase1Mw(e.target.value)} className={!parsed.phase1_mw.ok ? "border-red-500" : ""} /></div>
              <div><Label className="text-xs">Phase 2</Label><Input value={phase2_mw} onChange={e => setPhase2Mw(e.target.value)} className={!parsed.phase2_mw.ok ? "border-red-500" : ""} /></div>
              <div><Label className="text-xs">Phase 3</Label><Input value={phase3_mw} onChange={e => setPhase3Mw(e.target.value)} className={!parsed.phase3_mw.ok ? "border-red-500" : ""} /></div>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">Set later phases to 0 to model a single-phase deal.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">All-in facility CapEx [$/MW]</Label>
              <Input value={capex_per_mw_usd} onChange={e => setCapex(e.target.value)} className={!parsed.capex_per_mw_usd.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Pull this directly from the CapEx per MW tool. Excludes tenant compute.</p>
            </div>
            <div>
              <Label className="text-xs">Lease rate [$ / kW-month]</Label>
              <Input value={lease_rate_kw_mo} onChange={e => setLease(e.target.value)} className={!parsed.lease_rate_kw_mo.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">CBRE Q1 2025 NA wholesale: $150–$220 / kW-mo for new 250+ kW deals; AI training premium can exceed $250.</p>
            </div>
            <div>
              <Label className="text-xs">Opex as % of revenue</Label>
              <Input value={opex_pct_of_rev} onChange={e => setOpex(e.target.value)} className={!parsed.opex_pct_of_rev.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Typical stabilized wholesale colo: 20–35% (power passed through; staff, maintenance, taxes, insurance).</p>
            </div>
            <div>
              <Label className="text-xs">Lease-up window [months]</Label>
              <Input value={lease_up_months} onChange={e => setLeaseUp(e.target.value)} className={!parsed.lease_up_months.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Months from commissioning to stabilized occupancy (typically 12–24 with pre-lease).</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2">Cap-rate scenarios</p>
            <div className="grid grid-cols-3 gap-4">
              <div><Label className="text-xs">Low (compression)</Label><Input value={cap_low_pct} onChange={e => setCapLow(e.target.value)} /><p className="text-[11px] text-muted-foreground mt-1">% — e.g. 5.0</p></div>
              <div><Label className="text-xs">Mid (market)</Label><Input value={cap_mid_pct} onChange={e => setCapMid(e.target.value)} /><p className="text-[11px] text-muted-foreground mt-1">% — e.g. 6.5</p></div>
              <div><Label className="text-xs">High (distressed)</Label><Input value={cap_high_pct} onChange={e => setCapHigh(e.target.value)} /><p className="text-[11px] text-muted-foreground mt-1">% — e.g. 8.0</p></div>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {errs.join(" · ")}
            </div>
          )}
        </div>

        {result && verdict && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${verdict.cls}`}>
              <div className="flex items-center gap-2 text-lg font-bold">
                <verdict.Icon className="w-5 h-5" />
                {verdict.tag}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Yield-on-cost (development yield): <strong>{(result.yoc_mid * 100).toFixed(2)}%</strong> vs mid-market cap {parsed.cap_mid_pct.value.toFixed(2)}%.
                Institutional development hurdle is typically <strong>150–250 bps</strong> spread; below that, the deal does not pay for execution risk.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5" /> Phased CapEx</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {result.phases.map((mw, i) => (
                    <Row key={i} label={`Phase ${i + 1} — ${mw} MW`} value={`${fmtUsd(result.capex_phase[i])}  (${fmtUsd(result.capex_per_mw)}/MW)`} />
                  ))}
                  <tr className="font-bold text-foreground border-t-2 border-border">
                    <td className="py-2">Total — {result.total_mw} MW</td>
                    <td className="py-2 text-right font-mono">{fmtUsd(result.capex_total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Stabilized economics (at full lease-up)</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label="Annual revenue"  value={`${fmtUsd(result.stabilized_revenue)}/yr`} />
                  <Row label="Annual opex"     value={`${fmtUsd(result.stabilized_opex)}/yr`} />
                  <Row label="Stabilized NOI"  value={`${fmtUsd(result.stabilized_noi)}/yr`} highlight />
                  <Row label="Development yield-on-cost (NOI / total CapEx)" value={`${(result.yoc_mid * 100).toFixed(2)}%`} />
                  <Row label="Spread vs market cap" value={`${result.dev_spread_bps.toFixed(0)} bps`} highlight />
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Valuation bridge — three cap rates</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label={`Low cap (${parsed.cap_low_pct.value.toFixed(2)}%) — compression`}   value={fmtUsd(result.val_low)} />
                  <Row label={`Mid cap (${parsed.cap_mid_pct.value.toFixed(2)}%) — market`}         value={fmtUsd(result.val_mid)} highlight />
                  <Row label={`High cap (${parsed.cap_high_pct.value.toFixed(2)}%) — distressed`}   value={fmtUsd(result.val_high)} />
                  <Row label="Implied value creation vs CapEx (mid)" value={`${fmtUsd(result.val_mid - result.capex_total)}  (${(((result.val_mid - result.capex_total) / result.capex_total) * 100).toFixed(0)}%)`} />
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Phase 1 proof point (gate for scale capital)</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label={`Phase 1 CapEx (${result.phases[0]} MW)`} value={fmtUsd(result.p1_capex)} />
                  <Row label="Phase 1 stabilized NOI"                   value={`${fmtUsd(result.p1_noi)}/yr`} />
                  <Row label="Phase 1 yield-on-cost"                    value={`${(result.p1_yoc * 100).toFixed(2)}%`} highlight />
                </tbody>
              </table>
              <p className="text-[11px] text-muted-foreground mt-2">Phase 1 is the operating proof point. Until its YOC is demonstrated, the multi-phase valuation is upside framing, not underwriting.</p>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Methodology &amp; sources</p>
              <p>· <strong>Wholesale lease rates</strong>: CBRE <em>North America Data Center Trends</em> (H1 2025); JLL <em>2026 Global Data Center Outlook</em>. AI training tenants pay materially more for power-rich, liquid-cooled capacity.</p>
              <p>· <strong>Cap rates</strong>: Green Street and CBRE-IM data center cap-rate surveys 2024–2025; stabilized hyperscale assets traded 4.5–6.5%, value-add 7.0–9.0%.</p>
              <p>· <strong>Yield-on-cost (YOC)</strong> = stabilized NOI / total CapEx. Development spread = YOC − market cap. Institutional capital typically requires <strong>150–250 bps</strong> of spread to compensate for execution risk; this tool flags &lt; 100 bps as not investable.</p>
              <p>· <strong>Lease-up not discounted</strong>: this is a stabilized snapshot. For a full IRR model with discount rate, ramp, and refinance, use a project-controls schedule package. The lease-up window field exists to allow consistent ramp modeling externally.</p>
              <p>· <strong>Pair this tool with</strong> the CapEx per MW estimator (for the denominator), the AI Rack Density &amp; Cooling sizer (for tenantability gate), and the Diligence Gate Tracker (to confirm Gates G1–G3 before underwriting NOI).</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <tr>
      <td className="py-2 text-muted-foreground">{label}</td>
      <td className={`py-2 text-right font-mono ${highlight ? "text-yellow-400 font-bold" : "text-foreground"}`}>{value}</td>
    </tr>
  );
}
