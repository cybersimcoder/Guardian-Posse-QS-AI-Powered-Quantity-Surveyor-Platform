/**
 * EvidenceHubCenter.tsx
 *
 * Multi-framework compliance evidence landing page.
 * Fetches live status from every framework hub and shows:
 *   - Compliance score + POAM count per framework
 *   - One-click POAM xlsx + Evidence xlsx downloads
 *   - Link to the detailed per-framework page
 */
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { getApiBase, apiHeaders } from '@/lib/api';
import { classifyHubStatus } from '@/lib/evidenceRoutes';
import RouteGuide from '@/components/RouteGuide';
import {
  Shield, FileSpreadsheet, Loader2, ExternalLink,
  CheckCircle2, AlertTriangle, TrendingUp, Download,
} from 'lucide-react';

// ── Hub catalogue ─────────────────────────────────────────────────────────────

interface HubDef {
  id: string;
  label: string;
  version: string;
  hexColor: string;
  endpoint: string;
  pagePath: string;
  families: string[];
}

const HUBS: HubDef[] = [
  {
    id: 'cmmc',
    label: 'CMMC Level 2',
    version: 'NIST SP 800-171 Rev 2 · 110 Practices',
    hexColor: '#10B981',
    endpoint: 'cmmc-hub',
    pagePath: '/cmmc-l2',
    families: ['AC','AT','AU','CA','CM','IA','IR','MA','MP','PE','PL','PS','RA','SA','SC','SI'],
  },
  {
    id: 'fedramp',
    label: 'FedRAMP Moderate',
    version: 'NIST SP 800-53 Rev 5',
    hexColor: '#38BDF8',
    endpoint: 'fedramp-hub',
    pagePath: '/fedramp',
    families: ['AC','AU','CA','CM','CP','IA','IR','MA','PE','RA','SC','SI'],
  },
  {
    id: 'hipaa',
    label: 'HIPAA Security Rule',
    version: '45 CFR Part 164 Subpart C',
    hexColor: '#8B5CF6',
    endpoint: 'hipaa-hub',
    pagePath: '/hipaa',
    families: ['ADM','PHY','TECH','ORG','POL'],
  },
  {
    id: 'nerccip',
    label: 'NERC CIP',
    version: 'CIP-002 through CIP-014',
    hexColor: '#F97316',
    endpoint: 'nerc-hub',
    pagePath: '/nerc-cip',
    families: ['CIP-002','CIP-003','CIP-004','CIP-005','CIP-006','CIP-007','CIP-008','CIP-009','CIP-010','CIP-011','CIP-012','CIP-013','CIP-014'],
  },
  {
    id: 'soc2',
    label: 'SOC 2 Type II',
    version: 'AICPA Trust Service Criteria 2017',
    hexColor: '#EC4899',
    endpoint: 'soc2-hub',
    pagePath: '/soc2',
    families: ['CC1','CC2','CC3','CC4','CC5','CC6','CC7','CC8','CC9','A1','C1'],
  },
  {
    id: 'pci',
    label: 'PCI DSS 4.0',
    version: 'PCI DSS v4.0 · 12 Requirements',
    hexColor: '#EF4444',
    endpoint: 'pci-hub',
    pagePath: '/pci-dss',
    families: ['R1','R2','R3','R4','R5','R6','R7','R8','R9','R10','R11','R12'],
  },
  {
    id: 'iso27001',
    label: 'ISO/IEC 27001:2022',
    version: 'Annex A · 93 Controls',
    hexColor: '#6366F1',
    endpoint: 'iso27001-hub',
    pagePath: '/iso-27001',
    families: ['A.5','A.6','A.7','A.8'],
  },
  {
    id: 'nist800171',
    label: 'NIST SP 800-171 Rev 2',
    version: '14 Families · 110 Practices',
    hexColor: '#F59E0B',
    endpoint: 'nist800171-hub',
    pagePath: '/nist-800-171',
    families: ['AC','AT','AU','CM','IA','IR','MA','MP','PS','PE','RA','CA','SC','SI'],
  },
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface HubStatus {
  totalControls: number;
  met: number;
  partial: number;
  notMet: number;
  na: number;
  score: number;
  overdueCount?: number;
}

// ── Download helper ───────────────────────────────────────────────────────────

async function downloadExcel(endpoint: string, type: 'poam' | 'evidence', hubId: string) {
  const url = `${getApiBase()}/api/${endpoint}/export/${type}.xlsx`;
  const res = await fetch(url, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `gp-${hubId}-${type}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}

// ── Hub card ──────────────────────────────────────────────────────────────────

function HubCard({ hub, status, loading }: {
  hub: HubDef;
  status: HubStatus | null;
  loading: boolean;
}) {
  const [dlState, setDlState] = useState<Record<string, boolean>>({});

  const score  = status?.score ?? 0;
  const poam   = (status?.partial ?? 0) + (status?.notMet ?? 0);
  const barPct = `${score}%`;
  const barColor = score >= 95 ? '#10B981' : score >= 80 ? '#EAB308' : '#EF4444';

  async function dl(type: 'poam' | 'evidence') {
    setDlState(s => ({ ...s, [type]: true }));
    try { await downloadExcel(hub.endpoint, type, hub.id); }
    catch (e) { console.error('Download failed', e); }
    finally { setDlState(s => ({ ...s, [type]: false })); }
  }

  return (
    <div className="flex flex-col bg-card border border-border/60 rounded-xl overflow-hidden hover:border-border transition-colors">
      {/* Accent bar */}
      <div className="h-1 w-full" style={{ backgroundColor: hub.hexColor }} />

      <div className="p-5 flex flex-col flex-1 gap-4">
        {/* Title row */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div
              className="inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded border mb-1.5"
              style={{ color: hub.hexColor, borderColor: `${hub.hexColor}40`, backgroundColor: `${hub.hexColor}12` }}
            >
              {hub.label}
            </div>
            <p className="text-[11px] text-muted-foreground font-mono">{hub.version}</p>
          </div>
          <Link
            href={hub.pagePath}
            className="flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
            title="View detailed evidence page"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        </div>

        {/* Score / POAM stats */}
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-xs">Loading status…</span>
          </div>
        ) : status ? (
          <div className="space-y-3">
            {/* Score bar */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-[11px] text-muted-foreground">Catalogue mapping</span>
                <span className="text-sm font-bold font-mono" style={{ color: barColor }}>{score}%</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: barPct, backgroundColor: barColor }} />
              </div>
            </div>
            {/* Stat chips */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[
                { label: 'Total', value: status.totalControls, color: 'text-foreground' },
                { label: 'MET',   value: status.met,           color: 'text-emerald-400' },
                { label: 'PART',  value: status.partial,       color: 'text-yellow-400' },
                { label: 'POAM',  value: poam,                 color: poam > 0 ? 'text-red-400' : 'text-muted-foreground' },
              ].map(s => (
                <div key={s.label} className="bg-muted/30 rounded-lg py-2 px-1">
                  <div className={`text-base font-bold font-mono ${s.color}`}>{s.value}</div>
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider">{s.label}</div>
                </div>
              ))}
            </div>
            {/* Overdue badge */}
            {(status.overdueCount ?? 0) > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30">
                <AlertTriangle className="w-3 h-3 text-red-400 flex-shrink-0" />
                <span className="text-[11px] font-medium text-red-400">
                  {status.overdueCount} POAM item{status.overdueCount !== 1 ? 's' : ''} past scheduled completion
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground italic">Status unavailable — see notice above</p>
        )}

        {/* Family tags */}
        <div className="flex flex-wrap gap-1">
          {hub.families.slice(0, 8).map(f => (
            <span key={f} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-muted/40 text-muted-foreground border border-border/40">{f}</span>
          ))}
          {hub.families.length > 8 && (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-muted/40 text-muted-foreground border border-border/40">+{hub.families.length - 8}</span>
          )}
        </div>

        {/* Download buttons */}
        <div className="flex gap-2 mt-auto pt-2 border-t border-border/40">
          {(['poam', 'evidence'] as const).map(type => (
            <button
              key={type}
              disabled={!!dlState[type]}
              onClick={() => dl(type)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 text-[11px] font-medium border border-border/60 rounded-lg text-muted-foreground hover:text-foreground hover:border-border transition-all disabled:opacity-50"
              title={type === 'poam' ? 'Download POA&M Excel register' : 'Download Evidence Collection Excel'}
            >
              {dlState[type]
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <FileSpreadsheet className="w-3 h-3" />
              }
              {type === 'poam' ? 'POA&M' : 'Evidence'} .xlsx
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function EvidenceHubCenter() {
  const [statuses, setStatuses] = useState<Record<string, HubStatus | null>>({});
  const [loading, setLoading]   = useState<Record<string, boolean>>(
    Object.fromEntries(HUBS.map(h => [h.id, true])),
  );
  const [consolidatedDl, setConsolidatedDl] = useState(false);
  const [crosswalkDl, setCrosswalkDl]       = useState(false);

  async function downloadConsolidated() {
    setConsolidatedDl(true);
    try {
      const url = `${getApiBase()}/api/evidence-hub/export/consolidated.xlsx`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `gp-all-frameworks-evidence-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
    } catch (e) {
      console.error('Consolidated download failed', e);
    } finally {
      setConsolidatedDl(false);
    }
  }

  const [failures, setFailures] = useState<Record<string, string | null>>({});
  const [reload, setReload] = useState(0);
  useEffect(() => {
    HUBS.forEach(async hub => {
      try {
        const res = await fetch(
          `${getApiBase()}/api/${hub.endpoint}/status`,
          { headers: apiHeaders() },
        );
        const data = res.ok ? await res.json() as HubStatus : undefined;
        const result = classifyHubStatus(res.status, data);
        setFailures(f => ({ ...f, [hub.id]: result.kind === 'ok' ? null : result.kind === 'error' ? result.message : result.kind === 'signed-out' ? 'Sign in to load catalogue status' : 'Your account cannot read this catalogue' }));
        setStatuses(s => ({ ...s, [hub.id]: result.kind === 'ok' ? result.data : null }));
      } catch {
        setFailures(f => ({ ...f, [hub.id]: 'Catalogue status request failed' }));
        setStatuses(s => ({ ...s, [hub.id]: null }));
      } finally {
        setLoading(l => ({ ...l, [hub.id]: false }));
      }
    });
  }, [reload]);

  async function downloadCrosswalk() {
    setCrosswalkDl(true);
    try {
      const url = `${getApiBase()}/api/evidence-hub/export/crosswalk.xlsx`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `gp-multi-framework-crosswalk-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
    } catch (e) {
      console.error('Crosswalk download failed', e);
    } finally {
      setCrosswalkDl(false);
    }
  }

  // Aggregate posture across loaded hubs
  const loaded = HUBS.filter(h => statuses[h.id] != null);
  const avgScore = loaded.length > 0
    ? Math.round(loaded.reduce((acc, h) => acc + (statuses[h.id]?.score ?? 0), 0) / loaded.length)
    : null;
  const totalPoam     = loaded.reduce((acc, h) => acc + (statuses[h.id]?.partial ?? 0) + (statuses[h.id]?.notMet ?? 0), 0);
  const totalControls = loaded.reduce((acc, h) => acc + (statuses[h.id]?.totalControls ?? 0), 0);
  const totalOverdue  = loaded.reduce((acc, h) => acc + (statuses[h.id]?.overdueCount ?? 0), 0);

  const stillLoading = HUBS.some(h => loading[h.id]);

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-5 h-5 text-primary" />
            <span className="text-[11px] font-mono font-bold text-primary uppercase tracking-widest">
              Compliance Evidence Center
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Multi-Framework Evidence Hub
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Unified compliance posture across all frameworks GP covers — CMMC L2, FedRAMP Moderate,
            HIPAA Security Rule, NERC CIP, SOC 2 Type II, PCI DSS 4.0, ISO/IEC 27001:2022, and
            NIST SP 800-171 Rev 2. Generate live POA&amp;M registers and evidence workbooks per framework,
            or download all 8 in one consolidated workbook.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={downloadConsolidated}
              disabled={consolidatedDl}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {consolidatedDl
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Download className="w-4 h-4" />
              }
              Download All Frameworks (Consolidated .xlsx)
            </button>
            <button
              onClick={downloadCrosswalk}
              disabled={crosswalkDl}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-foreground text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {crosswalkDl
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <FileSpreadsheet className="w-4 h-4" />
              }
              Evidence Crosswalk (10 GP Artifacts × 8 Frameworks .xlsx)
            </button>
          </div>
        </div>

        {/* Aggregate summary bar */}
        {!stillLoading && loaded.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            {[
              {
                icon: <TrendingUp className="w-4 h-4" />,
                label: 'Average catalogue mapping %',
                value: avgScore != null ? `${avgScore}%` : '—',
                color: avgScore != null && avgScore >= 90 ? 'text-emerald-400' : 'text-yellow-400',
              },
              {
                icon: <CheckCircle2 className="w-4 h-4" />,
                label: 'Catalogue requirements listed',
                value: totalControls.toLocaleString(),
                color: 'text-sky-400',
              },
              {
                icon: <AlertTriangle className="w-4 h-4" />,
                label: 'Catalogue items not marked met',
                value: totalPoam.toLocaleString(),
                color: totalPoam > 0 ? 'text-yellow-400' : 'text-emerald-400',
              },
              ...(totalOverdue > 0 ? [{
                icon: <AlertTriangle className="w-4 h-4" />,
                label: 'Overdue POAM Items',
                value: totalOverdue.toLocaleString(),
                color: 'text-red-400',
              }] : []),
            ].map(s => (
              <div key={s.label} className="bg-card border border-border/60 rounded-xl p-5 flex items-center gap-4">
                <div className={`${s.color} opacity-60 flex-shrink-0`}>{s.icon}</div>
                <div>
                  <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
                  <div className="text-[11px] text-muted-foreground">{s.label}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mb-6 space-y-3">
          <p className="rounded-md border-l-2 border-amber-500 bg-card px-4 py-3 text-xs text-muted-foreground" data-testid="text-catalogue-disclaimer">
            These figures come from each framework's static reference catalogue, not from your collected or reviewed evidence. They are not an assessment score.
            Frameworks that failed to load are excluded from the totals and listed below.
          </p>
          {HUBS.some(h => failures[h.id]) && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-amber-500/40 bg-card px-4 py-3 text-xs text-amber-300" data-testid="status-hub-failures">
              <span>{HUBS.filter(h => failures[h.id]).map(h => `${h.id}: ${failures[h.id]}`).join(' · ')}</span>
              <button data-testid="button-retry-hub-status" className="underline" onClick={() => { setLoading(Object.fromEntries(HUBS.map(h => [h.id, true]))); setReload(r => r + 1); }}>Retry</button>
            </div>
          )}
          <RouteGuide path="/evidence-hub" />
        </div>

        {/* Framework cards grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {HUBS.map(hub => (
            <HubCard
              key={hub.id}
              hub={hub}
              status={statuses[hub.id] ?? null}
              loading={!!loading[hub.id]}
            />
          ))}
        </div>

        {/* Footer */}
        <div className="mt-10 rounded-xl border border-border/40 bg-muted/10 p-5 text-[11px] text-muted-foreground leading-relaxed">
          <strong className="text-foreground">About POA&amp;M Exports</strong> — Each xlsx export is
          generated live from the control catalogue stored in the GP API server. POA&amp;M items are
          automatically derived from controls with status PARTIAL or NOT_MET. Scheduled completion
          dates are persisted on first POAM generation (90 days for PARTIAL, 180 days for NOT_MET)
          so overdue detection is accurate across sessions — items past their stored completion date
          are highlighted in red in the xlsx and flagged with an overdue badge here. Notes can be
          added to any item via{' '}
          <code className="text-foreground bg-muted/40 px-1 rounded">
            POST /api/{'{hub}'}/poam/{'{id}'}/note
          </code>.{' '}
          Daily posture snapshots are written to the compliance_posture_snapshots table and queryable
          via <code className="text-foreground bg-muted/40 px-1 rounded">GET /api/evidence-hub/trend</code>.{' '}
          All exports are CRTA-anchored and sealed with a Guardian Posse receipt primitive.
        </div>
      </div>
    </div>
  );
}
