import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { ReadinessCheck, WorkspaceConfig } from '@/lib/data';

type DeploymentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: WorkspaceConfig;
  readinessChecks: ReadinessCheck[];
  securityStatus: 'ready' | 'review' | 'blocked';
};

const STATUS_LABELS = {
  ready: 'Ready',
  review: 'Review required',
  blocked: 'Blocked',
} as const;

function downloadConfiguration(config: WorkspaceConfig, readinessChecks: ReadinessCheck[]) {
  const manifest = {
    format: 'guardian-posse-workspace-configuration',
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace: {
      organizationName: config.organizationName,
      workspaceSlug: config.workspaceSlug,
      partnerRegistrySlug: config.partnerRegistrySlug,
      tagline: config.tagline,
      primaryColor: config.primaryColor,
      accentColor: config.accentColor,
      logoText: config.logoText,
    },
    modules: config.enabledModuleIds,
    automations: config.enabledAutomationIds.map((id) => ({
      id,
      mode: config.automationModes[id] ?? 'available',
    })),
    readiness: readinessChecks.map(({ id, label, state }) => ({ id, label, state })),
    deployment: {
      status: 'prepared-for-review',
      note: 'This package is a configuration handoff. It is not proof of deployment or production activation.',
      macHubInstaller: {
        status: 'not-published',
        note: 'Obtain separately approved, signed and notarized Mac Hub media through managed deployment. This configuration does not contain an installer or Nucleus credentials.',
      },
    },
  };

  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${config.workspaceSlug || 'workspace'}-configuration.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function DeploymentDialog({
  open,
  onOpenChange,
  config,
  readinessChecks,
  securityStatus,
}: DeploymentDialogProps) {
  const { toast } = useToast();
  const [isPrepared, setIsPrepared] = useState(false);
  const blockedChecks = readinessChecks.filter((check) => check.state === 'blocked');
  const reviewChecks = readinessChecks.filter((check) => check.state === 'review');
  const canPrepare = blockedChecks.length === 0;

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  const handlePrepare = () => {
    downloadConfiguration(config, readinessChecks);
    setIsPrepared(true);
    toast({
      title: 'Configuration package prepared',
      description: 'The JSON handoff was downloaded. Production activation still requires the approved deployment process.',
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div
        className="relative grid max-h-[85vh] w-full max-w-lg gap-4 overflow-y-auto rounded-lg border bg-background p-6 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deploy-configuration-title"
        aria-describedby="deploy-configuration-description"
        data-testid="dialog-deploy-configuration"
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="absolute right-4 top-4 rounded-sm p-1 text-foreground/60 transition-opacity hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          aria-label="Close deployment configuration"
        >
          <span aria-hidden="true" className="text-xl leading-none">×</span>
        </button>

        <div className="flex flex-col space-y-1.5 text-center sm:text-left">
          <div className="flex items-start justify-between gap-4 pr-6">
            <div>
              <h2 id="deploy-configuration-title" className="text-lg font-semibold leading-none tracking-tight">
                Deploy Configuration
              </h2>
              <p id="deploy-configuration-description" className="mt-2 text-sm text-muted-foreground">
                Review this workspace configuration before handing it to the managed deployment process.
              </p>
            </div>
            <Badge variant={securityStatus === 'blocked' ? 'destructive' : securityStatus === 'ready' ? 'success' : 'warning'}>
              {STATUS_LABELS[securityStatus]}
            </Badge>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="flex items-start gap-3">
              {canPrepare ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              )}
              <div>
                <p className="font-semibold">
                  {canPrepare ? 'Configuration can be prepared for review' : 'Configuration is blocked'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {blockedChecks.length > 0
                    ? `${blockedChecks.length} required check${blockedChecks.length === 1 ? '' : 's'} must be resolved before handoff.`
                    : reviewChecks.length > 0
                      ? `${reviewChecks.length} check${reviewChecks.length === 1 ? '' : 's'} still require operator review.`
                      : 'All readiness checks are complete.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Workspace</p>
              <p className="mt-1 truncate font-medium">{config.organizationName}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">{config.workspaceSlug}</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Scope</p>
              <p className="mt-1 font-medium">{config.enabledModuleIds.length} modules</p>
              <p className="text-xs text-muted-foreground">{config.enabledAutomationIds.length} automations</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Readiness checks
            </div>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
              {readinessChecks.map((check) => (
                <div key={check.id} className="flex items-start gap-2 text-sm">
                  {check.state === 'ready' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium">{check.label}</p>
                    <p className="text-xs text-muted-foreground">{check.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
            <p className="font-semibold">Mac Hub installer is not included</p>
            <p className="mt-1 text-muted-foreground">
              This white-label handoff exports configuration only. An approved, signed and notarized
              Mac Hub release must be supplied separately through managed deployment; this page does
              not install software or create Nucleus identities for a workspace.
            </p>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Preparing a package does not activate modules, execute automations, enroll Pi nodes, or establish a CUI
            enclave. Those actions remain governed by their respective products and managed deployment controls.
          </p>

          {isPrepared && (
            <div className="rounded-md border border-emerald-600/30 bg-emerald-600/5 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
              Configuration package downloaded and ready for the approved handoff.
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/security" onClick={() => onOpenChange(false)}>
              Review security <ExternalLink className="ml-2 h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button onClick={handlePrepare} disabled={!canPrepare} data-testid="button-prepare-deployment">
            <Download className="mr-2 h-4 w-4" />
            Prepare package
          </Button>
        </div>
      </div>
    </div>
  );
}