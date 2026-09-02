import { useState } from 'react';
import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'wouter';
import { Blocks, ShieldCheck, Zap, ArrowRight, Server, FileCheck, ArrowUpRight } from 'lucide-react';
import { INITIAL_MODULES, INITIAL_AUTOMATIONS, INITIAL_READINESS, SOC2_CRITERIA } from '@/lib/data';
import { DeploymentDialog } from '@/components/deployment-dialog';

export default function OverviewPage() {
  const { config, isLoaded } = useWorkspaceStore();
  const [deployDialogOpen, setDeployDialogOpen] = useState(false);

  if (!isLoaded) return null;

  const activeModules = INITIAL_MODULES.filter(m => config.enabledModuleIds.includes(m.id));
  const activeAutomations = INITIAL_AUTOMATIONS.filter(a => config.enabledAutomationIds.includes(a.id));
  const activeDryRuns = activeAutomations.filter(a => config.automationModes[a.id] === 'dry-run');
  
  const blockedChecks = INITIAL_READINESS.filter(c => c.state === 'blocked');
  const reviewChecks = INITIAL_READINESS.filter(c => c.state === 'review');
  const securityStatus = blockedChecks.length > 0 ? 'blocked' : reviewChecks.length > 0 ? 'review' : 'ready';

  const soc2AssessedCount = SOC2_CRITERIA.filter(c => c.status === 'self-assessed').length;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 md:mb-8 gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Workspace Overview</h1>
          <p className="text-muted-foreground text-sm md:text-base">Monitor and manage the {config.organizationName} deployment envelope.</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={securityStatus === 'ready' ? 'success' : 'warning'} className="px-3 py-1 text-sm">
            {securityStatus === 'ready' ? 'Deployment Ready' : 'Review Required'}
          </Badge>
           <Button onClick={() => setDeployDialogOpen(true)} data-testid="button-deploy-configuration">
             Deploy Configuration
           </Button>
        </div>
      </div>

       <DeploymentDialog
         open={deployDialogOpen}
         onOpenChange={setDeployDialogOpen}
         config={config}
         readinessChecks={INITIAL_READINESS}
         securityStatus={securityStatus}
       />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Active Modules</CardTitle>
            <Blocks className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeModules.length} <span className="text-sm text-muted-foreground font-normal">/ {INITIAL_MODULES.length}</span></div>
          </CardContent>
        </Card>
        
        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Automations</CardTitle>
            <Zap className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeAutomations.length}</div>
            <p className="text-xs text-muted-foreground mt-1">{activeDryRuns.length} running in dry-run mode</p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Security Posture</CardTitle>
            <ShieldCheck className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold capitalize">{securityStatus}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {blockedChecks.length} blocked, {reviewChecks.length} review needed
            </p>
          </CardContent>
        </Card>

        <Card className="glass-panel hover:bg-secondary/20 transition-colors">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">SOC 2 Self-Assessment</CardTitle>
            <FileCheck className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{soc2AssessedCount} <span className="text-sm text-muted-foreground font-normal">/ {SOC2_CRITERIA.length} TSC categories</span></div>
            <Link href="/compliance" className="text-xs text-accent mt-1 inline-flex items-center hover:underline">
              View self-assessed posture <ArrowRight className="w-3 h-3 ml-1" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Server className="w-5 h-5 text-accent" />
            Deployment Front Door
          </h2>
          <Card className="glass-panel overflow-hidden border-accent/20 bg-gradient-to-br from-card to-accent/5">
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-bold text-lg mb-1">Raspberry Pi Fleet</h3>
                  <p className="text-sm text-muted-foreground">Manage edge nodes, attestations, and connection planes.</p>
                </div>
                <div className="p-2 bg-background rounded border">
                  <Server className="w-5 h-5 text-foreground" />
                </div>
              </div>
              
              <div className="flex gap-4 mb-6">
                <div className="flex-1 bg-background/50 rounded p-3 border border-border/50">
                  <div className="text-[10px] uppercase font-mono text-muted-foreground mb-1">Fleet State</div>
                  <div className="font-semibold text-sm">Live Operations</div>
                </div>
                <div className="flex-1 bg-background/50 rounded p-3 border border-border/50">
                  <div className="text-[10px] uppercase font-mono text-muted-foreground mb-1">Upgrade Posture</div>
                  <div className="font-semibold text-sm">Governed Commands</div>
                </div>
              </div>

              <Link href="/pi-fleet" className="w-full">
                <Button className="w-full" variant="outline">
                  Access Fleet Control Plane
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Blocks className="w-5 h-5 text-accent" />
            Configured Modules
          </h2>
          <div className="space-y-3">
            {activeModules.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-muted-foreground flex flex-col items-center">
                  <Blocks className="w-8 h-8 mb-2 opacity-20" />
                  <p>No modules enabled</p>
                  <Link href="/modules" className="text-accent hover:underline text-sm mt-2">Browse Catalog</Link>
                </CardContent>
              </Card>
            ) : (
              activeModules.slice(0, 3).map(mod => (
                <Card key={mod.id} className="transition-all hover:border-accent/50 cursor-pointer group">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        {mod.name}
                        {mod.enclaveRequired && <Badge variant="outline" className="text-[10px]">CUI Boundary</Badge>}
                      </div>
                      <div className="text-sm text-muted-foreground truncate max-w-[280px]">{mod.product}</div>
                    </div>
                    <a
                      href={mod.route}
                      className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      aria-label={`Open ${mod.name}`}
                      data-testid={`link-overview-module-${mod.id}`}
                    >
                      <Button variant="ghost" size="icon">
                        <ArrowUpRight className="w-4 h-4" />
                      </Button>
                    </a>
                  </CardContent>
                </Card>
              ))
            )}
            {activeModules.length > 3 && (
              <div className="text-center">
                <span className="text-xs text-muted-foreground">+{activeModules.length - 3} more configured</span>
              </div>
            )}
            <div className="text-right mt-2">
              <Link href="/modules" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                Configure Modules <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
