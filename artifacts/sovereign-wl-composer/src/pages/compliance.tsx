import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SOC2_CRITERIA } from '@/lib/data';
import { FileCheck, Shield, CheckCircle2, AlertTriangle, ArrowUpRight, Lock, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import ReceiptDestinations from '@/components/customer-setup/receipt-destinations';

export default function CompliancePage() {
  const { config, isLoaded } = useWorkspaceStore();

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">SOC 2 Posture</h1>
          <p className="text-muted-foreground text-sm md:text-base">
            Trust Services Criteria tracking for the {config.organizationName} deployment.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="px-3 py-1 bg-card text-muted-foreground">
            Self-Assessed Mode
          </Badge>
        </div>
      </div>

      <div className="bg-secondary/50 border border-secondary-border rounded-lg p-4 md:p-6 mb-8 flex flex-col md:flex-row items-start gap-4">
        <div className="p-2 bg-background rounded-full shrink-0 border border-border">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
        </div>
        <div>
          <h3 className="font-semibold text-sm md:text-base mb-1">Independent Examination Required</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Notice: The information presented here represents a self-assessed readiness posture configured for the {config.workspaceSlug} workspace. Only an independent CPA examination can produce an official SOC 2 report or opinion on the operational effectiveness of these controls.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        <div className="lg:col-span-2">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-accent" />
            Trust Services Criteria
          </h2>
          <div className="space-y-4">
            {SOC2_CRITERIA.map(criteria => (
              <Card key={criteria.id} className="glass-panel">
                <CardContent className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="mt-1 shrink-0">
                    {criteria.status === 'self-assessed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-amber-500 flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-amber-500" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                      <h3 className="font-semibold text-lg">{criteria.name}</h3>
                      <Badge 
                        variant="secondary" 
                        className={cn(
                          "w-fit font-mono text-[10px] uppercase tracking-wider",
                          criteria.status === 'self-assessed' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {criteria.status.replace('-', ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {criteria.description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-accent" />
            Evidence Collection
          </h2>
          <div className="grid gap-3">
            <a href="/guardianposse-grid/soc2-readiness" className="block group">
              <Card className="transition-all hover:border-accent/50 hover:bg-secondary/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded bg-background border border-border">
                      <BookOpen className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="font-medium text-sm group-hover:text-accent transition-colors">Grid Readiness Posture</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                </CardContent>
              </Card>
            </a>

            <a href="/ai-governance-evidence/assessment-readiness" className="block group">
              <Card className="transition-all hover:border-accent/50 hover:bg-secondary/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded bg-background border border-border">
                      <Shield className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="font-medium text-sm group-hover:text-accent transition-colors">Assessment Readiness</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                </CardContent>
              </Card>
            </a>

            <a href="/ai-governance-evidence/evidence-collection-center" className="block group">
              <Card className="transition-all hover:border-accent/50 hover:bg-secondary/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded bg-background border border-border">
                      <FileCheck className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="font-medium text-sm group-hover:text-accent transition-colors">Evidence Collection Center</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                </CardContent>
              </Card>
            </a>

            <a href="/ai-governance-evidence/compliance-evidence-audit" className="block group">
              <Card className="transition-all hover:border-accent/50 hover:bg-secondary/20 border-primary/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded bg-primary/10 border border-primary/20">
                      <Lock className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <div className="font-medium text-sm group-hover:text-primary transition-colors flex items-center gap-2">
                        Compliance Audit
                        <Badge variant="outline" className="text-[9px] h-4 px-1 border-primary/30 text-primary/80">Requires Sign-in</Badge>
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-primary/50 group-hover:text-primary transition-colors" />
                </CardContent>
              </Card>
            </a>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm">
              <a
                href="/products"
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-accent transition-colors"
              >
                Products catalogue
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/guardianposse-grid/spiderclaw-standalone"
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-accent transition-colors"
              >
                SpiderClaw Standalone
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-8"><ReceiptDestinations /></div>
    </div>
  );
}
