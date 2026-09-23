import { Link } from "wouter";
import { ShieldCheck, Brain, Server, Shield, Cpu, Activity, Briefcase, Lock } from "lucide-react";
import { useAuth } from "@/lib/authContext";

export default function GovernedAIWorkspace() {
  const { userEmail, isSignedIn } = useAuth();

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="space-y-4 pb-6 border-b border-border/40">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#00c8a0]/40 bg-[#00c8a0]/10 px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#00c8a0]">
          <ShieldCheck className="w-3 h-3" />
          <span>Governed capability directory</span>
        </div>
        <h1 className="text-4xl font-cormorant font-semibold flex items-center gap-3">
          <Brain className="w-8 h-8 text-[#00c8a0]" /> Governed AI Workspace
        </h1>
        <p className="text-muted-foreground max-w-3xl leading-relaxed">
          One place to find bounded tools. Morning briefs are read-only proposals; the desktop AI console is separate from the web app; governance actions require their own project-scoped authorization.
        </p>

        {isSignedIn ? (
          <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground bg-muted/20 px-3 py-2 rounded-md border border-border/50 inline-flex">
            <Lock className="w-4 h-4 text-[#00c8a0]" />
            Session active: <span className="text-foreground">{userEmail}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground bg-muted/20 px-3 py-2 rounded-md border border-border/50 inline-flex">
            <Lock className="w-4 h-4 text-orange-400" />
            No active session. Authentication required for scoped actions.
          </div>
        )}
      </header>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Talent Scout Morning Brief */}
        <div className="group rounded-xl border border-border bg-card/40 hover:bg-card/60 transition-colors p-6 flex flex-col h-full relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Briefcase className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-[#00c8a0]/10 border border-[#00c8a0]/20 text-[#00c8a0]">
              <Briefcase className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg">Talent Scout Morning Brief</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed flex-1">
            Read-only recruiting priorities based on your own pipeline. Opt in to a saved morning brief; preparing it does not contact candidates or change records.
          </p>
          <div className="mt-6 pt-4 border-t border-border/50 flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Boundary: Read-only</span>
            <a 
              href="/talent-scout/app/morning-brief" 
              className="inline-flex items-center gap-2 text-sm font-medium text-[#00c8a0] hover:text-[#00c8a0]/80 transition-colors"
            >
              Open Brief &rarr;
            </a>
          </div>
        </div>

        {/* AI Governance Evidence & Guardian Governor */}
        <div className="group rounded-xl border border-border bg-card/40 hover:bg-card/60 transition-colors p-6 flex flex-col h-full relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Shield className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-[#00c8a0]/10 border border-[#00c8a0]/20 text-[#00c8a0]">
              <Shield className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg leading-tight">AI Governance Evidence <br/>&amp; Guardian Governor</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed flex-1">
            Project-scoped actions and attestations. Enforces a separate sign-in requirement to ensure deliberate human-in-the-loop validation for all governance overrides and evidence tracking.
          </p>
          <div className="mt-6 pt-4 border-t border-border/50 flex flex-col gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Boundary: Project-scoped Auth</span>
            <div className="flex flex-wrap items-center gap-3">
              <a 
                href="/ai-governance-evidence/" 
                className="inline-flex items-center gap-2 text-sm font-medium text-[#00c8a0] hover:text-[#00c8a0]/80 transition-colors"
              >
                Evidence &rarr;
              </a>
              <Link 
                href="/ai-governer" 
                className="inline-flex items-center gap-2 text-sm font-medium text-[#00c8a0] hover:text-[#00c8a0]/80 transition-colors"
              >
                Governor &rarr;
              </Link>
            </div>
          </div>
        </div>

        {/* AI Console */}
        <div className="group rounded-xl border border-border bg-card/40 hover:bg-card/60 transition-colors p-6 flex flex-col h-full relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Server className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-[#00c8a0]/10 border border-[#00c8a0]/20 text-[#00c8a0]">
              <Cpu className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg">AI Console</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed flex-1">
            Desktop toolkit diagnostics for a configured Ollama endpoint on the device or its LAN. The browser page explains setup; it does not provide cloud agent chat.
          </p>
          <div className="mt-6 pt-4 border-t border-border/50 flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Boundary: Local-only</span>
            <Link 
              href="/ai-console" 
              className="inline-flex items-center gap-2 text-sm font-medium text-[#00c8a0] hover:text-[#00c8a0]/80 transition-colors"
            >
              Open Console &rarr;
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-muted/10 p-6 flex items-start gap-4">
        <Activity className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-medium text-sm">Strict Separation of Concerns</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            This workspace acts solely as a navigation router. It does not pool context or share session states between the bounded applications. 
            Do not expect cross-artifact intelligence; each system maintains independent sovereignty to satisfy stringent compliance constraints.
          </p>
        </div>
      </div>
    </div>
  );
}
