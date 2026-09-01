import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'wouter';
import { Activity, Blocks, ShieldCheck, Zap, ArrowRight, CheckCircle2 } from 'lucide-react';
import { INITIAL_MODULES, INITIAL_AUTOMATIONS, INITIAL_READINESS } from '@/lib/data';

export default function OverviewPage() {
  const { config, isLoaded } = useWorkspaceStore();

  if (!isLoaded) return null;

  const activeModules = INITIAL_MODULES.filter(m => config.enabledModuleIds.includes(m.id));
  const activeAutomations = INITIAL_AUTOMATIONS.filter(a => config.enabledAutomationIds.includes(a.id));
  const activeDryRuns = activeAutomations.filter(a => config.automationModes[a.id] === 'dry-run');
  
  const blockedChecks = INITIAL_READINESS.filter(c => c.state === 'blocked');
  const reviewChecks = INITIAL_READINESS.filter(c => c.state === 'review');
  const securityStatus = blockedChecks.length > 0 ? 'blocked' : reviewChecks.length > 0 ? 'review' : 'ready';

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
          <Button>Deploy Configuration</Button>
        </div>
      </div>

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

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Last Updated</CardTitle>
            <Activity className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold">{new Date(config.updatedAt).toLocaleDateString()}</div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">{new Date(config.updatedAt).toLocaleTimeString()}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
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
              activeModules.map(mod => (
                <Card key={mod.id} className="transition-all hover:border-accent/50 cursor-pointer group">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        {mod.name}
                        {mod.enclaveRequired && <Badge variant="outline" className="text-[10px]">CUI Boundary</Badge>}
                      </div>
                      <div className="text-sm text-muted-foreground">{mod.product}</div>
                    </div>
                    <a
                      href={mod.route}
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label={`Open ${mod.name}`}
                      data-testid={`link-overview-module-${mod.id}`}
                    >
                      <Button variant="ghost" size="icon">
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </a>
                  </CardContent>
                </Card>
              ))
            )}
            {activeModules.length > 0 && (
              <div className="text-right">
                <Link href="/modules" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                  Configure Modules <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-accent" />
            Readiness Gates
          </h2>
          <Card>
            <CardContent className="p-0 divide-y divide-border">
              {INITIAL_READINESS.slice(0, 4).map(check => (
                <div key={check.id} className="p-4 flex items-start gap-3">
                  <div className="mt-0.5">
                    {check.state === 'ready' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-amber-500 flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-amber-500" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-sm">{check.label}</div>
                    <div className="text-xs text-muted-foreground mt-1">{check.detail}</div>
                  </div>
                </div>
              ))}
            </CardContent>
            <CardHeader className="bg-muted/30 border-t p-4 text-center">
              <Link href="/security" className="text-sm text-primary hover:underline font-medium">View Full Readiness Report</Link>
            </CardHeader>
          </Card>
        </div>
      </div>
    </div>
  );
}
