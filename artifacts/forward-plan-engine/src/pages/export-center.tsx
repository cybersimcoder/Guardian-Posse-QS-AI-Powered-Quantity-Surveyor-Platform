import { useState } from 'react';
import { useParams } from 'wouter';
import { useExportFpeProject, useGetFpeProject, useGetFpeSimulation, useGenerateFpeWeeklyReport } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { SectionLabel } from '@/components/fpe/metric-tile';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  FileOutput, Download, Loader2, CheckCircle2, FileText, FileSpreadsheet,
  BarChart3, Lock, Zap,
} from 'lucide-react';
import { formatDate, EXPORT_FORMAT_LABELS } from '@/lib/fpe-format';

type ExportFormat = {
  key: string;
  label: string;
  ext: string;
  desc: string;
  icon: React.ElementType;
};

const EXPORT_FORMATS: ExportFormat[] = [
  { key: 'xer', label: 'Primavera P6 — XER', ext: '.xer', desc: 'Native P6 import format. Activities, predecessors, PERT-adjusted durations at selected confidence.', icon: FileText },
  { key: 'p6xml', label: 'Primavera P6 — XML', ext: '.xml', desc: 'P6 XML export. Compatible with EPPM and P6 Professional.', icon: FileText },
  { key: 'cobra_csv', label: 'Deltek Cobra — CSV', ext: '.csv', desc: 'CBS-based EVM export with BAC/EV/AC/ETC/EAC/CPI/SPI columns.', icon: FileSpreadsheet },
  { key: 'cobra_xml', label: 'Deltek Cobra — XML', ext: '.xml', desc: 'Structured CBS element XML for Cobra and EVM system import.', icon: FileText },
  { key: 'excel', label: 'Excel Workbook', ext: '.xlsx', desc: 'Three sheets: Activity Register, Variance Summary by Subproject, Monte Carlo Results.', icon: FileSpreadsheet },
];

