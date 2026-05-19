import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, AlertTriangle, CheckCircle, Info, DollarSign } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-capex-per-mw`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: `not a valid number (no commas or units): "${raw}"` };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

type ShellState = "powered-shell" | "industrial-bare" | "needs-demolition";
type SubstationState = "on-site" | "<1mi" | "1-5mi" | ">5mi";
type CoolingTier = "air" | "rdhx" | "dlc" | "immersion";

const SHELL_BASE_USD_PER_MW: Record<ShellState, number> = {
  "powered-shell": 1_200_000,
  "industrial-bare": 2_800_000,
  "needs-demolition": 4_500_000,
};
const ELEC_RETROFIT_USD_PER_MW: Record<SubstationState, number> = {
  "on-site": 600_000,
  "<1mi": 1_400_000,
  "1-5mi": 3_100_000,
  ">5mi": 6_800_000,
};
const COOLING_USD_PER_MW: Record<CoolingTier, { capex: number; label: string; pueTarget: number }> = {
  air:        { capex: 1_400_000, label: "Air (CRAC/CRAH, ≤30 kW/rack)",          pueTarget: 1.55 },
  rdhx:       { capex: 2_100_000, label: "Rear-door HX (≤50 kW/rack)",            pueTarget: 1.35 },
  dlc:        { capex: 3_200_000, label: "Direct liquid (cold plate, ≤180 kW)",   pueTarget: 1.20 },
  immersion:  { capex: 4_500_000, label: "Immersion (single/two-phase, ≤250 kW)", pueTarget: 1.08 },
};
const WHITE_SPACE_USD_PER_MW = 1_500_000;
const SECURITY_LIFE_SAFETY_USD_PER_MW = 600_000;
const NETWORK_DCIM_USD_PER_MW = 450_000;
const SOFT_COSTS_PCT = 0.12;
const CONTINGENCY_PCT = 0.10;

const NEW_BUILD_BASELINE_USD_PER_MW = 11_300_000; // JLL 2026 Global DC Outlook

export default function DataCenterCapexPerMW() {
  const [mw, setMw] = useState("25");
  const [shell, setShell] = useState<ShellState>("industrial-bare");
  const [substation, setSubstation] = useState<SubstationState>("<1mi");
  const [cooling, setCooling] = useState<CoolingTier>("dlc");
  const [siteAcqUsd, setSiteAcqUsd] = useState("8000000");
  const [remediationUsd, setRemediationUsd] = useState("0");
  const [permittingUsd, setPermittingUsd] = useState("1500000");

  const mwR = parseStrict(mw);
  const acqR = parseStrict(siteAcqUsd);
  const remR = parseStrict(remediationUsd);
  const perR = parseStrict(permittingUsd);
  const errs: string[] = [];
  if (!mwR.ok) errs.push(`MW: ${mwR.reason}`);
  else if (mwR.value <= 0 || mwR.value > 1000) errs.push("MW: must be in (0, 1000]");
  if (!acqR.ok) errs.push(`Site acquisition: ${acqR.reason}`);
  else if (acqR.value < 0) errs.push("Site acquisition: cannot be negative");
  if (!remR.ok) errs.push(`Remediation: ${remR.reason}`);
  else if (remR.value < 0) errs.push("Remediation: cannot be negative");
  if (!perR.ok) errs.push(`Permitting: ${perR.reason}`);
  else if (perR.value < 0) errs.push("Permitting: cannot be negative");

  const result = useMemo(() => {
    if (errs.length > 0) return null;
    const MW = mwR.value;
    const shell_usd      = SHELL_BASE_USD_PER_MW[shell] * MW;
    const electrical_usd = ELEC_RETROFIT_USD_PER_MW[substation] * MW;
    const cooling_usd    = COOLING_USD_PER_MW[cooling].capex * MW;
    const white_usd      = WHITE_SPACE_USD_PER_MW * MW;
    const secLS_usd      = SECURITY_LIFE_SAFETY_USD_PER_MW * MW;
    const net_usd        = NETWORK_DCIM_USD_PER_MW * MW;
    const hard_usd = shell_usd + electrical_usd + cooling_usd + white_usd + secLS_usd + net_usd;
    const site_usd = acqR.value + remR.value + perR.value;
    const subtotal = hard_usd + site_usd;
    const soft_usd        = subtotal * SOFT_COSTS_PCT;
    const contingency_usd = (subtotal + soft_usd) * CONTINGENCY_PCT;
    const total_usd       = subtotal + soft_usd + contingency_usd;
    const usd_per_mw      = total_usd / MW;
    const new_build_total = NEW_BUILD_BASELINE_USD_PER_MW * MW;
    const delta_usd       = total_usd - new_build_total;
    const delta_pct       = (delta_usd / new_build_total) * 100;
    return {
      MW, shell_usd, electrical_usd, cooling_usd, white_usd, secLS_usd, net_usd,
      hard_usd, site_usd, soft_usd, contingency_usd, total_usd, usd_per_mw,
      new_build_total, delta_usd, delta_pct,
      pueTarget: COOLING_USD_PER_MW[cooling].pueTarget,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mw, shell, substation, cooling, siteAcqUsd, remediationUsd, permittingUsd]);

  const verdict = useMemo(() => {
    if (!result) return null;
    if (result.usd_per_mw <= NEW_BUILD_BASELINE_USD_PER_MW * 0.75)
      return { tag: "STRONG retrofit advantage (≥25% under new-build)", cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle };
    if (result.usd_per_mw <= NEW_BUILD_BASELINE_USD_PER_MW * 0.95)
      return { tag: "Material retrofit advantage (5–25% under new-build)", cls: "text-primary bg-primary/10 border-primary/30", Icon: CheckCircle };
    if (result.usd_per_mw <= NEW_BUILD_BASELINE_USD_PER_MW * 1.10)
      return { tag: "Parity with new-build — retrofit advantage is speed/time-to-power only", cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", Icon: AlertTriangle };
    return { tag: "WARNING — retrofit exceeds new-build CapEx. Re-scope or reject site.", cls: "text-red-400 bg-red-400/10 border-red-400/30", Icon: AlertTriangle };
  }, [result]);

  const fmtUsd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  const fmtMUsd = (n: number) => `$${(n / 1e6).toFixed(2)}M`;

  return (
    <>
      <SiteMeta
        title="Data Center CapEx per MW — Retrofit vs New-Build | Kojie"
        description="Estimate retrofit data center CapEx per MW (shell, electrical, cooling, white space, soft costs, contingency) and compare against the JLL 2026 $11.3M/MW new-build baseline."
        keywords="data center CapEx per MW, retrofit data center cost, JLL data center cost, AI data center CapEx, brownfield datacenter underwriting"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" /> SITE UNDERWRITING · GATE G2
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Data Center<br /><span className="text-primary">CapEx per MW</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Build a defensible $/MW estimate for a retrofit data center and benchmark it against the JLL 2026 new-build
          baseline of $11.3M/MW (Global Data Center Outlook). Separates site/shell, electrical retrofit, cooling
          (air → immersion), white-space build-out, security/life-safety, network/DCIM, soft costs (12%), and
          contingency (10%).
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Phase 1 capacity [MW]</Label>
              <Input value={mw} onChange={e => setMw(e.target.value)} className={!mwR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Typical first-phase brownfield module: 10–25 MW.</p>
            </div>
            <div>
              <Label className="text-xs">Site acquisition [USD]</Label>
              <Input value={siteAcqUsd} onChange={e => setSiteAcqUsd(e.target.value)} className={!acqR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Land + existing shell + substation rights.</p>
            </div>
            <div>
              <Label className="text-xs">Shell condition</Label>
              <Select value={shell} onValueChange={(v: ShellState) => setShell(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="powered-shell">Powered shell (former hyperscaler / colo)</SelectItem>
                  <SelectItem value="industrial-bare">Industrial shell (warehouse / mill)</SelectItem>
                  <SelectItem value="needs-demolition">Needs partial demolition</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Substation / interconnection</Label>
              <Select value={substation} onValueChange={(v: SubstationState) => setSubstation(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="on-site">On-site or property boundary</SelectItem>
                  <SelectItem value="<1mi">&lt; 1 mile from utility yard</SelectItem>
                  <SelectItem value="1-5mi">1–5 miles (new feeder required)</SelectItem>
                  <SelectItem value=">5mi">&gt; 5 miles (long transmission tap)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Cooling architecture</Label>
              <Select value={cooling} onValueChange={(v: CoolingTier) => setCooling(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(COOLING_USD_PER_MW).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label} · target PUE {v.pueTarget.toFixed(2)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">Drives ~12–35% of total CapEx; high-density AI requires DLC or immersion.</p>
            </div>
            <div>
              <Label className="text-xs">Environmental remediation [USD]</Label>
              <Input value={remediationUsd} onChange={e => setRemediationUsd(e.target.value)} className={!remR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Phase II ESA findings, asbestos abatement, soil/groundwater per CERCLA/RCRA scope.</p>
            </div>
            <div>
              <Label className="text-xs">Permitting + community [USD]</Label>
              <Input value={permittingUsd} onChange={e => setPermittingUsd(e.target.value)} className={!perR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Zoning, public hearings, traffic/noise studies, incentive negotiation.</p>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" />
              {errs.join(" · ")}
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
                Estimated all-in CapEx: <strong>{fmtMUsd(result.total_usd)}</strong> for {result.MW} MW
                → <strong>{fmtMUsd(result.usd_per_mw)} / MW</strong>.
                JLL 2026 new-build baseline: $11.30M / MW
                ({result.delta_pct >= 0 ? "+" : ""}{result.delta_pct.toFixed(1)}% vs baseline).
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">CapEx stack</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label="Site acquisition + shell rights" value={fmtUsd(acqR.value)} />
                  <Row label="Environmental remediation"        value={fmtUsd(remR.value)} />
                  <Row label="Permitting + community"           value={fmtUsd(perR.value)} />
                  <Row label="Shell upgrades"                   value={fmtUsd(result.shell_usd)}      sub={`${fmtUsd(SHELL_BASE_USD_PER_MW[shell])}/MW`} />
                  <Row label="Electrical (utility tap → switchgear)" value={fmtUsd(result.electrical_usd)} sub={`${fmtUsd(ELEC_RETROFIT_USD_PER_MW[substation])}/MW`} />
                  <Row label="Cooling system"                   value={fmtUsd(result.cooling_usd)}    sub={`${fmtUsd(COOLING_USD_PER_MW[cooling].capex)}/MW`} />
                  <Row label="White-space build-out"            value={fmtUsd(result.white_usd)}      sub={`${fmtUsd(WHITE_SPACE_USD_PER_MW)}/MW`} />
                  <Row label="Security + life-safety"           value={fmtUsd(result.secLS_usd)}      sub={`${fmtUsd(SECURITY_LIFE_SAFETY_USD_PER_MW)}/MW`} />
                  <Row label="Network + DCIM"                   value={fmtUsd(result.net_usd)}        sub={`${fmtUsd(NETWORK_DCIM_USD_PER_MW)}/MW`} />
                  <Row label="Soft costs (A&E, PM, legal) — 12%" value={fmtUsd(result.soft_usd)} />
                  <Row label="Contingency — 10%"                value={fmtUsd(result.contingency_usd)} />
                  <tr className="font-bold text-foreground border-t-2 border-border">
                    <td className="py-2">Total facility CapEx (excl. compute stack)</td>
                    <td className="py-2 text-right font-mono">{fmtMUsd(result.total_usd)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Benchmark vs new-build</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label={`Retrofit total (${result.MW} MW)`}            value={fmtMUsd(result.total_usd)} />
                  <Row label={`JLL 2026 new-build at $11.3M/MW (${result.MW} MW)`} value={fmtMUsd(result.new_build_total)} />
                  <Row label="Δ vs new-build" value={`${result.delta_usd >= 0 ? "+" : ""}${fmtMUsd(result.delta_usd)} (${result.delta_pct >= 0 ? "+" : ""}${result.delta_pct.toFixed(1)}%)`} highlight />
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Methodology &amp; sources</p>
              <p>· <strong>New-build baseline</strong>: JLL <em>2026 Global Data Center Outlook</em> reports a global average construction cost of <strong>$11.3M/MW</strong>; CBRE quotes <strong>$10–12M/MW</strong> in prime US markets (shell, MEP, cooling, fit-out). This tool uses $11.3M/MW as the benchmark for the verdict band.</p>
              <p>· <strong>Compute stack EXCLUDED</strong>: GPU/CPU servers, storage, networking gear, and tenant IT belong in a separate procurement underwriting. Conflating them with facility CapEx destroys the retrofit/new-build comparison.</p>
              <p>· <strong>Electrical retrofit</strong> scales aggressively with substation distance because new feeders, easements, and utility-side switchgear can exceed $5M/mile for 138 kV. Sites &gt; 5 miles from a substation usually fail Gate G2 even before MW certainty (Gate G1) is checked.</p>
              <p>· <strong>Cooling target PUE</strong> is the design-point used in the NOI bridge tool. Air-cooled retrofits cap at ≈30 kW/rack; AI training workloads (e.g. NVIDIA GB200 NVL72 at 132 kW/rack) require DLC or immersion.</p>
              <p>· Soft costs and contingency are applied as percentages, not bottoms-up — appropriate for screen-level underwriting, not GMP estimation.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <tr>
      <td className="py-2 text-muted-foreground">
        {label}{sub && <span className="ml-2 text-[11px] text-muted-foreground/70">({sub})</span>}
      </td>
      <td className={`py-2 text-right font-mono ${highlight ? "text-yellow-400 font-bold" : "text-foreground"}`}>{value}</td>
    </tr>
  );
}
