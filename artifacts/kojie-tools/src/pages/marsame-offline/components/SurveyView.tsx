import { useState } from "react";
import { ChevronLeft, Plus, Settings2, ShieldAlert } from "lucide-react";
import { useMarsameStore } from "../store";
import { getLimits, ContamType } from "../logic";

export function SurveyView({ store, surveyId, onBack, onSelectItem }: { store: ReturnType<typeof useMarsameStore>, surveyId: string, onBack: () => void, onSelectItem: (id: string) => void }) {
  const { data, updateSurvey, addItem, deleteItem } = store;
  
  const survey = data.surveys.find(s => s.id === surveyId);
  const items = data.items.filter(i => i.surveyId === surveyId);

  const [showNewItem, setShowNewItem] = useState(false);
  const [newItem, setNewItem] = useState({
    itemName: "",
    itemCategory: "custom",
    material: "",
    categorization: "impacted_class1",
    contaminationType: "beta_gamma" as ContamType,
    tagId: "",
  });

  if (!survey) return null;

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.itemName) return;
    
    const defaults = getLimits(survey.regulatoryFramework, newItem.contaminationType);
    let minScans = 0, minSmears = 0;
    if (newItem.categorization === "impacted_class1") { minScans = 7; minSmears = 7; }
    if (newItem.categorization === "impacted_class2") { minScans = 5; minSmears = 5; }
    if (newItem.categorization === "impacted_class3") { minScans = 4; minSmears = 4; }

    const item = addItem({
      surveyId,
      ...newItem,
      inaccessibleFraction: 0.15,
      volumetricConcern: false,
      fixedLimitAvg: defaults.fixedAvg,
      fixedLimitMax: defaults.fixedMax,
      removableLimitAvg: defaults.removableAvg,
      removableLimitMax: defaults.removableMax,
      minScans,
      minSmears,
      location: "",
      notes: ""
    });
    
    setShowNewItem(false);
    onSelectItem(item.id);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors w-fit">
        <ChevronLeft className="w-4 h-4" /> Back to Dashboard
      </button>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">{survey.surveyName}</h1>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-2">
            {survey.regulatoryFramework.replace(/_/g, " ")} · {survey.releaseScenario}
          </div>
          {survey.siteDescription && (
            <p className="text-sm text-muted-foreground mt-3 max-w-2xl">{survey.siteDescription}</p>
          )}
        </div>
        
        <button 
          onClick={() => setShowNewItem(true)}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-bold shadow-md hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </div>

      {showNewItem && (
        <form onSubmit={handleCreateItem} className="marssim-card p-6 rounded-xl border border-border space-y-5">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2 border-b border-border pb-3">
            <Plus className="w-5 h-5 text-primary" /> Add Equipment / Material
          </h2>
          
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Item / Equipment Name</label>
              <input required autoFocus className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none" value={newItem.itemName} onChange={e => setNewItem({...newItem, itemName: e.target.value})} placeholder="e.g. Scissor Lift 4" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Tag / Serial Number</label>
              <input className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none" value={newItem.tagId} onChange={e => setNewItem({...newItem, tagId: e.target.value})} placeholder="e.g. EQ-9921" />
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">MARSAME Categorization</label>
              <select className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none" value={newItem.categorization} onChange={e => setNewItem({...newItem, categorization: e.target.value})}>
                <option value="non_impacted">Non-Impacted (No scans req)</option>
                <option value="impacted_class3">Impacted Class 3 (4 points req)</option>
                <option value="impacted_class2">Impacted Class 2 (5 points req)</option>
                <option value="impacted_class1">Impacted Class 1 (7 points req)</option>
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Primary Contaminant</label>
              <select className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none" value={newItem.contaminationType} onChange={e => setNewItem({...newItem, contaminationType: e.target.value as ContamType})}>
                <option value="beta_gamma">Beta-Gamma Emitters</option>
                <option value="alpha">Alpha Emitters (Nat Series)</option>
                <option value="transuranic">Transuranics</option>
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Primary Material</label>
              <input className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none" value={newItem.material} onChange={e => setNewItem({...newItem, material: e.target.value})} placeholder="e.g. Carbon Steel, Concrete" />
            </div>
          </div>
          
          <div className="p-3 bg-muted/30 border border-border rounded-lg flex gap-3 items-start">
            <Settings2 className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Default release limits will be populated from the survey's chosen framework (<strong className="text-foreground">{survey.regulatoryFramework}</strong>). You can override these limits on the item page if site-specific DCGLs apply.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowNewItem(false)} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-bold shadow-md hover:opacity-90">Create Item</button>
          </div>
        </form>
      )}

      {items.length === 0 && !showNewItem ? (
        <div className="text-center py-16 border border-dashed border-border rounded-xl">
          <p className="text-muted-foreground text-sm">No items added to this survey yet.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map(item => {
            const measCount = data.measurements.filter(m => m.itemId === item.id).length;
            const openNcrs = data.ncrs.filter(n => n.itemId === item.id && n.status === "open").length;
            
            let statusColor = "text-slate-500 bg-slate-500/10 border-slate-500/20";
            if (item.releaseStatus === "pass") statusColor = "text-emerald-500 bg-emerald-500/10 border-emerald-500/20";
            if (item.releaseStatus === "fail") statusColor = "text-red-500 bg-red-500/10 border-red-500/20";
            
            return (
              <div 
                key={item.id} 
                onClick={() => onSelectItem(item.id)}
                className="marssim-card p-4 rounded-xl border border-border hover:border-primary/50 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-bold text-foreground text-base">{item.itemName}</h3>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border ${statusColor}`}>
                      {item.releaseStatus}
                    </span>
                    {openNcrs > 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border text-amber-500 bg-amber-500/10 border-amber-500/20 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" /> {openNcrs} NCR
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-3">
                    <span>{item.categorization.replace(/_/g, " ")}</span>
                    <span className="text-border">•</span>
                    <span>{item.contaminationType.replace(/_/g, " ")}</span>
                    {item.tagId && (
                      <>
                        <span className="text-border">•</span>
                        <span className="font-mono">Tag: {item.tagId}</span>
                      </>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-6 sm:justify-end shrink-0">
                  <div className="text-right hidden sm:block">
                    <div className="text-sm font-bold text-foreground">{measCount}</div>
                    <div className="text-[10px] font-mono uppercase text-muted-foreground">Readings</div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="text-sm font-bold text-foreground">{item.minScans}</div>
                    <div className="text-[10px] font-mono uppercase text-muted-foreground">Req'd</div>
                  </div>
                  <button className="text-xs font-bold text-primary uppercase tracking-wider">
                    Evaluate →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