export default function ExportCenter() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data: sim } = useGetFpeSimulation(projectId);
  const exportProject = useExportFpeProject();
  const generateReport = useGenerateFpeWeeklyReport();
  const { toast } = useToast();

  const [confidenceLevel, setConfidenceLevel] = useState('p80');
  const [lastExported, setLastExported] = useState<string | null>(null);
  const [reportGenerated, setReportGenerated] = useState(false);

  async function handleExport(format: string, ext: string) {
    exportProject.mutate(
      { id: projectId, data: { format, confidenceLevel } },
      {
        onSuccess: (blob) => {
          const url = URL.createObjectURL(blob as unknown as Blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${project?.name?.replace(/\s+/g, '_') ?? 'project'}_FPE${ext}`;
          a.click();
          URL.revokeObjectURL(url);
          setLastExported(format);
          toast({ title: 'Export ready', description: `${EXPORT_FORMAT_LABELS[format] ?? format} downloaded.` });
        },
        onError: () => toast({ title: 'Export failed', variant: 'destructive' }),
      },
    );
  }

  async function handleWeeklyReport() {
    generateReport.mutate(
      { id: projectId },
      {
        onSuccess: (data) => {
          const json = JSON.stringify(data.report, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${project?.name?.replace(/\s+/g, '_') ?? 'project'}_BOPH-CR_${new Date().toISOString().split('T')[0]}.json`;
          a.click();
          URL.revokeObjectURL(url);
          setReportGenerated(true);
          toast({
            title: 'BOPH-CR report generated',
            description: `Receipt: ${data.report.receipt}`,
          });
        },
        onError: () => toast({ title: 'Report generation failed', variant: 'destructive' }),
      },
    );
  }

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Export Center"
        description="Download the forward plan, schedule, and cost data in your preferred format."
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {/* Confidence selector */}
        <div className="flex flex-wrap items-end gap-4 rounded-lg border border-card-border bg-card p-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Schedule Confidence Level (for XER / P6 XML)</Label>
            <Select value={confidenceLevel} onValueChange={setConfidenceLevel}>
              <SelectTrigger className="w-52" data-testid="select-confidence">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="p10">P10 — 10% Confidence (Optimistic)</SelectItem>
                <SelectItem value="p50">P50 — 50% Confidence (Median)</SelectItem>
                <SelectItem value="p80">P80 — 80% Confidence (Recommended)</SelectItem>
                <SelectItem value="p90">P90 — 90% Confidence (Conservative)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {sim && (
            <div className="text-xs text-muted-foreground">
              Simulation on file · P80 finish <span className="font-mono text-foreground">{formatDate(sim.p80FinishDate)}</span>
            </div>
          )}
          {!sim && (
            <div className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              ⚠ No simulation results — run Monte Carlo first to get probabilistic finish dates in exports.
            </div>
          )}
        </div>

        {/* Format cards */}
        <div>
          <SectionLabel className="mb-3">Schedule & Cost Exports</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EXPORT_FORMATS.map((fmt) => {
              const Icon = fmt.icon;
              const isThis = exportProject.isPending && lastExported === fmt.key;
              const wasExported = lastExported === fmt.key && !exportProject.isPending;
              return (
                <div
                  key={fmt.key}
                  className="flex flex-col gap-3 rounded-lg border border-card-border bg-card p-4"
                  data-testid={`card-export-${fmt.key}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/25 bg-primary/10">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{fmt.label}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{fmt.ext}</div>
                      </div>
                    </div>
                    {wasExported && <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />}
                  </div>
                  <p className="text-xs text-muted-foreground">{fmt.desc}</p>
                  <Button
                    onClick={() => handleExport(fmt.key, fmt.ext)}
                    disabled={exportProject.isPending}
                    className="mt-auto w-full"
                    variant={wasExported ? 'secondary' : 'default'}
                    data-testid={`button-export-${fmt.key}`}
                  >
                    {isThis ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Preparing…</>
                    ) : (
                      <><Download className="h-4 w-4" /> Download</>
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Operations Reports */}
        <div>
          <SectionLabel className="mb-3">Operations Reports</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* BOPH-CR Weekly Ops Report */}
            <div
              className="flex flex-col gap-3 rounded-lg border border-cyan-500/20 bg-card p-4"
              data-testid="card-export-boph-cr"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-cyan-500/25 bg-cyan-500/10">
                    <BarChart3 className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">Weekly Ops Report</div>
                    <div className="font-mono text-[10px] text-muted-foreground">.json · BOPH-CR</div>
                  </div>
                </div>
                {reportGenerated && !generateReport.isPending && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <p className="text-xs text-muted-foreground">
                  Sealed weekly summary sealed from schedule data — EVM metrics, milestone billing triggers,
                  variance actions, and a CRTA-anchored HMAC receipt.
                </p>
                <div className="flex flex-wrap gap-1">
                  {['DOE-STD-7101', 'ANSI/EIA-748', 'BOPH-CR v1.0'].map(tag => (
                    <span key={tag} className="rounded-full border border-cyan-500/20 bg-cyan-500/8 px-2 py-0 font-mono text-[9px] text-cyan-400">{tag}</span>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-border/30 bg-muted/20 px-3 py-2">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock className="h-3 w-3 text-cyan-400" />
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-cyan-400">What gets sealed</span>
                </div>
                <div className="font-mono text-[9px] text-muted-foreground leading-relaxed">
                  Activity count · SPI · CPI · BAC · EAC · billing-ready milestones · variance actions · causal input hash
                </div>
              </div>

              <Button
                onClick={handleWeeklyReport}
                disabled={generateReport.isPending}
                className="mt-auto w-full gap-2"
                variant={reportGenerated && !generateReport.isPending ? 'secondary' : 'default'}
                data-testid="button-export-boph-cr"
              >
                {generateReport.isPending ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Sealing report…</>
                ) : (
                  <><Zap className="h-4 w-4" /> Generate BOPH-CR</>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
