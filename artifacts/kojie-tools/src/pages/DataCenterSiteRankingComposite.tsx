import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { BarChart2, AlertTriangle, CheckCircle, Info, Trash2, Plus } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-site-ranking-composite`;

// Six factors from the deck (slide 11): MW certainty × retrofit readiness × fiber × community × tenant demand × incentive.
// Geometric mean (not arithmetic) deliberately — a fatal zero in any single dimension kills the site, which is the
// "do not rank by land cost alone" principle.
type Factor = "mw" | "retrofit" | "fiber" | "community" | "tenant" | "incentive";
const FACTOR_META: Record<Factor, { label: string; help: string }> = {
  mw:        { label: "MW certainty",      help: "From Site Power Screener composite. Frozen-queue sites should be entered as low / zero." },
  retrofit:  { label: "Retrofit readiness", help: "Inverse of $/MW from CapEx tool. 100 = retrofit beats new-build by ≥ 25%; 0 = exceeds new-build." },
  fiber:     { label: "Fiber & latency",   help: "From Fiber & Carrier Proximity tool. ≥ 3 carriers within 1 mi and ≤ 10 ms to nearest cloud region scores high." },
  community: { label: "Community permission", help: "Local zoning, public hearings, recent project approvals/denials, tax-base appetite." },
  tenant:    { label: "Tenant demand",     help: "Verified LOIs, hyperscaler tours, regional AI tenant pipeline. Speculative builds score low." },
  incentive: { label: "Incentive value",   help: "From Incentive Stack tool. NPV of state/local exemptions and credits, normalized to project basis." },
};

const PRESETS: Record<string, { label: string; scores: Record<Factor, number> }> = {
  blank:        { label: "Blank (enter manually)",                 scores: { mw: 50, retrofit: 50, fiber: 50, community: 50, tenant: 50, incentive: 50 } },
  wv_industrial:{ label: "WV — legacy industrial corridor",        scores: { mw: 65, retrofit: 75, fiber: 45, community: 75, tenant: 35, incentive: 60 } },
  ky_logistics: { label: "KY — manufacturing & logistics belt",    scores: { mw: 60, retrofit: 65, fiber: 60, community: 70, tenant: 50, incentive: 80 } },
  pa_redev:     { label: "PA — industrial redevelopment site",     scores: { mw: 55, retrofit: 60, fiber: 75, community: 50, tenant: 65, incentive: 90 } },
  oh_growth:    { label: "OH — major data-center growth market",   scores: { mw: 45, retrofit: 55, fiber: 85, community: 50, tenant: 90, incentive: 75 } },
};

type Site = { id: string; name: string; scores: Record<Factor, number> };

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parse0to100(s: string): number | null {
  const r = (s ?? "").trim();
  if (!STRICT_NUM.test(r)) return null;
  const v = Number(r);
  if (!isFinite(v) || v < 0 || v > 100) return null;
  return v;
}

export default function DataCenterSiteRankingComposite() {
  const [sites, setSites] = useState<Site[]>([
    { id: "a", name: "Site A — WV industrial", scores: { ...PRESETS.wv_industrial.scores } },
    { id: "b", name: "Site B — OH growth",     scores: { ...PRESETS.oh_growth.scores } },
  ]);
  const [hardKill, setHardKill] = useState("20"); // any single factor below this hard-kills the site

  function addSite() {
    const id = String(Date.now()).slice(-6);
    setSites(s => [...s, { id, name: `Site ${String.fromCharCode(65 + s.length)}`, scores: { ...PRESETS.blank.scores } }]);
  }
  function removeSite(id: string) { setSites(s => s.filter(x => x.id !== id)); }
  function applyPreset(id: string, presetKey: string) {
    const p = PRESETS[presetKey]; if (!p) return;
    setSites(s => s.map(x => x.id === id ? { ...x, scores: { ...p.scores } } : x));
  }
  function setScore(id: string, factor: Factor, raw: string) {
    setSites(s => s.map(x => {
      if (x.id !== id) return x;
      const v = parse0to100(raw);
      return { ...x, scores: { ...x.scores, [factor]: v ?? x.scores[factor] } };
    }));
  }
  function setName(id: string, raw: string) {
    setSites(s => s.map(x => x.id === id ? { ...x, name: raw } : x));
  }

  const killR = parse0to100(hardKill);
  const killThreshold = killR ?? 20;

  const ranked = useMemo(() => {
    return sites.map(s => {
      const vals = Object.values(s.scores);
      // Geometric mean — penalizes weak dimensions harshly. Use (v + 1)/101 to avoid log(0).
      const gm = Math.exp(vals.reduce((a, v) => a + Math.log((v + 1) / 101), 0) / vals.length) * 101 - 1;
      const arithmetic = vals.reduce((a, v) => a + v, 0) / vals.length;
      const minFactor = Object.entries(s.scores).reduce((acc, [k, v]) => v < acc.v ? { k: k as Factor, v } : acc, { k: "mw" as Factor, v: 101 });
      const isKilled = minFactor.v < killThreshold;
      return { ...s, geometric: gm, arithmetic, minFactor, isKilled };
    }).sort((a, b) => {
      if (a.isKilled !== b.isKilled) return a.isKilled ? 1 : -1;
      return b.geometric - a.geometric;
    });
  }, [sites, killThreshold]);

  return (
    <>
      <SiteMeta
        title="Data Center Site Ranking Composite (6-factor) | Kojie"
        description="Rank candidate data center sites on six factors — MW certainty × retrofit readiness × fiber × community × tenant demand × incentive value — using a geometric-mean composite that penalizes fatal weaknesses. WV / KY / PA / OH presets included."
        keywords="data center site selection, multi-criteria site ranking, brownfield site scoring, geometric mean site rank, WV KY PA OH data center"
        canonical={canonical}
      />
      <div className="max-w-5xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <BarChart2 className="w-3.5 h-3.5" /> SITE UNDERWRITING · COMPOSITE RANK
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Site Ranking<br /><span className="text-primary">Composite</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Six factors, geometric mean — <strong>not arithmetic</strong>. A site with a fatal weakness in any single
          dimension (cheap land but frozen queue; great power but no tenant; great incentive but no fiber) is
          downgraded sharply. Set the hard-kill threshold to auto-disqualify sites with any factor below the floor.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-4">
          <div className="flex items-end gap-4">
            <div>
              <Label className="text-xs">Hard-kill floor (any single factor below this score eliminates the site)</Label>
              <Input value={hardKill} onChange={e => setHardKill(e.target.value)} className={`w-32 ${killR === null ? "border-red-500" : ""}`} />
            </div>
            <Button onClick={addSite} variant="outline" size="sm"><Plus className="w-4 h-4 mr-1" /> Add site</Button>
          </div>

          <div className="space-y-4">
            {sites.map((s) => {
              const r = ranked.find(x => x.id === s.id)!;
              return (
                <div key={s.id} className={`rounded-xl border p-4 ${r.isKilled ? "border-red-400/50 bg-red-400/5" : "border-border bg-background"}`}>
                  <div className="flex items-center gap-3 mb-3">
                    <Input value={s.name} onChange={e => setName(s.id, e.target.value)} className="flex-1 font-semibold" />
                    <Select onValueChange={v => applyPreset(s.id, v)}>
                      <SelectTrigger className="w-56"><SelectValue placeholder="Apply preset…" /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(PRESETS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button onClick={() => removeSite(s.id)} variant="ghost" size="sm" className="text-red-400"><Trash2 className="w-4 h-4" /></Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(Object.keys(FACTOR_META) as Factor[]).map(f => (
                      <div key={f}>
                        <Label className="text-[11px]">{FACTOR_META[f].label}</Label>
                        <Input value={String(s.scores[f])} onChange={e => setScore(s.id, f, e.target.value)} className="font-mono h-8" />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Ranking — geometric mean composite</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="py-2">Rank</th>
                <th className="py-2">Site</th>
                <th className="py-2 text-right">Composite (geo)</th>
                <th className="py-2 text-right">Mean (arith)</th>
                <th className="py-2 text-right">Weakest factor</th>
                <th className="py-2 text-right">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ranked.map((s, i) => (
                <tr key={s.id} className={s.isKilled ? "text-red-400" : ""}>
                  <td className="py-2 font-mono">{i + 1}</td>
                  <td className="py-2">{s.name}</td>
                  <td className="py-2 text-right font-mono font-bold">{s.geometric.toFixed(1)}</td>
                  <td className="py-2 text-right font-mono text-muted-foreground">{s.arithmetic.toFixed(1)}</td>
                  <td className="py-2 text-right text-xs">{FACTOR_META[s.minFactor.k].label}: {s.minFactor.v}</td>
                  <td className="py-2 text-right">
                    {s.isKilled
                      ? <span className="inline-flex items-center gap-1 text-red-400 text-xs"><AlertTriangle className="w-3.5 h-3.5" />KILLED</span>
                      : s.geometric >= 70 ? <span className="inline-flex items-center gap-1 text-emerald-400 text-xs"><CheckCircle className="w-3.5 h-3.5" />ADVANCE</span>
                      : s.geometric >= 50 ? <span className="text-yellow-400 text-xs">CONDITIONAL</span>
                      : <span className="text-red-400 text-xs">REJECT</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
          <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Why geometric mean?</p>
          <p>· The six factors are <strong>multiplicative bottlenecks</strong>, not additive contributions. A site with 95/95/95/95/95/5 (one fatal weakness) and a site with 65/65/65/65/65/65 have the same arithmetic mean (≈80 vs 65) — but only the second is actually buildable. Geometric mean of the first ≈ 40; of the second = 65.</p>
          <p>· <strong>Default factor weights are equal</strong>. The slide-11 formulation in the source PPT is itself unweighted; if a deal genuinely demands a custom weighting, document it as a deviation and re-justify.</p>
          <p>· <strong>Hard-kill</strong> exists because no amount of strength in five factors compensates for a literal zero in the sixth — e.g. no power, no fiber, no tenant.</p>
          <p>· The presets are <strong>regional caricatures</strong> built from the deck's regional commentary on WV / KY / PA / OH; replace them with site-specific scores from the upstream tools (Site Power Screener for MW, CapEx tool for Retrofit, Fiber tool for Fiber, Incentive Stack for Incentive) before underwriting.</p>
        </div>
      </div>
    </>
  );
}
