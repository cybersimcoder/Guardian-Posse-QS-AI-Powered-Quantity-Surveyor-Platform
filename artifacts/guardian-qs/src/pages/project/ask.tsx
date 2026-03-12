import { useState } from "react";
import { useRoute } from "wouter";
import { Send, Bot, ShieldCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConsensusPanel } from "@/components/ConsensusPanel";
import { DEMO_QUESTIONS } from "@/lib/demo-data";

export default function AskQuestion() {
  const [match, params] = useRoute("/projects/:id/ask");
  const [query, setQuery] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<typeof DEMO_QUESTIONS[0] | null>(null);

  const handleAsk = () => {
    if (!query) return;
    setIsAnalyzing(true);
    setResult(null);
    
    // Simulate AI thinking delay for demo
    setTimeout(() => {
      setIsAnalyzing(false);
      setResult({
        ...DEMO_QUESTIONS[0],
        questionText: query
      });
    }, 3000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">
      <div className="text-center space-y-4 mb-12 mt-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center mx-auto shadow-lg shadow-primary/20">
          <Bot className="w-8 h-8 text-background" />
        </div>
        <h1 className="text-4xl font-display font-bold text-foreground">Agent Focus Group</h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-lg">
          Ask questions about your site in plain English. Our panel of 4 specialized vision models will analyze the photography and provide a mathematically verified consensus.
        </p>
      </div>

      <div className="relative max-w-3xl mx-auto">
        <div className="absolute -inset-1 bg-gradient-to-r from-primary via-cyan-500 to-secondary rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
        <div className="relative bg-card rounded-xl border border-border p-2 flex items-center shadow-2xl">
          <Input 
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAsk()}
            placeholder="e.g., How many cable tray hangers are installed in Building 1, Wing A?"
            className="flex-1 bg-transparent border-none text-lg h-14 focus-visible:ring-0 placeholder:text-muted-foreground/50"
          />
          <Button 
            onClick={handleAsk} 
            disabled={isAnalyzing || !query}
            className="h-12 px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-lg"
          >
            {isAnalyzing ? "ANALYZING..." : "ASK AGENTS"}
            {!isAnalyzing && <Send className="w-4 h-4 ml-2" />}
          </Button>
        </div>
      </div>

      <div className="flex justify-center gap-3 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-cyan-500"/> Sovereign 144 Verified</span>
        <span>•</span>
        <span className="flex items-center gap-1.5"><Zap className="w-4 h-4 text-secondary"/> 4 Models</span>
      </div>

      {isAnalyzing && (
        <div className="mt-16 space-y-6 max-w-3xl mx-auto">
          <div className="text-center animate-pulse text-primary font-mono text-sm tracking-widest">
            INITIALIZING NEURAL PATHWAYS...
          </div>
          <div className="grid grid-cols-2 gap-4">
            {["SecuritySentinel (Grok)", "AiOracle (GPT-4o)", "DataWizard (Gemini)", "ComplianceChief (Claude)"].map((agent, i) => (
              <div key={agent} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin"></div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-foreground">{agent}</p>
                  <div className="h-1.5 bg-muted rounded-full mt-2 w-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full animate-[progress_2s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.2}s` }}></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {result && !isAnalyzing && (
        <div className="mt-12 animate-in slide-in-from-bottom-8 duration-700">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold font-display">Analysis Complete</h2>
            <div className="px-3 py-1 bg-background rounded border border-border text-xs font-mono text-muted-foreground">
              Task ID: {result.id} • {new Date(result.answeredAt!).toLocaleTimeString()}
            </div>
          </div>
          <ConsensusPanel 
            agents={result.agentBreakdown!} 
            stats={result.consensusStats!} 
            sovereignHash="8f4c2b9a7d3e1f8f4c2b9a7d3e1f8f4c2b9a7d3e1f" 
          />
        </div>
      )}
    </div>
  );
}
