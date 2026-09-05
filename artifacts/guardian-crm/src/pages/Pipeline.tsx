import { useGetCrmPipeline } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { Link } from "wouter";

export default function PipelineView() {
  const { data: pipeline, isLoading } = useGetCrmPipeline();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-primary font-mono animate-pulse">COMPILING PIPELINE TOPOLOGY...</div>
      </div>
    );
  }

  if (!pipeline) return null;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-2 flex-shrink-0 mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Tactical Pipeline</h1>
        <p className="text-sm text-muted-foreground font-mono">
          CRYPTOGRAPHICALLY ANCHORED STAGES
        </p>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 flex-1">
        {pipeline.map((stageInfo) => (
          <div key={stageInfo.stage} className="flex-shrink-0 w-80 flex flex-col bg-sidebar border border-border/50">
            <div className="p-3 border-b border-border/50 bg-sidebar-accent/20">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-primary">
                  {stageInfo.label}
                </h3>
                <span className="text-xs font-mono bg-background border border-border px-1.5 py-0.5">
                  {stageInfo.count}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                <span>{formatCurrency(stageInfo.totalValue)}</span>
                <span title="Average Stage Omega Score">Avg Ω: {stageInfo.avgOmegaScore.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {stageInfo.deals.map((deal) => (
                <Link key={deal.id} href={`/deals/${deal.id}`} className="block">
                  <div className="bg-card border border-border/50 p-3 hover:border-primary/50 transition-colors cursor-pointer group min-h-[44px]">
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <h4 className="font-medium text-sm leading-tight group-hover:text-primary transition-colors">{deal.title}</h4>
                      <CmmcBadge posture={deal.cmmcRequired} className="flex-shrink-0 py-0 text-[10px]" />
                    </div>
                    
                    <div className="text-xs text-muted-foreground mb-3 truncate">
                      {deal.contactName}
                    </div>

                    <div className="flex items-center justify-between mt-auto pt-2 border-t border-border/30">
                      <div className="font-mono text-xs">{formatCurrency(deal.value)}</div>
                      <OmegaScore score={deal.omegaScore} showBar={false} className="text-[10px]" />
                    </div>
                    
                    <div className="mt-2 pt-2 border-t border-border/30">
                      <CrtaReceipt hash={deal.crtaReceiptHash} className="text-[10px] opacity-70" />
                    </div>
                  </div>
                </Link>
              ))}
              
              {stageInfo.deals.length === 0 && (
                <div className="text-center p-4 border border-dashed border-border/50 text-muted-foreground font-mono text-xs">
                  EMPTY VECTOR
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
