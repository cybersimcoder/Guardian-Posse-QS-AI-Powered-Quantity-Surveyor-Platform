import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Server, Terminal, ShieldAlert, Cpu, Network, ArrowUpRight, CheckCircle2, History, Activity } from 'lucide-react';

export default function PiFleetPage() {
  const { config, isLoaded } = useWorkspaceStore();

  if (!isLoaded) return null;

  const fleetLinks = [
    {
      title: 'Pi Connect',
      description: 'Open the authenticated connection workflow for enrolled hardware nodes.',
      href: '/forward-plan-engine/pi-connect',
      icon: Network,
      tag: 'Connection'
    },
    {
      title: 'Pi Upgrades',
      description: 'Review upgrade availability, fleet status, and rollout policy before deployment.',
      href: '/forward-plan-engine/upgrades',
      icon: History,
      tag: 'Maintenance'
    },
    {
      title: 'Pi Fleet Ledger',
      description: 'Review the Guardian Posse fleet view, node records, and available deployment evidence.',
      href: '/guardianposse-grid/pi-fleet',
      icon: Server,
      tag: 'Ledger'
    },
    {
      title: 'Pi Installer',
      description: 'Open governed installer and provisioning guidance for new Raspberry Pi nodes.',
      href: '/guardianposse-grid/installer-pi',
      icon: Terminal,
      tag: 'Provisioning'
    },
    {
      title: 'Desktop Agent Console',
      description: 'Open the LSOA console for supported local-agent status and operations.',
      href: '/lsoa-desktop-agent/console',
      icon: Activity,
      tag: 'Observation'
    },
    {
      title: 'SovereignPi Series',
      description: 'Hardware specification catalog and validated appliance topologies.',
      href: '/guardianposse-grid/sovereignpi-series',
      icon: Cpu,
      tag: 'Hardware'
    }
  ];

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-start justify-between mb-8 gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Raspberry Pi Fleet Operations</h1>
          <p className="text-muted-foreground text-sm md:text-base">
            Deployment front door for Guardian Posse edge nodes and sovereign appliances.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="bg-card text-muted-foreground px-3 py-1">
            Control Plane Interface
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Enrollment Controls</CardTitle>
            <ShieldAlert className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-amber-500" />
              Path Available
            </div>
            <p className="text-xs text-muted-foreground mt-1">No enrolled node asserted here</p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Fleet State Evidence</CardTitle>
            <CheckCircle2 className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">Preparation Mode</div>
            <p className="text-xs text-muted-foreground mt-1">Pending live target evidence</p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Upgrade Posture</CardTitle>
            <History className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">Review Required</div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting rollout policy</p>
          </CardContent>
        </Card>

        <Card className="glass-panel">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase font-mono">Ledger Context</CardTitle>
            <Server className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold truncate" title={config.workspaceSlug}>{config.workspaceSlug}</div>
            <p className="text-xs text-muted-foreground mt-1">Configured workspace scope</p>
          </CardContent>
        </Card>
      </div>

      <div className="mb-8">
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Network className="w-5 h-5 text-accent" />
          Control Plane Destinations
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {fleetLinks.map((link) => {
            const Icon = link.icon;
            return (
              <a 
                key={link.href} 
                href={link.href}
                className="block group h-full"
                data-testid={`link-fleet-${link.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
              >
                <Card className="h-full transition-all hover:border-accent/50 hover:shadow-md glass-panel relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity translate-x-2 -translate-y-2 group-hover:translate-x-0 group-hover:translate-y-0 text-accent">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3 mb-1">
                      <div className="p-2 rounded-md bg-secondary text-secondary-foreground group-hover:bg-accent/10 group-hover:text-accent transition-colors">
                        <Icon className="w-5 h-5" />
                      </div>
                      <Badge variant="secondary" className="text-[10px] uppercase tracking-wider font-mono bg-muted/50">
                        {link.tag}
                      </Badge>
                    </div>
                    <CardTitle className="text-base group-hover:text-accent transition-colors">{link.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-sm line-clamp-2">
                      {link.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
