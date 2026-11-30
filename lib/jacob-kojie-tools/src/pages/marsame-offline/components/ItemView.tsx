import { useState } from "react";
import { ChevronLeft, Plus, Calculator, Trash2, Printer, ShieldAlert } from "lucide-react";
import { useMarsameStore } from "../store";
import { evaluateReleaseDecision, calculateNetValue, ContamType } from "../logic";
import { ReportDialog } from "./ReportDialog";

export function ItemView({ store, surveyId, itemId, onBack }: { store: ReturnType<typeof useMarsameStore>, surveyId: string, itemId: string, onBack: () => void }) {
  const { data, updateItem, deleteItem, addMeasurement, deleteMeasurement, addNcr, updateNcr } = store;
  
  const survey = data.surveys.find(s => s.id === surveyId);
  const item = data.items.find(i => i.id === itemId);
  const measurements = data.measurements.filter(m => m.itemId === itemId);
  const ncrs = data.ncrs.filter(n => n.itemId === itemId);

  const [showLimits, setShowLimits] = useState(false);
  const [showMeasForm, setShowMeasForm] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [evalResult, setEvalResult] = useState<ReturnType<typeof evaluateReleaseDecision> | null>(null);

  const [newMeas, setNewMeas] = useState({
    scanOrSmear: "scan" as "scan" | "smear",
    value: "",
    backgroundValue: "",
    locationRef: "",
    instrumentType: "",
    notes: ""
  });

  if (!item || !survey) return null;

  const handleLimitsSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    updateItem(itemId, {
      fixedLimitAvg: Number(fd.get("fixedLimitAvg")),
      fixedLimitMax: Number(fd.get("fixedLimitMax")),
      removableLimitAvg: Number(fd.get("removableLimitAvg")),
      removableLimitMax: Number(fd.get("removableLimitMax")),
      minScans: Number(fd.get("minScans")),
      minSmears: Number(fd.get("minSmears")),
    });
    setShowLimits(false);
  };

  const handleMeasSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMeas.value) return;
    
    const v = Number(newMeas.value);
    const bg = newMeas.backgroundValue ? Number(newMeas.backgroundValue) : undefined;
    const net = calculateNetValue(v, bg);
    
    const meas = addMeasurement({
      itemId,
      measurementType: newMeas.scanOrSmear === "scan" ? "direct_scan" : "smear",
      scanOrSmear: newMeas.scanOrSmear,
      value: v,
      unit: "dpm/100cm2",
      backgroundValue: bg,
      netValue: net,
      contaminationType: item.contaminationType,
      instrumentType: newMeas.instrumentType,
      locationRef: newMeas.locationRef,
      measuredAt: new Date().toISOString(),
      measuredBy: "Offline User",
      notes: newMeas.notes
    });

    // NCR Auto-trigger check
    const isScan = newMeas.scanOrSmear === "scan";
    const limit = isScan ? item.fixedLimitMax : item.removableLimitMax;
    if (net > limit) {
      // deduplicate open NCRs for this item & breachType
      const breachType = isScan ? "fixed" : "removable";
      const existingOpen = ncrs.find(n => n.status === "open" && n.reason.toLowerCase().includes(breachType));
      
      if (!existingOpen) {
        addNcr({
          itemId,
          measurementId: meas.id,
          reason: `${isScan ? "Fixed" : "Removable"} max limit exceeded (${net} > ${limit})`,
          measuredValue: net,
          limitValue: limit,
          status: "open"
        });
      }
    }

    setNewMeas({ ...newMeas, value: "", locationRef: "", notes: "" });
    setShowMeasForm(false);
    setEvalResult(null); // invalidate previous eval
  };

  const runDecision = () => {
    const res = evaluateReleaseDecision(item, measurements, survey);
    setEvalResult(res);
    updateItem(itemId, { releaseStatus: res.releaseStatus });
  };

  const exportCsv = () => {
    if (measurements.length === 0) return;
    const header = "Type,Gross,Background,Net,Unit,Location,Timestamp,Notes\n";
    const rows = measurements.map(m => 
      `${m.scanOrSmear},${m.value},${m.backgroundValue || ""},${m.netValue},${m.unit},"${m.locationRef || ""}","${m.measuredAt}","${m.notes || ""}"`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `measurements-${item.itemName}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-4 h-4" /> Back to Survey
        </button>
        <button onClick={() => { if(window.confirm("Delete item?")) { deleteItem(itemId); onBack(); } }} className="text-sm font-semibold text-muted-foreground hover:text-destructive">
          Delete Item
        </button>
      </div>

      {/* Header */}
      <div className="marssim-card p-6 rounded-xl border border-border">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-display font-bold text-foreground">{item.itemName}</h1>
              <span className={`px-2 py-0.5 rounded text-xs font-mono uppercase tracking-wider border ${
                item.releaseStatus === 'pass' ? 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' : 
                item.releaseStatus === 'fail' ? 'text-red-500 bg-red-500/10 border-red-500/20' : 
                'text-slate-400 bg-slate-500/10 border-slate-500/20'
              }`}>
                {item.releaseStatus}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-8 mt-6">
              <div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase">Class</div>
                <div className="text-sm font-semibold mt-0.5">{item.categorization.replace(/_/g, " ")}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase">Contaminant</div>
                <div className="text-sm font-semibold mt-0.5">{item.contaminationType.replace(/_/g, " ")}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase">Material</div>
                <div className="text-sm font-semibold mt-0.5">{item.material || "—"}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase">Required Readings</div>
                <div className="text-sm font-semibold mt-0.5">{item.minScans} scans / {item.minSmears} smears</div>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2 min-w-[200px]">
            <button onClick={() => setShowLimits(!showLimits)} className="px-4 py-2 bg-muted/50 border border-border rounded-lg text-sm font-medium hover:bg-muted transition-colors">
              Configure Limits
            </button>
            <button onClick={() => setShowReport(true)} disabled={!evalResult} className="px-4 py-2 bg-background border border-border rounded-lg text-sm font-medium hover:bg-muted transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
              <Printer className="w-4 h-4" /> Print Calculation Record
            </button>
          </div>
        </div>

        {/* Edit Limits Form */}
        {showLimits && (
          <form onSubmit={handleLimitsSubmit} className="mt-6 pt-6 border-t border-border grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Fixed Limit Avg (dpm/100cm²)</label>
              <input name="fixedLimitAvg" type="number" defaultValue={item.fixedLimitAvg} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Fixed Limit Max (dpm/100cm²)</label>
              <input name="fixedLimitMax" type="number" defaultValue={item.fixedLimitMax} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Removable Limit Avg</label>
              <input name="removableLimitAvg" type="number" defaultValue={item.removableLimitAvg} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Removable Limit Max</label>
              <input name="removableLimitMax" type="number" defaultValue={item.removableLimitMax} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Min Required Scans</label>
              <input name="minScans" type="number" defaultValue={item.minScans} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Min Required Smears</label>
              <input name="minSmears" type="number" defaultValue={item.minSmears} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" />
            </div>
            <div className="sm:col-span-2 flex justify-end mt-2">
              <button type="submit" className="px-4 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm font-bold">Save Criteria</button>
            </div>
          </form>
        )}
      </div>

      {/* NCRs */}
      {ncrs.length > 0 && (
        <div className="marssim-card p-5 rounded-xl border border-amber-500/30 bg-amber-500/5">
          <h2 className="text-sm font-bold text-amber-500 flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4" /> Non-Conformance Reports
          </h2>
          <div className="space-y-3">
            {ncrs.map(ncr => (
              <div key={ncr.id} className="bg-background/80 border border-border rounded-lg p-3 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-foreground">{ncr.reason}</div>
                  <div className="text-xs text-muted-foreground mt-1">Status: <span className="uppercase text-amber-500 font-mono">{ncr.status}</span></div>
                </div>
                {ncr.status === 'open' && (
                  <button onClick={() => updateNcr(ncr.id, { status: 'resolved', closedAt: new Date().toISOString() })} className="px-3 py-1 bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-amber-950 rounded text-xs font-bold transition-colors whitespace-nowrap">
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Decision Engine */}
      <div className="flex justify-center my-8">
        <button 
          onClick={runDecision}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-8 py-3 rounded-full font-bold shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
        >
          <Calculator className="w-5 h-5" /> Evaluate Configured Criteria
        </button>
      </div>

      {evalResult && (
        <div className={`marssim-card p-6 rounded-xl border-l-4 ${evalResult.passed ? 'border-emerald-500' : evalResult.releaseStatus === 'pending' ? 'border-slate-500' : 'border-red-500'}`}>
          <div className="flex items-start gap-4 mb-4">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${evalResult.passed ? 'bg-emerald-500/20 text-emerald-500' : evalResult.releaseStatus === 'pending' ? 'bg-slate-500/20 text-slate-500' : 'bg-red-500/20 text-red-500'}`}>
              <Calculator className="w-5 h-5" />
            </div>
            <div>
               <h2 className="text-lg font-bold text-foreground">Configured-Criteria Result</h2>
              <p className="text-sm text-muted-foreground mt-1">{evalResult.decisionBasis}</p>
              <p className="text-sm font-semibold mt-2">{evalResult.recommendation}</p>
            </div>
          </div>
          
          {evalResult.releaseStatus !== 'pending' && (
            <div className="grid sm:grid-cols-2 gap-4 mt-6">
              <div className="p-4 bg-background border border-border rounded-lg">
                <h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Fixed Contamination (Direct)</h3>
                <div className="flex justify-between text-sm mb-1"><span>Average:</span> <span className={`font-mono font-bold ${evalResult.fixedContamination.avgPass ? 'text-emerald-500' : 'text-red-500'}`}>{evalResult.fixedContamination.average}</span></div>
                <div className="flex justify-between text-sm mb-1"><span>Avg Limit:</span> <span className="font-mono text-muted-foreground">{evalResult.fixedContamination.limitAvg}</span></div>
                <div className="flex justify-between text-sm mb-1 mt-2"><span>Maximum:</span> <span className={`font-mono font-bold ${evalResult.fixedContamination.maxPass ? 'text-emerald-500' : 'text-red-500'}`}>{evalResult.fixedContamination.maximum}</span></div>
                <div className="flex justify-between text-sm mb-1"><span>Max Limit:</span> <span className="font-mono text-muted-foreground">{evalResult.fixedContamination.limitMax}</span></div>
              </div>
              <div className="p-4 bg-background border border-border rounded-lg">
                <h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Removable Contamination (Smear)</h3>
                {evalResult.removableContamination.note ? (
                  <p className="text-sm text-muted-foreground italic">{evalResult.removableContamination.note}</p>
                ) : (
                  <>
                    <div className="flex justify-between text-sm mb-1"><span>Average:</span> <span className={`font-mono font-bold ${evalResult.removableContamination.avgPass ? 'text-emerald-500' : 'text-red-500'}`}>{evalResult.removableContamination.average}</span></div>
                    <div className="flex justify-between text-sm mb-1"><span>Avg Limit:</span> <span className="font-mono text-muted-foreground">{evalResult.removableContamination.limitAvg}</span></div>
                    <div className="flex justify-between text-sm mb-1 mt-2"><span>Maximum:</span> <span className={`font-mono font-bold ${evalResult.removableContamination.maxPass ? 'text-emerald-500' : 'text-red-500'}`}>{evalResult.removableContamination.maximum}</span></div>
                    <div className="flex justify-between text-sm mb-1"><span>Max Limit:</span> <span className="font-mono text-muted-foreground">{evalResult.removableContamination.limitMax}</span></div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Measurements */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-display font-bold text-foreground">Measurements</h2>
          <div className="flex items-center gap-2">
            <button onClick={exportCsv} disabled={measurements.length === 0} className="px-3 py-1.5 bg-background border border-border hover:bg-muted rounded-md text-sm font-semibold transition-colors disabled:opacity-50">
              Export CSV
            </button>
            <button onClick={() => setShowMeasForm(true)} className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-md text-sm font-semibold transition-colors flex items-center gap-1">
              <Plus className="w-4 h-4" /> Add Reading
            </button>
          </div>
        </div>

        {showMeasForm && (
          <form onSubmit={handleMeasSubmit} className="marssim-card p-5 rounded-xl border border-border mb-4 grid sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label htmlFor="meas-type" className="text-xs font-semibold text-muted-foreground">Type</label>
              <select id="meas-type" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" value={newMeas.scanOrSmear} onChange={e => setNewMeas({...newMeas, scanOrSmear: e.target.value as any})}>
                <option value="scan">Direct Scan (Fixed)</option>
                <option value="smear">Smear (Removable)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="meas-value" className="text-xs font-semibold text-muted-foreground">Gross Value</label>
              <input id="meas-value" required type="number" step="any" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" value={newMeas.value} onChange={e => setNewMeas({...newMeas, value: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label htmlFor="meas-bkg" className="text-xs font-semibold text-muted-foreground">Background (opt)</label>
              <input id="meas-bkg" type="number" step="any" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" value={newMeas.backgroundValue} onChange={e => setNewMeas({...newMeas, backgroundValue: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label htmlFor="meas-loc" className="text-xs font-semibold text-muted-foreground">Location Ref</label>
              <input id="meas-loc" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm" value={newMeas.locationRef} onChange={e => setNewMeas({...newMeas, locationRef: e.target.value})} placeholder="e.g. Panel A" />
            </div>
            <div className="sm:col-span-2 md:col-span-4 flex justify-end gap-2 mt-2">
              <button type="button" onClick={() => setShowMeasForm(false)} className="px-3 py-1.5 text-sm font-medium text-muted-foreground">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm font-bold">Save Reading</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-muted/30">
              <tr>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold text-right">Value</th>
                <th className="px-4 py-3 font-semibold text-right">Bkg</th>
                <th className="px-4 py-3 font-semibold text-right text-primary">Net</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {measurements.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No measurements recorded.</td></tr>
              ) : measurements.map(m => (
                <tr key={m.id} className="border-t border-border hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 capitalize">{m.scanOrSmear}</td>
                  <td className="px-4 py-3 text-right font-mono">{m.value}</td>
                  <td className="px-4 py-3 text-right font-mono text-muted-foreground">{m.backgroundValue ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-primary">{m.netValue}</td>
                  <td className="px-4 py-3 text-muted-foreground">{m.locationRef || "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => deleteMeasurement(m.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showReport && evalResult && (
        <ReportDialog 
          survey={survey} 
          item={item} 
          measurements={measurements} 
          ncrs={ncrs}
          evalResult={evalResult} 
          onClose={() => setShowReport(false)} 
        />
      )}
    </div>
  );
}
