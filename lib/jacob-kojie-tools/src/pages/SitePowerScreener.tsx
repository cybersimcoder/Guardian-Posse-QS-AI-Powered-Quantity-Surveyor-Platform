import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Zap, AlertTriangle, CheckCircle, Info, MapPin } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}site-power-screener`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: `not a valid number: "${raw}"` };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

// ISO / RTO interconnection-queue characteristics (LBNL "Queued Up", end-2024 data)
type ISO = "PJM" | "MISO" | "ERCOT" | "SPP" | "CAISO" | "NYISO" | "ISONE";
const ISO_DATA: Record<ISO, { name: string; backlog_GW: number; median_queue_yr: number; queue_state: "frozen" | "transitional" | "open"; note: string }> = {
  PJM:    { name: "PJM Interconnection",                     backlog_GW: 290, median_queue_yr: 5.0, queue_state: "transitional", note: "Cycle-based study (Order 2023). 2023 study completion targeted late 2025; new applications under cluster windows only." },
  MISO:   { name: "Midcontinent ISO",                        backlog_GW: 350, median_queue_yr: 4.5, queue_state: "transitional", note: "Definitive Planning Phase cluster studies; new entries gated annually." },
  ERCOT:  { name: "Electric Reliability Council of Texas",   backlog_GW: 280, median_queue_yr: 2.5, queue_state: "open",         note: "Connect-and-manage; faster but less firm capacity certainty. ERCOT large-load reform pending." },
  SPP:    { name: "Southwest Power Pool",                    backlog_GW: 180, median_queue_yr: 4.0, queue_state: "transitional", note: "Consolidated Planning Process cluster studies underway." },
  CAISO:  { name: "California ISO",                          backlog_GW: 280, median_queue_yr: 5.0, queue_state: "frozen",       note: "2024 queue reform froze new entries pending IPE (Order 2023 compliance)." },
  NYISO:  { name: "New York ISO",                            backlog_GW: 110, median_queue_yr: 4.5, queue_state: "transitional", note: "Class Year-based study, large-generator reform in progress." },
  ISONE:  { name: "ISO New England",                         backlog_GW: 60,  median_queue_yr: 4.5, queue_state: "transitional", note: "Cluster Study Process began 2024." },
};

type SubstationProx = "on-site" | "<1mi" | "1-5mi" | ">5mi";
type Voltage = "138-230" | "345-500" | "765" | "distribution";

export default function SitePowerScreener() {
  const [iso, setIso] = useState<ISO>("PJM");
  const [mw_request, setMw] = useState("50");
  const [online_year, setOnlineYear] = useState("2028");
  const [substation_distance, setSubProx] = useState<SubstationProx>("<1mi");
  const [voltage, setVoltage] = useState<Voltage>("138-230");
  const [existing_load_mva, setExistingMva] = useState("0");
  const [has_executed_LGIA, setHasLGIA] = useState<"yes" | "no">("no");
  const [behind_meter_gen_mw, setBmgMw] = useState("0");

  const mwR = parseStrict(mw_request);
  const yrR = parseStrict(online_year);
  const exR = parseStrict(existing_load_mva);
  const bmgR = parseStrict(behind_meter_gen_mw);
  const errs: string[] = [];
  if (!mwR.ok) errs.push(`MW: ${mwR.reason}`);
  else if (mwR.value <= 0 || mwR.value > 5000) errs.push("MW: must be in (0, 5000]");
  if (!yrR.ok) errs.push(`Year: ${yrR.reason}`);
  else if (yrR.value < 2026 || yrR.value > 2040 || !Number.isInteger(yrR.value)) errs.push("Year: integer 2026–2040");
  if (!exR.ok) errs.push(`Existing MVA: ${exR.reason}`);
  else if (exR.value < 0) errs.push("Existing MVA: cannot be negative");
  if (!bmgR.ok) errs.push(`Behind-meter gen MW: ${bmgR.reason}`);
  else if (bmgR.value < 0) errs.push("Behind-meter gen MW: cannot be negative");

  const score = useMemo(() => {
    if (errs.length > 0) return null;
    const isoMeta = ISO_DATA[iso];
    const yearsAway = Math.max(0, yrR.value - 2026);
    const needed_lead_yr = isoMeta.median_queue_yr;

    // Component scores 0..100 (higher = better)
    // 1) ISO queue capability
    const iso_score =
      isoMeta.queue_state === "frozen" ? 15 :
      isoMeta.queue_state === "transitional" ? 50 : 75;

    // 2) Time-to-power vs queue median (with LGIA bonus)
    const time_score_raw = has_executed_LGIA === "yes"
      ? 95
      : Math.max(0, Math.min(100, 100 - Math.max(0, (needed_lead_yr - yearsAway)) * 30));

    // 3) Substation proximity
    const sub_score: Record<SubstationProx, number> = { "on-site": 95, "<1mi": 80, "1-5mi": 45, ">5mi": 15 };

    // 4) Voltage class adequacy for requested MW
    // Rule of thumb: distribution 12-34.5kV ≤ 30MW; 138-230kV ≤ 600MW; 345-500kV ≤ 1500MW; 765kV ≥ that.
    let v_score = 100;
    if (voltage === "distribution") v_score = mwR.value <= 30 ? 75 : 10;
    else if (voltage === "138-230") v_score = mwR.value <= 600 ? 95 : 50;
    else if (voltage === "345-500") v_score = mwR.value <= 1500 ? 100 : 75;
    else if (voltage === "765")     v_score = 100;

    // 5) Existing load credit (re-use of retired industrial load shortcuts queue)
    const reuse_credit = exR.value > 0 ? Math.min(40, (exR.value / mwR.value) * 100 * 0.5) : 0;

    // 6) Behind-the-meter generation reduces grid dependency
    const bmg_credit = Math.min(25, (bmgR.value / mwR.value) * 100 * 0.4);

    // Weighted composite, weights sum to 1.0
    const composite = Math.min(100, Math.max(0,
      iso_score        * 0.20 +
      time_score_raw   * 0.30 +
      sub_score[substation_distance] * 0.25 +
      v_score          * 0.15 +
      reuse_credit     * 0.05 +
      bmg_credit       * 0.05
    ));
    return {
      iso_score, time_score: time_score_raw, sub_score: sub_score[substation_distance], v_score, reuse_credit, bmg_credit, composite,
      isoMeta, yearsAway, needed_lead_yr,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso, mw_request, online_year, substation_distance, voltage, existing_load_mva, has_executed_LGIA, behind_meter_gen_mw]);

  const verdict = useMemo(() => {
    if (!score) return null;
    if (score.composite >= 75) return { tag: `PASS Gate G1 — MW certainty score ${score.composite.toFixed(0)}/100`, cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle };
    if (score.composite >= 55) return { tag: `CONDITIONAL — MW certainty score ${score.composite.toFixed(0)}/100. Specific gating items must be remediated before site control.`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", Icon: AlertTriangle };
    return { tag: `FAIL Gate G1 — MW certainty score ${score.composite.toFixed(0)}/100. Site is not likely to deliver requested MW by ${yrR.value || "target"}.`, cls: "text-red-400 bg-red-400/10 border-red-400/30", Icon: AlertTriangle };
  }, [score, yrR.value]);

  const flags = useMemo(() => {
    if (!score) return [] as string[];
    const f: string[] = [];
    if (score.isoMeta.queue_state === "frozen") f.push(`${score.isoMeta.name} queue is FROZEN — no new generator interconnection applications accepted until reform completes.`);
    if (has_executed_LGIA === "no" && score.yearsAway < score.needed_lead_yr) f.push(`Online date is ${score.needed_lead_yr - score.yearsAway} yr inside the median ${score.isoMeta.name} queue (${score.needed_lead_yr.toFixed(1)} yr). Without an executed LGIA, MW will not be available on time.`);
    if (substation_distance === ">5mi") f.push("Substation > 5 mi: utility-side transmission tap typically adds $5–15M and 18+ months. Often kills brownfield economics.");
    if (voltage === "distribution" && (mwR.ok && mwR.value > 30)) f.push(`Distribution-class service (≤34.5 kV) is inadequate for ${mwR.value} MW. Site requires transmission-level interconnection.`);
    if (bmgR.ok && bmgR.value > 0 && bmgR.value < mwR.value * 0.5) f.push(`Behind-the-meter generation only covers ${((bmgR.value / mwR.value) * 100).toFixed(0)}% of load — useful for ride-through, not for queue avoidance.`);
    if (exR.ok && exR.value > mwR.value) f.push(`Existing site load (${exR.value} MVA) ≥ request — pursue load-modification / interconnection-customer status rather than new-generator queue.`);
    return f;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, has_executed_LGIA, substation_distance, voltage, mwR.value, bmgR.value, exR.value]);

  return (
    <>
      <SiteMeta
        title="Site Power Screener — MW Certainty / Interconnection Gate G1 | Kojie"
        description="Score a candidate site for power-availability certainty (Gate G1): ISO/RTO queue state, queue median lead time, substation proximity, voltage class, behind-the-meter generation, and existing industrial load credit. Based on LBNL Queued Up 2024 data."
        keywords="data center interconnection queue, PJM MISO ERCOT queue, MW certainty, FERC Order 2023, LBNL Queued Up, site power screening, behind the meter generation"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5" /> SITE UNDERWRITING · GATE G1 (MW CERTAINTY)
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Site Power<br /><span className="text-primary">Screener</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Power is the bottleneck. This tool scores a site's ability to deliver the requested MW by the target online
          date, using ISO/RTO queue state (LBNL <em>Queued Up</em> 2024), median queue lead times under FERC Order 2023
          cluster-study reforms, substation proximity, voltage class, and credit for existing industrial load or
          behind-the-meter generation.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">ISO / RTO</Label>
              <Select value={iso} onValueChange={(v: ISO) => setIso(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ISO_DATA).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.name} · {v.backlog_GW} GW backlog · {v.median_queue_yr.toFixed(1)} yr median</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">MW requested</Label>
              <Input value={mw_request} onChange={e => setMw(e.target.value)} className={!mwR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Target online year</Label>
              <Input value={online_year} onChange={e => setOnlineYear(e.target.value)} className={!yrR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Substation proximity</Label>
              <Select value={substation_distance} onValueChange={(v: SubstationProx) => setSubProx(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="on-site">On-site / property boundary</SelectItem>
                  <SelectItem value="<1mi">&lt; 1 mile</SelectItem>
                  <SelectItem value="1-5mi">1–5 miles</SelectItem>
                  <SelectItem value=">5mi">&gt; 5 miles</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Available service voltage</Label>
              <Select value={voltage} onValueChange={(v: Voltage) => setVoltage(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="distribution">Distribution (≤34.5 kV)</SelectItem>
                  <SelectItem value="138-230">138 / 161 / 230 kV</SelectItem>
                  <SelectItem value="345-500">345 / 500 kV</SelectItem>
                  <SelectItem value="765">765 kV</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Executed LGIA (Large Generator Interconnection Agreement) for site?</Label>
              <Select value={has_executed_LGIA} onValueChange={(v: "yes" | "no") => setHasLGIA(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">No — must enter queue</SelectItem>
                  <SelectItem value="yes">Yes — site has executed LGIA / load interconnection</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Existing site load (MVA)</Label>
              <Input value={existing_load_mva} onChange={e => setExistingMva(e.target.value)} className={!exR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Industrial load being retired or modified — often allows load-modification path instead of new queue.</p>
            </div>
            <div>
              <Label className="text-xs">Behind-the-meter generation (MW)</Label>
              <Input value={behind_meter_gen_mw} onChange={e => setBmgMw(e.target.value)} className={!bmgR.ok ? "border-red-500" : ""} />
              <p className="text-[11px] text-muted-foreground mt-1">Co-located gas / renewable / storage that reduces grid import.</p>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {errs.join(" · ")}
            </div>
          )}
        </div>

        {score && verdict && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${verdict.cls}`}>
              <div className="flex items-center gap-2 text-lg font-bold">
                <verdict.Icon className="w-5 h-5" /> {verdict.tag}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {score.isoMeta.name}: <strong>{score.isoMeta.backlog_GW} GW backlog</strong>, median queue {score.isoMeta.median_queue_yr.toFixed(1)} yr — {score.isoMeta.note}
              </p>
            </div>

            {flags.length > 0 && (
              <div className="rounded-2xl border border-yellow-400/30 bg-yellow-400/5 p-5">
                <p className="text-xs font-mono text-yellow-400 uppercase tracking-widest mb-2 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> Gating items</p>
                <ul className="text-sm text-foreground space-y-1.5">
                  {flags.map((f, i) => <li key={i}>· {f}</li>)}
                </ul>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Component scores</p>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  <Row label="ISO/RTO queue state (20%)"           value={`${score.iso_score.toFixed(0)}/100`} />
                  <Row label="Time-to-power vs queue median (30%)" value={`${score.time_score.toFixed(0)}/100`} />
                  <Row label="Substation proximity (25%)"          value={`${score.sub_score.toFixed(0)}/100`} />
                  <Row label="Voltage class adequacy (15%)"        value={`${score.v_score.toFixed(0)}/100`} />
                  <Row label="Existing load reuse credit (5%)"     value={`${score.reuse_credit.toFixed(0)}/100`} />
                  <Row label="Behind-meter generation credit (5%)" value={`${score.bmg_credit.toFixed(0)}/100`} />
                  <tr className="font-bold text-foreground border-t-2 border-border">
                    <td className="py-2">Composite MW certainty</td>
                    <td className="py-2 text-right font-mono">{score.composite.toFixed(0)} / 100</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Methodology &amp; sources</p>
              <p>· <strong>Queue backlog &amp; lead times</strong>: LBNL <em>Queued Up: Characteristics of Power Plants Seeking Transmission Interconnection</em> (end-2024 dataset, published 2025). Total US queue ≈ 2,300 GW of generation + storage.</p>
              <p>· <strong>FERC Order 2023</strong> (2023) mandates cluster-study reform across all ISOs/RTOs. Several are in "frozen" or "transitional" states while reforms implement; this affects whether new applications are accepted at all.</p>
              <p>· <strong>LGIA</strong>: a site with an executed Large Generator Interconnection Agreement (or equivalent large-load interconnection) is approximately queue-immune for the executed capacity. Major time-to-power score bonus.</p>
              <p>· <strong>Load-modification path</strong>: re-using interconnected industrial load (retiring smelters, paper mills, etc.) can bypass new-generator queue entirely. Existing load &gt; requested MW gets prioritized treatment.</p>
              <p>· <strong>This is a screen, not a queue study.</strong> A passing score warrants a formal feasibility study (FS) and System Impact Study (SIS) with the utility. A failing score should kill the site before any further diligence spend.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="py-2 text-muted-foreground">{label}</td>
      <td className="py-2 text-right font-mono text-foreground">{value}</td>
    </tr>
  );
}
