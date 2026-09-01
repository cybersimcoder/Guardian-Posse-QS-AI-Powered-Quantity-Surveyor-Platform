import { Link } from 'wouter';
import {
  ArrowRight,
  Cable,
  ExternalLink,
  Info,
  LockKeyhole,
  PackageCheck,
  Server,
  ShieldCheck,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useWorkspaceStore } from '@/lib/use-workspace';

const GOVERNED_HANDOFFS = [
  {
    title: 'Pi Fleet Dashboard',
    description:
      'Open the governed fleet surface for enrolled-node status, attestations, and approved operations.',
    href: '/guardianposse-grid/pi-fleet',
    icon: Server,
    external: true,
  },
  {
    title: 'SovereignPi Hardware',
    description:
      'Review the supported hardware series and the boundary for each purpose-built node.',
    href: '/guardianposse-grid/sovereignpi-series',
    icon: PackageCheck,
    external: true,
  },
  {
    title: 'Security & Posture',
    description:
      'Review this workspace’s readiness gates before enabling additional deployment capabilities.',
    href: '/security',
    icon: ShieldCheck,
    external: false,
  },
];

export default function PiFleetPage() {
  const { config, isLoaded } = useWorkspaceStore();

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 md:mb-8 gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Server className="w-5 h-5 text-accent" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              Deployment Front Door
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">
            Pi Fleet Control Plane
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
            Prepare the {config.organizationName} workspace for governed Raspberry Pi
            operations without confusing configuration with live node evidence.
          </p>
        </div>
        <Badge variant="warning" className="px-3 py-1 text-sm w-fit">
          Preparation Mode
        </Badge>
      </div>

      <div
        className="bg-secondary/50 border border-secondary-border rounded-lg p-4 md:p-6 mb-8 flex items-start gap-4"
        data-testid="pi-fleet-preparation-notice"
      >
        <div className="p-2 bg-background rounded-full shrink-0 border border-border">
          <Info className="w-5 h-5 text-amber-500" />
        </div>
        <div>
          <h2 className="font-semibold text-sm md:text-base mb-1">
            Live fleet evidence is not connected to this workspace
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            This Composer view records the intended deployment posture only. It does
            not prove that a Raspberry Pi is enrolled, online, attested, or ready to
            receive commands. Use the governed fleet surface for enrolled-node
            operations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">
              Fleet State
            </CardTitle>
            <Server className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Preparation</div>
            <p className="text-xs text-muted-foreground mt-1">
              No live node state asserted
            </p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">
              Node Evidence
            </CardTitle>
            <LockKeyhole className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Not connected</div>
            <p className="text-xs text-muted-foreground mt-1">
              Enrollment is managed outside this Composer
            </p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">
              Upgrade Posture
            </CardTitle>
            <ShieldCheck className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Review required</div>
            <p className="text-xs text-muted-foreground mt-1">
              Confirm hardware and readiness evidence first
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="glass-panel">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Cable className="w-5 h-5 text-accent" />
              Workspace boundary
            </CardTitle>
            <CardDescription>
              What this Composer can configure today.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-3 rounded-md border bg-background/50 p-4">
              <ShieldCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-sm">Workspace intent</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {config.workspaceSlug} is configured as a customer control-plane
                  workspace for governed deployment preparation.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-md border bg-background/50 p-4">
              <LockKeyhole className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-sm">Command boundary</div>
                <p className="text-xs text-muted-foreground mt-1">
                  No enrollment credentials, node commands, or mutable fleet state
                  are stored in this white-label control plane.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-md border bg-background/50 p-4">
              <Info className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-sm">Next evidence needed</div>
                <p className="text-xs text-muted-foreground mt-1">
                  Complete enrollment and hardware attestation in the governed
                  management surface before representing a node as ready.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <ArrowRight className="w-5 h-5 text-accent" />
            Governed next steps
          </h2>
          <div className="grid gap-3">
            {GOVERNED_HANDOFFS.map((handoff) => {
              const Icon = handoff.icon;
              const content = (
                <Card className="transition-all hover:border-accent/50 hover:bg-secondary/20">
                  <CardContent className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded bg-background border border-border shrink-0">
                        <Icon className="w-4 h-4 text-muted-foreground" />
                      </div>
                      <div>
                        <div className="font-medium text-sm">{handoff.title}</div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          {handoff.description}
                        </p>
                      </div>
                    </div>
                    {handoff.external ? (
                      <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                    )}
                  </CardContent>
                </Card>
              );

              return handoff.external ? (
                <a
                  href={handoff.href}
                  key={handoff.title}
                  data-testid={`link-pi-fleet-${handoff.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                >
                  {content}
                </a>
              ) : (
                <Link
                  href={handoff.href}
                  key={handoff.title}
                  data-testid={`link-pi-fleet-${handoff.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                >
                  {content}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}