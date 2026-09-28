import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { INITIAL_READINESS } from '@/lib/data';
import { ShieldCheck, Server, Lock, Fingerprint, Activity, Info, ArrowUpRight } from 'lucide-react';

export default function SecurityPage() {
  const { config, isLoaded } = useWorkspaceStore();

  if (!isLoaded) return null;

  const requiresCui = config.enabledModuleIds.includes('cui-enclave');

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Security & Posture</h1>
        <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
          Inspect readiness guardrails, isolation boundaries, and cryptographic proof configurations for the workspace deployment.
        </p>
      </div>

      <section aria-label="Cybersecurity integrations" className="mb-8">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <div className="text-xs uppercase tracking-widest font-mono text-accent mb-2">Available integrations · evidence boundaries</div>
            <h2 className="text-xl font-semibold">Cybersecurity signals, not certifications</h2>
          </div>
          <Badge variant="outline">{config.organizationName} workspace</Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-accent/30 bg-accent/5">
            <CardHeader>
              <CardTitle className="text-base">SpiderClaw evidence collection</CardTitle>
              <CardDescription>Available separately for supported customer-owned Linux systems.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-3">
              <p>Observed metadata, inventories and control mappings are signals for review. This workspace does not install SpiderClaw, verify a target host, or turn mappings into compliance determinations.</p>
              <a className="inline-flex items-center gap-1 text-accent underline underline-offset-4" href="/guardianposse-grid/spiderclaw-standalone">Review supported package scope <ArrowUpRight className="w-3 h-3" /></a>
            </CardContent>
          </Card>
          <Card className="border-accent/30 bg-accent/5">
            <CardHeader>
              <CardTitle className="text-base">PCM cybersecurity governance</CardTitle>
              <CardDescription>Available Grid evidence and governance surfaces.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-3">
              <p>Inspect receipt and policy context in Grid. A displayed receipt is not proof of physical hardware, a validated deployment, an approved assessment, or a license to run another product.</p>
              <a className="inline-flex items-center gap-1 text-accent underline underline-offset-4" href="/guardianposse-grid/">Explore Grid governance <ArrowUpRight className="w-3 h-3" /></a>
            </CardContent>
          </Card>
        </div>
        <p className="text-xs text-muted-foreground mt-3">Integration availability is not automatic enablement for {config.organizationName}. Access and licensing remain subject to the selected product's own terms and deployment boundary.</p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" /> Readiness Gates
            </CardTitle>
            <CardDescription>
              Deployment is blocked until all mandatory readiness checks pass.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {INITIAL_READINESS.map((check) => {
              
              // Dynamically resolve CUI check based on actual module selection
              let effectiveState = check.state;
              if (check.id === 'rc-cui') {
                effectiveState = requiresCui ? 'review' : 'ready';
              }
              
              return (
                <div key={check.id} className="flex items-start gap-4 p-4 rounded-lg border bg-card hover:bg-muted/10 transition-colors">
                  <div className="mt-0.5">
                    {effectiveState === 'ready' ? (
                      <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-600">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                    ) : effectiveState === 'review' ? (
                      <div className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-600">
                        <Activity className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-destructive/20 flex items-center justify-center text-destructive">
                        <Lock className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-sm">{check.label}</h4>
                      <Badge variant={effectiveState === 'ready' ? 'success' : effectiveState === 'review' ? 'warning' : 'destructive'} className="text-[10px]">
                        {effectiveState.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {check.id === 'rc-cui' && !requiresCui 
                        ? 'CUI Enclave module not enabled; check bypassed.' 
                        : check.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="bg-primary text-primary-foreground border-primary-border overflow-hidden relative">
            <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
              <Fingerprint className="w-32 h-32" />
            </div>
            <CardHeader>
              <CardTitle className="text-lg text-primary-foreground flex items-center gap-2">
                <Fingerprint className="w-5 h-5" /> Root of Trust
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-primary-foreground/90 relative z-10">
              <div>
                <div className="text-xs opacity-70 font-mono uppercase mb-1">Identity Provider</div>
                <div className="font-semibold text-sm">Guardian IAM (OIDC)</div>
              </div>
              <div>
                <div className="text-xs opacity-70 font-mono uppercase mb-1">Evidence Ledger</div>
                <div className="font-semibold text-sm">Immutable Append-Only Log</div>
              </div>
              <div>
                <div className="text-xs opacity-70 font-mono uppercase mb-1">Key Custody</div>
                <div className="font-semibold text-sm flex items-center gap-2">
                  Cloud HSM <Badge variant="outline" className="border-primary-foreground/30 text-primary-foreground/80 text-[10px]">FIPS 140-2 L3</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Server className="w-5 h-5" /> Isolation Topology
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="border rounded p-3 text-sm flex justify-between items-center bg-muted/30">
                  <span className="font-medium">Control Plane</span>
                  <Badge variant="outline" className="font-mono text-[10px]">MULTI-TENANT</Badge>
                </div>
                <div className="border border-primary/40 rounded p-3 text-sm flex justify-between items-center bg-primary/5">
                  <span className="font-medium text-primary">Standard Workspace</span>
                  <Badge variant="default" className="font-mono text-[10px] bg-primary">DEDICATED DB</Badge>
                </div>
                {requiresCui && (
                  <div className="border-2 border-amber-500/50 rounded p-3 text-sm flex justify-between items-center bg-amber-500/5">
                    <span className="font-medium text-amber-700 dark:text-amber-500">CUI Enclave</span>
                    <Badge variant="warning" className="font-mono text-[10px]">AIR-GAPPED EQUIV</Badge>
                  </div>
                )}
              </div>
              <div className="mt-4 text-xs text-muted-foreground flex items-start gap-2 bg-muted/50 p-2 rounded">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <p>Boundary definitions strictly enforced at network and identity layers.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
