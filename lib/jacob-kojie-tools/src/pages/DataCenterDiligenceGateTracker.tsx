import { useEffect, useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardCheck, CheckCircle, AlertTriangle, XCircle, Info, Circle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-diligence-gates`;

type GateStatus = "pending" | "pass" | "fail";
type Gate = {
  id: string;
  category: "Power" | "Site & Shell" | "Cooling & Water" | "Tenant" | "Community & Permitting" | "Financial" | "Technology";
  title: string;
  pass_criterion: string;          // written, falsifiable pass/fail condition
  evidence: string;                // user-entered evidence note
  status: GateStatus;
  blocking: boolean;               // if blocking, FAIL of this gate is a deal-killer
};

// Default gate set is derived directly from the Brownfield Strategy deck's risk register (slide 12) and the
// diligence package items called out on slide 7 — translated into FALSIFIABLE pass/fail conditions per the
// "every brownfield risk must become a diligence gate with a written pass/fail condition" mandate.
const DEFAULT_GATES: Omit<Gate, "evidence" | "status">[] = [
  // Power
  { id: "g1.1", category: "Power", title: "MW path & queue position", pass_criterion: "Documented MW availability path to first phase capacity (executed LGIA, FS/SIS underway, or load-modification eligibility letter) with a date-certain interconnection target ≤ project online date.", blocking: true },
  { id: "g1.2", category: "Power", title: "Substation & utility tap engineering", pass_criterion: "Utility-issued one-line and switchgear plan, with budgetary pricing within ±20% of project pro forma. Distance from substation ≤ tier threshold for that MW.", blocking: true },
  { id: "g1.3", category: "Power", title: "Backup power (gen-set + fuel)", pass_criterion: "N+1 or 2N gen-set vendor quote with lead-time letter ≤ project COD. Fuel supply contract or on-site storage sized for design ride-through duration.", blocking: false },

  // Site & Shell
  { id: "g2.1", category: "Site & Shell", title: "Site control", pass_criterion: "Signed PSA or LOI with exclusivity ≥ 90 days, OR existing ownership.", blocking: true },
  { id: "g2.2", category: "Site & Shell", title: "Phase I ESA + Phase II if triggered", pass_criterion: "ASTM E1527-21 Phase I complete; Phase II RECs investigated and remediated or bonded under approved CAP. No CERCLA Superfund / CERCLIS active listing on parcel.", blocking: true },
  { id: "g2.3", category: "Site & Shell", title: "Retrofit constructability", pass_criterion: "Structural engineer letter confirming live-load capacity and seismic compliance for proposed white-space loading. ≤ 10% of square footage requires demolition.", blocking: false },

  // Cooling & Water
  { id: "g3.1", category: "Cooling & Water", title: "Cooling architecture matches density", pass_criterion: "Cooling architecture (air / RDHx / DLC / immersion) supports designed kW/rack; verified via the AI Rack Density & Cooling Sizer with no fail-closed flag.", blocking: true },
  { id: "g3.2", category: "Cooling & Water", title: "Water source & rights", pass_criterion: "Utility allocation letter or water-rights documentation for design WUE × MW × 8760 hr × climate factor. State threshold (e.g. TCEQ ≥ 10,000 ac-ft) does NOT trigger.", blocking: false },

  // Tenant
  { id: "g4.1", category: "Tenant", title: "Anchor tenant LOI or strategy", pass_criterion: "Either an executed LOI for ≥ 50% of Phase 1 capacity, OR a written speculative-build thesis with named target tenants and broker-validated pipeline.", blocking: true },
  { id: "g4.2", category: "Tenant", title: "Tenant compute strategy is decided", pass_criterion: "Documented Phase 1 strategy: tenant-provided compute (lowest CapEx, fastest), CPU cloud (moderate), or GPU owner-operated (highest CapEx, requires tenant-demand proof).", blocking: false },

  // Community & Permitting
  { id: "g5.1", category: "Community & Permitting", title: "Zoning & by-right use", pass_criterion: "Parcel is by-right or has variance path; planning-staff endorsement memo dated within 6 mo of underwriting.", blocking: true },
  { id: "g5.2", category: "Community & Permitting", title: "Community engagement", pass_criterion: "Council briefing or community meeting record; no organized opposition documented. Local jobs/tax-base narrative drafted.", blocking: false },

  // Financial
  { id: "g6.1", category: "Financial", title: "CapEx within new-build parity", pass_criterion: "All-in CapEx $/MW from CapEx tool ≤ 110% of JLL $11.3M/MW baseline. If ≥ parity, retrofit advantage is speed/time-to-power only and must be explicitly defended.", blocking: false },
  { id: "g6.2", category: "Financial", title: "Yield-on-cost spread", pass_criterion: "NOI Valuation Bridge yield-on-cost ≥ market cap + 150 bps (institutional development hurdle).", blocking: true },
  { id: "g6.3", category: "Financial", title: "Incentive stack quantified", pass_criterion: "State + local incentives modeled, qualification confirmed in writing with state development agency.", blocking: false },

  // Technology
  { id: "g7.1", category: "Technology", title: "Compute architecture commercial proof", pass_criterion: "If platform sells novel compute / data-efficiency stack (e.g. custom ASIC, compression layer): at least one third-party operational reference site OR a defensible standalone facility thesis that does NOT require the novel stack to clear underwriting hurdles.", blocking: false },
];

const STORAGE_KEY = "kojie-dc-diligence-gates-v1";

export default function DataCenterDiligenceGateTracker() {
  const [projectName, setProjectName] = useState("Project Alpha");
  const [gates, setGates] = useState<Gate[]>(() => DEFAULT_GATES.map(g => ({ ...g, evidence: "", status: "pending" as GateStatus })));

  // Persist locally so a diligence pass is not lost on refresh.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.projectName) setProjectName(data.projectName);
        if (Array.isArray(data?.gates)) {
          // Merge by id so newly-added default gates appear without wiping evidence.
          const byId = new Map<string, Gate>(data.gates.map((g: Gate) => [g.id, g]));
          setGates(DEFAULT_GATES.map(d => {
            const prev = byId.get(d.id);
            return prev ? { ...d, evidence: prev.evidence ?? "", status: prev.status ?? "pending" } : { ...d, evidence: "", status: "pending" as GateStatus };
          }));
        }
      }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ projectName, gates })); } catch { /* ignore */ }
  }, [projectName, gates]);

  function setEvidence(id: string, raw: string) { setGates(gs => gs.map(g => g.id === id ? { ...g, evidence: raw } : g)); }
  function setStatus(id: string, raw: GateStatus) { setGates(gs => gs.map(g => g.id === id ? { ...g, status: raw } : g)); }
  function resetAll() {
    if (!window.confirm("Clear all evidence and reset all gates to PENDING for this project?")) return;
    setGates(DEFAULT_GATES.map(g => ({ ...g, evidence: "", status: "pending" as GateStatus })));
  }

  const summary = useMemo(() => {
    const total = gates.length;
    const passed = gates.filter(g => g.status === "pass").length;
    const failed = gates.filter(g => g.status === "fail").length;
    const pending = gates.filter(g => g.status === "pending").length;
    const blocking_failed = gates.filter(g => g.blocking && g.status === "fail");
    const blocking_pending = gates.filter(g => g.blocking && g.status === "pending");
    const advisable_to_advance = blocking_failed.length === 0 && blocking_pending.length === 0;
    return { total, passed, failed, pending, blocking_failed, blocking_pending, advisable_to_advance };
  }, [gates]);

  const categories = Array.from(new Set(DEFAULT_GATES.map(g => g.category)));

  return (
    <>
      <SiteMeta
        title="Data Center Diligence Gate Tracker | Kojie"
        description="Stateful diligence gate tracker for data center site acquisitions. 15 falsifiable pass/fail gates across power, site/shell, cooling, tenant, community, financial, and technology — derived from the brownfield risk register. Persists to local storage."
        keywords="data center diligence checklist, brownfield risk register, site acquisition gates, FERC LGIA, Phase I ESA datacenter, anchor tenant LOI"
        canonical={canonical}
      />
      <div className="max-w-5xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <ClipboardCheck className="w-3.5 h-3.5" /> SITE UNDERWRITING · DILIGENCE GATES
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Diligence<br /><span className="text-primary">Gate Tracker</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          15 falsifiable pass/fail gates derived from the brownfield risk register. Each blocking gate must
          PASS before site acquisition or capital commitment. State persists in your browser's local storage.
          Every risk must become a written gate — never an unwritten assumption.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-5 flex items-center gap-4">
          <div className="flex-1">
            <Label className="text-xs">Project name</Label>
            <Input value={projectName} onChange={e => setProjectName(e.target.value)} />
          </div>
          <Button onClick={resetAll} variant="outline" size="sm" className="self-end">Reset all</Button>
        </div>

        <div className={`mt-6 rounded-2xl border px-6 py-5 ${
          summary.advisable_to_advance ? "border-emerald-400/30 bg-emerald-400/10" :
          summary.blocking_failed.length > 0 ? "border-red-400/30 bg-red-400/10" :
          "border-yellow-400/30 bg-yellow-400/10"
        }`}>
          <div className={`flex items-center gap-2 text-lg font-bold ${
            summary.advisable_to_advance ? "text-emerald-400" :
            summary.blocking_failed.length > 0 ? "text-red-400" :
            "text-yellow-400"
          }`}>
            {summary.advisable_to_advance ? <CheckCircle className="w-5 h-5" /> :
             summary.blocking_failed.length > 0 ? <XCircle className="w-5 h-5" /> :
             <AlertTriangle className="w-5 h-5" />}
            {summary.advisable_to_advance ? "All blocking gates PASS — advance to capital commitment" :
             summary.blocking_failed.length > 0 ? `${summary.blocking_failed.length} blocking gate(s) FAILED — do not advance` :
             `${summary.blocking_pending.length} blocking gate(s) PENDING — finish diligence first`}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {summary.passed}/{summary.total} passed · {summary.failed} failed · {summary.pending} pending.
            {summary.blocking_failed.length > 0 && (
              <span className="text-red-400"> Blocking failures: {summary.blocking_failed.map(g => g.id).join(", ")}.</span>
            )}
          </p>
        </div>

        <div className="mt-6 space-y-5">
          {categories.map(cat => (
            <div key={cat} className="rounded-2xl border border-border bg-card/60 p-5">
              <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-3">{cat}</h2>
              <div className="space-y-3">
                {gates.filter(g => g.category === cat).map(g => {
                  const statusCls =
                    g.status === "pass" ? "border-emerald-400/40 bg-emerald-400/5" :
                    g.status === "fail" ? "border-red-400/40 bg-red-400/5" :
                    "border-border bg-background";
                  const StatusIcon =
                    g.status === "pass" ? CheckCircle :
                    g.status === "fail" ? XCircle :
                    Circle;
                  const statusColor =
                    g.status === "pass" ? "text-emerald-400" :
                    g.status === "fail" ? "text-red-400" :
                    "text-muted-foreground";
                  return (
                    <div key={g.id} className={`rounded-xl border p-4 ${statusCls}`}>
                      <div className="flex items-start gap-3">
                        <StatusIcon className={`w-5 h-5 mt-0.5 shrink-0 ${statusColor}`} />
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono text-muted-foreground">{g.id}</span>
                            <span className="font-semibold text-foreground">{g.title}</span>
                            {g.blocking && <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-400/10 text-red-400 border border-red-400/30">BLOCKING</span>}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">Pass criterion: {g.pass_criterion}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2 mt-3">
                            <Input value={g.evidence} onChange={e => setEvidence(g.id, e.target.value)} placeholder="Evidence: document name, date, person responsible…" className="text-sm" />
                            <Select value={g.status} onValueChange={(v: GateStatus) => setStatus(g.id, v)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="pass">PASS</SelectItem>
                                <SelectItem value="fail">FAIL</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
          <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> How to use</p>
          <p>· Work the gates in order: Power → Site → Cooling → Tenant → Community → Financial → Technology. The blocking gates are deliberately front-loaded because they kill deals fastest.</p>
          <p>· The Evidence field is the audit trail — link or name the actual document, with date and owner. "Verbal commit" is not evidence.</p>
          <p>· A failed BLOCKING gate is a kill signal, not a "fix-later" item. Do not enter capital commitment with any blocking gate red.</p>
          <p>· State is persisted to your browser's local storage; clearing site data will wipe it. Export a screenshot or copy evidence to a shared workspace for permanence.</p>
        </div>
      </div>
    </>
  );
}
