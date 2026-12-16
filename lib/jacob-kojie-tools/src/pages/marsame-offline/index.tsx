import { useState } from "react";
import { useMarsameStore } from "./store";
import { Dashboard } from "./components/Dashboard";
import { SurveyView } from "./components/SurveyView";
import { ItemView } from "./components/ItemView";
import { ShieldCheck, ServerOff } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

export default function MarsameOffline() {
  const store = useMarsameStore();
  const [activeSurveyId, setActiveSurveyId] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-primary/30">
      <SiteMeta 
        title="MARSAME Offline Workspace | Kojie Tools"
        description="Air-gapped MARSAME equipment and material survey workspace with user-controlled criteria, local records, and printable audit calculations."
      />
      
      {/* Header */}
      <header className="border-b border-border/60 bg-card/50 sticky top-0 z-10 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide">MARSAME Workspace</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                <ServerOff className="w-3 h-3 text-amber-500" />
                Offline Mode
              </div>
            </div>
          </div>
          
          {/* Breadcrumbs */}
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground hidden sm:flex items-center gap-2">
            <button 
              onClick={() => { setActiveSurveyId(null); setActiveItemId(null); }}
              className="hover:text-primary transition-colors"
            >
              Dashboard
            </button>
            {activeSurveyId && (
              <>
                <span>/</span>
                <button 
                  onClick={() => setActiveItemId(null)}
                  className={`hover:text-primary transition-colors ${!activeItemId ? "text-foreground font-bold" : ""}`}
                >
                  Survey
                </button>
              </>
            )}
            {activeItemId && (
              <>
                <span>/</span>
                <span className="text-foreground font-bold">Item</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 pb-20">
        {!activeSurveyId ? (
          <Dashboard 
            store={store} 
            onSelectSurvey={(id) => setActiveSurveyId(id)} 
          />
        ) : !activeItemId ? (
          <SurveyView 
            store={store} 
            surveyId={activeSurveyId} 
            onBack={() => setActiveSurveyId(null)}
            onSelectItem={(id) => setActiveItemId(id)}
          />
        ) : (
          <ItemView 
            store={store} 
            surveyId={activeSurveyId}
            itemId={activeItemId} 
            onBack={() => setActiveItemId(null)}
          />
        )}
      </main>
    </div>
  );
}
