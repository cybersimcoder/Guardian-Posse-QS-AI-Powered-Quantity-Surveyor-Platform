import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Award, AlertTriangle, Info, DollarSign } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-incentive-stack`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: "not a valid number" };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

type State = "WV" | "KY" | "PA" | "OH";

type IncentiveProgram = {
  name: string;
  citation: string;
  type: "sales_tax_exemption" | "property_tax_abatement" | "income_tax_credit" | "grant" | "other";
  qualification: string;
  benefit_pct_of_equip?: number;      // share of qualifying equipment exempted
  benefit_pct_of_total?: number;       // share of total facility value reduced
  duration_yr?: number;
  min_investment_usd?: number;
  min_jobs?: number;
  notes: string;
};

const STATE_PROGRAMS: Record<State, IncentiveProgram[]> = {
  WV: [
    {
      name: "WV High-Tech Manufacturing / Data Center Sales-Use Exemption",
      citation: "W. Va. Code §11-15-9h (data center & high-tech manufacturing); §11-15B-2a",
      type: "sales_tax_exemption",
      qualification: "Certified high-tech / data center business; purchase of computers, servers, networking, software, and related infrastructure.",
      benefit_pct_of_equip: 100,
      notes: "Confirm certification under WV Development Office data-center program. WV state sales/use tax = 6.0%.",
    },
    {
      name: "WV Economic Opportunity Tax Credit (Sec. 11-13Q)",
      citation: "W. Va. Code §11-13Q",
      type: "income_tax_credit",
      qualification: "Qualified investment ≥ $20M creating ≥ 20 new jobs; tiered credit up to 100% offset against corporate income & business franchise tax.",
      duration_yr: 13,
      min_investment_usd: 20_000_000,
      min_jobs: 20,
      notes: "Credit applied over up to 13 years (yr 1 + 12 carryforward).",
    },
  ],
  KY: [
    {
      name: "KY Sales & Use Tax Incentive for Data Centers (KEDFA / HB 372 2022)",
      citation: "KRS 154.34 (Kentucky Business Investment, data-center provisions); HB 372 (2022)",
      type: "sales_tax_exemption",
      qualification: "Data center investing ≥ $450M with ≥ 20 new full-time jobs; sales/use tax exemption on equipment.",
      benefit_pct_of_equip: 100,
      duration_yr: 50,
      min_investment_usd: 450_000_000,
      min_jobs: 20,
      notes: "KY state sales/use tax = 6.0%. Bonded incentive period up to 50 years.",
    },
    {
      name: "KY Business Investment (KBI) Program",
      citation: "KRS 154.32",
      type: "income_tax_credit",
      qualification: "Manufacturing / agribusiness / non-retail service & technology; up to 100% of corporate income tax + wage assessment up to 4%.",
      duration_yr: 10,
      notes: "KBI is the umbrella; data-center carve-out is the dominant lever.",
    },
  ],
  PA: [
    {
      name: "PA Computer Data Center Equipment Sales-Use Tax Exemption",
      citation: "72 P.S. §7204 (47); Act 84 of 2016, amended by Act 25 of 2021",
      type: "sales_tax_exemption",
      qualification: "Qualified Computer Data Center: investment thresholds tiered by county ($25M–$75M) and ≥ 10 new jobs (or 25 in larger counties).",
      benefit_pct_of_equip: 100,
      duration_yr: 25,
      min_investment_usd: 25_000_000,
      min_jobs: 10,
      notes: "PA state sales/use tax = 6.0% (+1% Allegheny, +2% Philadelphia). Annual cap of $5M total program funding raised to $25M under Act 25.",
    },
    {
      name: "PA Keystone Opportunity Zone (KOZ)",
      citation: "73 P.S. §820.101 et seq.",
      type: "property_tax_abatement",
      qualification: "Operating in a designated zone; multiple state and local tax abatements.",
      duration_yr: 10,
      notes: "Geography-dependent; verify zone designation for the specific parcel.",
    },
  ],
  OH: [
    {
      name: "OH Data Center Sales-Use Tax Exemption",
      citation: "R.C. 122.175",
      type: "sales_tax_exemption",
      qualification: "Qualifying data-center business: ≥ $100M capital investment + ≥ $1.5M annual payroll. Tiered (≥ $200M / $5M payroll = full exemption).",
      benefit_pct_of_equip: 100,
      duration_yr: 15,
      min_investment_usd: 100_000_000,
      notes: "OH state sales/use tax = 5.75% (+ local). Negotiated with Ohio Tax Credit Authority.",
    },
    {
      name: "OH Job Creation Tax Credit (JCTC)",
      citation: "R.C. 122.17",
      type: "income_tax_credit",
      qualification: "Refundable credit against CAT (commercial activity tax) for ≥ 10 new jobs and ≥ $660,000 new payroll in 3 yrs.",
      duration_yr: 15,
      min_jobs: 10,
      notes: "Stackable with data-center sales-use exemption.",
    },
    {
      name: "OH Enterprise Zone Property Tax Abatement",
      citation: "R.C. 5709.62–5709.67",
      type: "property_tax_abatement",
      qualification: "Local enterprise-zone agreement; up to 75% (non-school) abatement on real and personal property for up to 10 years.",
      duration_yr: 10,
      notes: "Negotiated with municipality + county; school district approval often required for >75% or >10 yr.",
    },
  ],
};

const STATE_TAX_RATE: Record<State, number> = { WV: 0.06, KY: 0.06, PA: 0.06, OH: 0.0575 };

export default function DataCenterIncentiveStack() {
  const [state, setState] = useState<State>("WV");
  const [total_capex_usd, setTotalCapex] = useState("250000000");
  const [equipment_share_pct, setEquipShare] = useState("60");
  const [annual_property_basis_usd, setPropBasis] = useState("180000000");
  const [property_mill_rate_pct, setMill] = useState("1.8");
  const [annual_income_tax_usd, setIncomeTax] = useState("2500000");
  const [new_jobs, setNewJobs] = useState("25");

  const capR = parseStrict(total_capex_usd);
  const eqR = parseStrict(equipment_share_pct);
  const pbR = parseStrict(annual_property_basis_usd);
  const mR  = parseStrict(property_mill_rate_pct);
  const itR = parseStrict(annual_income_tax_usd);
  const jR  = parseStrict(new_jobs);

  const errs: string[] = [];
  if (!capR.ok || capR.value <= 0) errs.push("CapEx must be > 0");
  if (!eqR.ok || eqR.value < 0 || eqR.value > 100) errs.push("Equipment share must be 0–100");
  if (!pbR.ok || pbR.value < 0) errs.push("Property basis must be ≥ 0");
  if (!mR.ok || mR.value < 0 || mR.value > 10) errs.push("Mill rate must be 0–10");
  if (!itR.ok || itR.value < 0) errs.push("Income tax must be ≥ 0");
  if (!jR.ok || jR.value < 0) errs.push("Jobs must be ≥ 0");

  const result = useMemo(() => {
    if (errs.length > 0) return null;
    const equipment_value = capR.value * (eqR.value / 100);
    const programs = STATE_PROGRAMS[state];
    const taxRate = STATE_TAX_RATE[state];
    const items = programs.map(p => {
      let qualifies = true;
      const reasons: string[] = [];
      if (p.min_investment_usd && capR.value < p.min_investment_usd) { qualifies = false; reasons.push(`requires ≥ $${(p.min_investment_usd / 1e6).toFixed(0)}M investment (have $${(capR.value / 1e6).toFixed(0)}M)`); }
      if (p.min_jobs && jR.value < p.min_jobs) { qualifies = false; reasons.push(`requires ≥ ${p.min_jobs} jobs (have ${jR.value})`); }
      let annual_benefit_usd = 0;
      let one_time_benefit_usd = 0;
      if (p.type === "sales_tax_exemption" && p.benefit_pct_of_equip) {
        one_time_benefit_usd = equipment_value * (p.benefit_pct_of_equip / 100) * taxRate;
      } else if (p.type === "property_tax_abatement") {
        annual_benefit_usd = pbR.value * (mR.value / 100) * 0.75; // assume 75% abatement default
      } else if (p.type === "income_tax_credit") {
        annual_benefit_usd = itR.value;
      }
      const duration = p.duration_yr ?? 1;
      const npv_benefit_usd = qualifies
        ? one_time_benefit_usd + annual_benefit_usd * Math.min(duration, 15) // cap discounted horizon at 15 yr (~7% disc rate flat)
        : 0;
      return { ...p, qualifies, reasons, annual_benefit_usd, one_time_benefit_usd, npv_benefit_usd, duration };
    });
    const total_qualifying_npv = items.filter(i => i.qualifies).reduce((a, i) => a + i.npv_benefit_usd, 0);
    const pct_of_capex = (total_qualifying_npv / capR.value) * 100;
    return { equipment_value, taxRate, items, total_qualifying_npv, pct_of_capex };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, total_capex_usd, equipment_share_pct, annual_property_basis_usd, property_mill_rate_pct, annual_income_tax_usd, new_jobs]);

  const fmtUsd = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}k` : `$${n.toFixed(0)}`;

  return (
    <>
      <SiteMeta
        title="Data Center Incentive Stack (WV / KY / PA / OH) | Kojie"
        description="State-by-state incentive lookup for data center development in West Virginia, Kentucky, Pennsylvania, and Ohio. Sales-use exemptions, property abatements, income tax credits, qualification thresholds, and NPV benefit estimate."
        keywords="data center sales tax exemption, West Virginia data center incentive, Kentucky HB 372, Pennsylvania Act 84 data center, Ohio data center 122.175"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5" /> SITE UNDERWRITING · INCENTIVE STACK
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Incentive<br /><span className="text-primary">Stack</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          State-specific incentive programs for data center development in WV / KY / PA / OH. Computes the NPV benefit
          of the qualifying programs against project CapEx — useful for the Incentive factor in the Site Ranking
          Composite and as a leverage point in tenant lease negotiation.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">State</Label>
              <Select value={state} onValueChange={(v: State) => setState(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="WV">West Virginia</SelectItem>
                  <SelectItem value="KY">Kentucky</SelectItem>
                  <SelectItem value="PA">Pennsylvania</SelectItem>
                  <SelectItem value="OH">Ohio</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">State sales/use tax rate applied: {(STATE_TAX_RATE[state] * 100).toFixed(2)}%</p>
            </div>
            <div>
              <Label className="text-xs">Total facility CapEx [USD]</Label>
              <Input value={total_capex_usd} onChange={e => setTotalCapex(e.target.value)} className={!capR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Equipment share of CapEx [%]</Label>
              <Input value={equipment_share_pct} onChange={e => setEquipShare(e.target.value)} className={!eqR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Servers, networking, switchgear, mech equipment — exempt categories.</p>
            </div>
            <div>
              <Label className="text-xs">Assessed property tax basis [USD/yr]</Label>
              <Input value={annual_property_basis_usd} onChange={e => setPropBasis(e.target.value)} className={!pbR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Property mill rate [%]</Label>
              <Input value={property_mill_rate_pct} onChange={e => setMill(e.target.value)} className={!mR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">e.g. 1.8% = $18 per $1,000 assessed.</p>
            </div>
            <div>
              <Label className="text-xs">Annual state income tax [USD/yr]</Label>
              <Input value={annual_income_tax_usd} onChange={e => setIncomeTax(e.target.value)} className={!itR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">New full-time jobs</Label>
              <Input value={new_jobs} onChange={e => setNewJobs(e.target.value)} className={!jR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Typical hyperscale data center: 25–75 permanent ops jobs.</p>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {errs.join(" · ")}
            </div>
          )}
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <div className="flex items-center gap-2 text-lg font-bold text-primary">
                <DollarSign className="w-5 h-5" />
                NPV of qualifying incentives: {fmtUsd(result.total_qualifying_npv)}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                That is <strong>{result.pct_of_capex.toFixed(1)}%</strong> of project CapEx. State sales/use tax rate {(result.taxRate * 100).toFixed(2)}% applied to ${(result.equipment_value / 1e6).toFixed(0)}M of qualifying equipment.
              </p>
            </div>

            {result.items.map((item, i) => (
              <div key={i} className={`rounded-2xl border p-5 ${item.qualifies ? "border-border bg-card/60" : "border-muted bg-muted/10"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className={`font-semibold ${item.qualifies ? "text-foreground" : "text-muted-foreground"}`}>{item.name}</h3>
                    <p className="text-[11px] font-mono text-muted-foreground">{item.citation}</p>
                  </div>
                  <div className="text-right shrink-0">
                    {item.qualifies
                      ? <span className="text-xs text-emerald-400 font-semibold">QUALIFIES · NPV {fmtUsd(item.npv_benefit_usd)}</span>
                      : <span className="text-xs text-red-400">DOES NOT QUALIFY</span>}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mt-2">{item.qualification}</p>
                {!item.qualifies && item.reasons.length > 0 && (
                  <p className="text-xs text-red-400 mt-2">Gap: {item.reasons.join("; ")}</p>
                )}
                {item.qualifies && (
                  <div className="mt-2 text-xs grid grid-cols-3 gap-2 text-muted-foreground">
                    {item.one_time_benefit_usd > 0 && <div>One-time benefit: <span className="text-foreground font-mono">{fmtUsd(item.one_time_benefit_usd)}</span></div>}
                    {item.annual_benefit_usd > 0 && <div>Annual benefit: <span className="text-foreground font-mono">{fmtUsd(item.annual_benefit_usd)}/yr × {Math.min(item.duration, 15)} yr</span></div>}
                    {item.duration && <div>Duration: <span className="text-foreground font-mono">{item.duration} yr</span></div>}
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground mt-2 italic">{item.notes}</p>
              </div>
            ))}

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Citations &amp; caveats</p>
              <p>· All citations refer to <strong>current statute as of underwriting date</strong>. Programs change — verify with state development agency (WV Development Office, KY Cabinet for Economic Development, PA DCED, JobsOhio) and your transactional counsel before committing.</p>
              <p>· <strong>Local incentives are NOT modeled</strong>: county property abatements, municipal TIF, KOZ designation, enterprise-zone agreements, and utility rider discounts can each match or exceed the state stack. Build site-specific.</p>
              <p>· <strong>NPV cap of 15 years</strong> on annualized benefits is a screening simplification (≈ a flat 7% discount rate over the contract horizon). For full deal economics, run the NOI Valuation Bridge tool and embed the post-incentive opex assumption.</p>
              <p>· <strong>Federal layers not shown</strong>: Opportunity Zone deferral, IRA §48 / §48E ITC for co-located clean power, MACRS bonus depreciation — these stack on top of the state incentives and can be material. Confirm eligibility with tax counsel.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
