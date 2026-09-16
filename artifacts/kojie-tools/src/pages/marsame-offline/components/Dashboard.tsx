import { useState } from "react";
import { Plus, Trash2, Download, Upload, AlertTriangle, FileJson } from "lucide-react";
import { useMarsameStore } from "../store";
import { Framework } from "../logic";

export function Dashboard({ store, onSelectSurvey }: { store: ReturnType<typeof useMarsameStore>, onSelectSurvey: (id: string) => void }) {
  const { data, persistenceError, addSurvey, deleteSurvey, resetStore, importData } = store;
  const [importError, setImportError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  
  const [newSurvey, setNewSurvey] = useState({
    surveyName: "",
    surveyType: "equipment_release",
    siteDescription: "",
    regulatoryFramework: "nrc_rg186" as Framework,
    releaseScenario: "unrestricted",
    notes: ""
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSurvey.surveyName) return;
    const s = addSurvey({ ...newSurvey, status: "planning" });
    setShowNew(false);
    onSelectSurvey(s.id);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marsame-backup-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        importData(parsed);
        setImportError(null);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Invalid backup file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Surveys</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage local MARSAME equipment and material release surveys.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-bold shadow-md hover:opacity-90 transition-opacity"
          >
            <Plus className="w-4 h-4" /> New Survey
          </button>
        </div>
      </div>

      {(persistenceError || importError) && (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
          {persistenceError ?? importError}
        </div>
      )}

      {showNew && (
        <form onSubmit={handleCreate} className="marssim-card p-6 rounded-xl border border-border space-y-4">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" /> Create Survey
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Survey Name</label>
              <input 
                required
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                value={newSurvey.surveyName}
                onChange={e => setNewSurvey({...newSurvey, surveyName: e.target.value})}
                placeholder="e.g. FSS-Eq-01"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Framework Limit Basis</label>
              <select
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                value={newSurvey.regulatoryFramework}
                onChange={e => setNewSurvey({...newSurvey, regulatoryFramework: e.target.value as Framework})}
              >
                <option value="nrc_rg186">NRC Reg Guide 1.86</option>
                <option value="doe_std5400">DOE-STD-5400.5</option>
                <option value="epa_marsame">EPA MARSAME (Supp 1)</option>
                <option value="nrc_10cfr20">10 CFR 20 / Site Specific</option>
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">Site Description</label>
              <input 
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                value={newSurvey.siteDescription}
                onChange={e => setNewSurvey({...newSurvey, siteDescription: e.target.value})}
                placeholder="Brief location or facility description"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-bold shadow-md hover:opacity-90">Create</button>
          </div>
        </form>
      )}

      {data.surveys.length === 0 && !showNew ? (
        <div className="text-center py-20 border border-dashed border-border rounded-xl">
          <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileJson className="w-6 h-6 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-foreground">No local surveys</h3>
          <p className="text-muted-foreground text-sm mt-1 max-w-sm mx-auto">Create a new survey or import a JSON workspace backup to get started.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.surveys.map(s => {
            const itemsCount = data.items.filter(i => i.surveyId === s.id).length;
            const openNcrs = data.ncrs.filter(n => n.status === "open" && data.items.some(i => i.id === n.itemId && i.surveyId === s.id)).length;
            
            return (
              <div key={s.id} className="marssim-card p-5 rounded-xl border border-border hover:border-primary/50 transition-colors flex flex-col">
                <div className="flex items-start justify-between mb-3">
                  <div className="space-y-1">
                    <h3 className="font-bold text-lg leading-tight truncate pr-2">{s.surveyName}</h3>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      {s.regulatoryFramework.replace(/_/g, " ")}
                    </div>
                  </div>
                  <button 
                    onClick={() => { if(window.confirm("Delete this survey and all items?")) deleteSurvey(s.id); }}
                    className="text-muted-foreground hover:text-destructive shrink-0"
                    title="Delete Survey"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                
                <p className="text-xs text-muted-foreground line-clamp-2 mb-4 flex-1">
                  {s.siteDescription || "No description provided."}
                </p>
                
                <div className="flex items-center justify-between mt-auto pt-4 border-t border-border/50">
                  <div className="flex gap-3">
                    <div className="text-xs">
                      <span className="font-mono font-bold text-foreground">{itemsCount}</span> <span className="text-muted-foreground">Items</span>
                    </div>
                    {openNcrs > 0 && (
                      <div className="text-xs text-amber-500 font-medium flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {openNcrs} NCRs
                      </div>
                    )}
                  </div>
                  <button 
                    onClick={() => onSelectSurvey(s.id)}
                    className="text-xs font-bold text-primary hover:underline uppercase tracking-wider"
                  >
                    Open →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Data Management Footer */}
      <div className="pt-10 mt-10 border-t border-border/50 grid sm:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-muted/30 border border-border/50">
          <h3 className="text-sm font-bold flex items-center gap-2 mb-2">
            <Upload className="w-4 h-4 text-primary" /> Backup & Restore
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            This workspace runs entirely offline in your browser's local storage. Export frequently to prevent data loss.
          </p>
          <div className="flex items-center gap-3">
            <button onClick={handleExport} className="text-xs font-semibold px-3 py-1.5 bg-background border border-border rounded-md hover:bg-muted transition-colors flex items-center gap-2">
              <Download className="w-3 h-3" /> Export JSON
            </button>
            <label className="text-xs font-semibold px-3 py-1.5 bg-background border border-border rounded-md hover:bg-muted transition-colors cursor-pointer flex items-center gap-2">
              <Upload className="w-3 h-3" /> Import JSON
              <input type="file" accept=".json" className="hidden" onChange={handleImport} />
            </label>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-destructive/5 border border-destructive/20">
          <h3 className="text-sm font-bold flex items-center gap-2 mb-2 text-destructive">
            <AlertTriangle className="w-4 h-4" /> Reset Workspace
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Permanently delete all local surveys, items, measurements, and NCRs from this browser. This cannot be undone.
          </p>
          <button 
            onClick={() => {
              if (window.confirm("WARNING: This will permanently delete ALL data. Are you sure?")) {
                resetStore();
              }
            }}
            className="text-xs font-bold px-3 py-1.5 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground border border-destructive/20 rounded-md transition-colors"
          >
            Reset Local Data
          </button>
        </div>
      </div>
    </div>
  );
}
