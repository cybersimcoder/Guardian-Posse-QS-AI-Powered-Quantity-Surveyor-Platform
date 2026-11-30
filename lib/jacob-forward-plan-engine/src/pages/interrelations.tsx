import { useParams, Link } from 'wouter';
import { useGetFpeInterrelations, useGetFpeProject } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { RiskBadge, CriticalBadge } from '@/components/fpe/badges';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Network, Dices, Activity } from 'lucide-react';
import { HEALTH_HSL } from '@/lib/fpe-format';

type Node = {
  id: string;
  label: string;
  subproject?: string | null;
  isCritical: boolean;
  totalFloat?: number | null;
  uncertaintyScore?: number;
  riskLevel?: string | null;
};

type Edge = {
  from: string;
  to: string;
  lag: number;
  relationshipType: string;
  isCritical: boolean;
};

type FloatDist = { negative: number; zero: number; low: number; medium: number; high: number };

// Simple SVG-based dependency graph (path-based DAG layout)
function DependencyGraph({ nodes, edges, criticalPath }: { nodes: Node[]; edges: Edge[]; criticalPath: string[] }) {
  if (nodes.length === 0) return null;
  const critSet = new Set(criticalPath);
  const COLS = Math.ceil(Math.sqrt(nodes.length));
  const W = 160, H = 60, PAD_X = 30, PAD_Y = 40;
  const nodePos = new Map<string, { x: number; y: number }>();
  nodes.slice(0, 40).forEach((n, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    nodePos.set(n.id, { x: PAD_X + col * (W + PAD_X), y: PAD_Y + row * (H + PAD_Y) });
  });

  const svgW = PAD_X + COLS * (W + PAD_X);
  const svgH = PAD_Y + Math.ceil(Math.min(40, nodes.length) / COLS) * (H + PAD_Y);

  return (
    <div className="overflow-x-auto rounded-lg border border-card-border bg-card p-4">
      <SectionLabel className="mb-3">Network Topology (first 40 activities)</SectionLabel>
      <svg width={svgW} height={svgH} className="min-w-full">
        <defs>
          <marker id="arrow-crit" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill={`hsl(${HEALTH_HSL.red})`} />
          </marker>
          <marker id="arrow-norm" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="hsl(var(--muted-foreground))" />
          </marker>
        </defs>
        {edges.slice(0, 80).map((e, i) => {
          const from = nodePos.get(e.from);
          const to = nodePos.get(e.to);
          if (!from || !to) return null;
          const isCrit = e.isCritical;
          return (
            <line
              key={i}
              x1={from.x + W} y1={from.y + H / 2}
              x2={to.x} y2={to.y + H / 2}
              stroke={isCrit ? `hsl(${HEALTH_HSL.red})` : 'hsl(var(--border))'}
              strokeWidth={isCrit ? 1.5 : 1}
              markerEnd={`url(#arrow-${isCrit ? 'crit' : 'norm'})`}
              opacity={0.7}
            />
          );
        })}
        {nodes.slice(0, 40).map((n) => {
          const pos = nodePos.get(n.id);
          if (!pos) return null;
          const isCrit = critSet.has(n.id);
          return (
            <g key={n.id} transform={`translate(${pos.x},${pos.y})`}>
              <rect
                width={W} height={H}
                rx={5}
                fill={isCrit ? `hsl(${HEALTH_HSL.red} / 0.12)` : 'hsl(var(--card))'}
                stroke={isCrit ? `hsl(${HEALTH_HSL.red})` : 'hsl(var(--border))'}
                strokeWidth={isCrit ? 1.5 : 1}
              />
              <text x={W / 2} y={18} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))" fontFamily="monospace">{n.id}</text>
              <text x={8} y={36} fontSize={10} fill="hsl(var(--foreground))" fontFamily="system-ui"
                style={{ overflow: 'hidden' }}>
                {n.label.length > 22 ? n.label.slice(0, 21) + '…' : n.label}
              </text>
              {n.subproject && (
                <text x={8} y={52} fontSize={9} fill="hsl(var(--muted-foreground))" fontFamily="system-ui">{n.subproject}</text>
              )}
              {isCrit && (
                <circle cx={W - 10} cy={10} r={4} fill={`hsl(${HEALTH_HSL.red})`} />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function Interrelations() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data, isLoading, isError, refetch } = useGetFpeInterrelations(projectId);

  const nodes: Node[] = (data?.nodes as Node[]) ?? [];
  const edges: Edge[] = (data?.edges as Edge[]) ?? [];
  const criticalPath: string[] = (data?.criticalPath as string[]) ?? [];
  const floatDist: FloatDist = (data?.floatDistribution as FloatDist) ?? { negative: 0, zero: 0, low: 0, medium: 0, high: 0 };

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Interrelation Graph"
        description="Predecessor/successor dependency network, critical path, and float distribution."
        actions={
          <Link href={`/projects/${projectId}/simulation`}>
            <Button variant="outline" size="sm">
              <Dices className="h-4 w-4" /> Simulate
            </Button>
          </Link>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {isError && <FpeErrorState testId="error-interrelations" onRetry={() => refetch()} />}
        {isLoading && <CardGridSkeleton count={3} />}

        {!isError && !isLoading && data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Total Nodes" value={String(nodes.length)} sublabel="activities in graph" icon={Network} accent="191 75% 48%" testId="tile-nodes" />
              <MetricTile label="Total Edges" value={String(edges.length)} sublabel="predecessor links" icon={Activity} accent="265 55% 66%" testId="tile-edges" />
              <MetricTile label="Critical Path" value={String(criticalPath.length)} sublabel="critical activities" icon={Activity} accent={HEALTH_HSL.red} testId="tile-crit-path" />
              <MetricTile label="Longest Path" value={`${Math.round(data.longestPath ?? 0)} d`} sublabel="deterministic" icon={Network} accent="38 95% 56%" testId="tile-longest-path" />
            </div>

            {/* Float distribution */}
            <div className="rounded-lg border border-card-border bg-card p-5">
              <SectionLabel className="mb-4">Float Distribution</SectionLabel>
              <div className="flex flex-wrap gap-4">
                {[
                  { key: 'negative', label: 'Negative', accent: HEALTH_HSL.red, val: floatDist.negative },
                  { key: 'zero', label: 'Zero (Critical)', accent: HEALTH_HSL.yellow, val: floatDist.zero },
                  { key: 'low', label: '1–5 days', accent: '38 60% 56%', val: floatDist.low },
                  { key: 'medium', label: '6–20 days', accent: '191 75% 48%', val: floatDist.medium },
                  { key: 'high', label: '21+ days', accent: HEALTH_HSL.green, val: floatDist.high },
                ].map((item) => (
                  <div key={item.key} className="flex items-center gap-2" data-testid={`float-${item.key}`}>
                    <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: `hsl(${item.accent})` }} />
                    <span className="font-mono text-sm font-bold tabular-nums">{item.val}</span>
                    <span className="text-xs text-muted-foreground">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Critical path activities */}
            {criticalPath.length > 0 && (
              <div>
                <SectionLabel className="mb-3">Critical Path Activities ({criticalPath.length})</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {criticalPath.slice(0, 60).map((actId) => {
                    const node = nodes.find((n) => n.id === actId);
                    return (
                      <Badge
                        key={actId}
                        variant="outline"
                        className="font-mono text-[10px]"
                        style={{ borderColor: `hsl(${HEALTH_HSL.red} / 0.5)`, color: `hsl(${HEALTH_HSL.red})` }}
                        data-testid={`badge-crit-${actId}`}
                      >
                        {actId}
                      </Badge>
                    );
                  })}
                  {criticalPath.length > 60 && (
                    <Badge variant="secondary" className="text-[10px]">+{criticalPath.length - 60} more</Badge>
                  )}
                </div>
              </div>
            )}

            {/* SVG graph */}
            {nodes.length > 0 ? (
              <DependencyGraph nodes={nodes} edges={edges} criticalPath={criticalPath} />
            ) : (
              <FpeEmptyState icon={Network} title="No network data" description="Import a schedule file with predecessor relationships to view the dependency graph." testId="empty-interrelations" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
