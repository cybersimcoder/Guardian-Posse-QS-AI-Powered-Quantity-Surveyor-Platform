import { motion } from "framer-motion";
import { ShieldCheck, CheckCircle2, AlertTriangle, AlertCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { AgentResult, QuestionConsensusStats } from "@workspace/api-client-react";

interface ConsensusPanelProps {
  agents: AgentResult[];
  stats: QuestionConsensusStats;
  sovereignHash?: string;
}

const getAgentColor = (name: string) => {
  if (name.includes("Security")) return "text-cyan-400 bg-cyan-400/10 border-cyan-400/20";
  if (name.includes("Oracle")) return "text-purple-400 bg-purple-400/10 border-purple-400/20";
  if (name.includes("Wizard")) return "text-primary bg-primary/10 border-primary/20";
  if (name.includes("Compliance")) return "text-secondary bg-secondary/10 border-secondary/20";
  return "text-accent bg-accent/10 border-accent/20";
};

export function ConsensusPanel({ agents, stats, sovereignHash }: ConsensusPanelProps) {
  if (!stats) return null;
  const isStrong = stats.agreementLevel === "STRONG" || stats.agreementLevel === "UNANIMOUS";
  const AgreementIcon = isStrong ? CheckCircle2 : (stats.agreementLevel === "MODERATE" ? AlertTriangle : AlertCircle);
  const agreementColor = isStrong ? "text-primary" : (stats.agreementLevel === "MODERATE" ? "text-secondary" : "text-destructive");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {agents.map((agent, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.15 }}
            key={agent.agentName} 
            className={`rounded-xl border p-4 backdrop-blur-sm ${getAgentColor(agent.agentName).split(' ').slice(1).join(' ')}`}
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <h4 className={`font-bold text-sm ${getAgentColor(agent.agentName).split(' ')[0]}`}>{agent.agentName}</h4>
                <p className="text-xs text-muted-foreground font-mono">{agent.model}</p>
              </div>
              <div className="text-xl font-mono font-bold text-foreground">
                {agent.value}
              </div>
            </div>
            
            <p className="text-xs text-muted-foreground mt-3 mb-2 line-clamp-2 h-8">"{agent.reasoning}"</p>
            
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
                <span>Confidence</span>
                <span>{agent.confidence}%</span>
              </div>
              <Progress value={agent.confidence} className="h-1" />
            </div>
          </motion.div>
        ))}
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.6 }}
        className="glass-panel rounded-2xl p-6 relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 p-3 opacity-10 pointer-events-none">
          <ShieldCheck className="w-32 h-32" />
        </div>
        
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-full bg-background border border-border ${agreementColor}`}>
              <AgreementIcon className="w-8 h-8" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-foreground">Consensus Reached</h3>
              <div className="flex items-center gap-3 text-sm mt-1">
                <span className={`font-bold tracking-wider ${agreementColor}`}>{stats.agreementLevel}</span>
                <span className="text-muted-foreground font-mono px-2 py-0.5 rounded bg-background border border-border">σ = {stats.stdDev?.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-8">
            <div className="text-center">
              <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider mb-1">Mean</p>
              <p className="text-2xl font-mono text-foreground">{stats.mean?.toFixed(1)}</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider mb-1">Median</p>
              <p className="text-2xl font-mono text-primary font-bold">{stats.median}</p>
            </div>
          </div>

          {sovereignHash && (
            <div className="bg-background border border-border rounded-lg p-3 max-w-xs w-full">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-4 h-4 text-cyan-500" />
                <span className="text-xs font-bold text-cyan-500 tracking-wider">SOVEREIGN 144 VERIFIED</span>
              </div>
              <p className="text-[10px] font-mono text-muted-foreground truncate">{sovereignHash}</p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
