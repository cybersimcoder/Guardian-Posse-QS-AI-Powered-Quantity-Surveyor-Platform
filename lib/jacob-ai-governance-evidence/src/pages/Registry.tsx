import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, AlertCircle, Loader2, RefreshCw, ChevronDown, ChevronUp,
  Search, CheckCircle2, AlertTriangle, Clock,
} from 'lucide-react';
import { apiHeaders, getApiBase } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────

type ControlStatus = 'MET' | 'PARTIAL' | 'OPEN-POAM' | 'CATALOG_ONLY';

interface Control {
  id: string;
  title: string;
  status: ControlStatus;
  mechanism: string;
  gpReceipt: string;
  poamId?: string;
}

interface Family {
  abbrev: string;
  name: string;
  practices: number;
  met?: number;
  catalogOnly?: boolean;
  score: number;
  gpReceipt: string;
  controls: Control[];
}

interface RegistryData {
  framework: string;
  total: number;
  met?: number;
  catalogOnly?: boolean;
  disclaimer?: string;
  families: Family[];
}

// ── Fetcher ───────────────────────────────────────────────────────────────────

async function fetchRegistry(): Promise<RegistryData> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/otcomply/intelligence/control-registry`, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<RegistryData>;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusChip({ status }: { status: ControlStatus }) {
  if (status === 'CATALOG_ONLY') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900/40 text-slate-300 border border-slate-700/30">
      <Clock className="w-2.5 h-2.5" /> CATALOG ONLY
    </span>
  );
  if (status === 'MET') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-400 border border-emerald-700/30">
      <CheckCircle2 className="w-2.5 h-2.5" /> MET
    </span>
  );
  if (status === 'OPEN-POAM') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-400 border border-yellow-700/30">
      <AlertTriangle className="w-2.5 h-2.5" /> OPEN-POAM
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-900/40 text-orange-400 border border-orange-700/30">
      <Clock className="w-2.5 h-2.5" /> PARTIAL
    </span>
  );
}

function FamilyBlock({
  family, filter, searchQ, catalogOnly,
}: {
  family: Family;
  filter: string;
  searchQ: string;
  catalogOnly: boolean;
}) {
  const [open, setOpen] = useState(false);

  const filteredControls = useMemo(() => {
    let controls = family.controls;
    if (filter === 'MET') controls = controls.filter(c => c.status === 'MET');
    if (filter === 'PARTIAL') controls = controls.filter(c => c.status === 'PARTIAL');
    if (filter === 'OPEN-POAM') controls = controls.filter(c => c.status === 'OPEN-POAM');
    if (filter === 'CATALOG_ONLY') controls = controls.filter(c => c.status === 'CATALOG_ONLY');
    if (searchQ) {
      const q = searchQ.toLowerCase();
      controls = controls.filter(c =>
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.mechanism.toLowerCase().includes(q)
      );
    }
    return controls;
  }, [family.controls, filter, searchQ]);

  // If filtering hides all controls for this family, hide the family card too
  if ((filter !== 'ALL' || searchQ) && filteredControls.length === 0) return null;

  const scoreColor = family.score >= 95 ? 'text-emerald-400' : family.score >= 80 ? 'text-yellow-400' : 'text-red-400';
  const barColor = family.score >= 95 ? 'bg-emerald-500' : family.score >= 80 ? 'bg-yellow-500' : 'bg-red-500';
  const poamCount = family.controls.filter(c => c.status === 'OPEN-POAM').length;

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:border-primary/30 transition-colors">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-4 p-5 text-left group"
      >
        <div className="p-2 bg-primary/10 rounded shrink-0">
          <Shield className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <span className="font-mono text-sm font-bold text-primary">{family.abbrev}</span>
            <span className="text-sm font-semibold text-foreground">{family.name}</span>
            {poamCount > 0 && (
              <span className="text-[10px] font-mono text-yellow-400 bg-yellow-900/20 border border-yellow-700/30 px-1.5 py-0.5 rounded">
                {poamCount} POAM
              </span>
            )}
          </div>
          {catalogOnly ? <p className="text-xs text-slate-300">Catalog only · {family.practices} practices · not assessed</p> : <div className="flex items-center gap-3">
            <div className="flex-1 h-1 bg-border/60 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${family.score}%` }} />
            </div>
            <span className={`text-xs font-mono font-bold ${scoreColor} shrink-0`}>{family.score}%</span>
            <span className="text-xs text-muted-foreground font-mono shrink-0">{family.met}/{family.practices}</span>
          </div>}
        </div>
        <div className="flex items-center gap-2 shrink-0 pl-2">
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/60 overflow-x-auto">
              <table className="w-full text-xs min-w-[640px]">
                <thead>
                  <tr className="bg-muted/20 border-b border-border/40">
                    <th className="text-left py-2.5 px-4 font-mono text-muted-foreground uppercase tracking-wider">Practice ID</th>
                    <th className="text-left py-2.5 px-4 font-mono text-muted-foreground uppercase tracking-wider">Title</th>
                    <th className="text-left py-2.5 px-4 font-mono text-muted-foreground uppercase tracking-wider">Status</th>
                    <th className="text-left py-2.5 px-4 font-mono text-muted-foreground uppercase tracking-wider">Mechanism</th>
                    <th className="text-left py-2.5 px-4 font-mono text-muted-foreground uppercase tracking-wider">GP Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredControls.map((ctrl, i) => (
                    <tr
                      key={ctrl.id}
                      className={`border-b border-border/20 hover:bg-muted/10 transition-colors ${
                        i === filteredControls.length - 1 ? 'border-b-0' : ''
                      } ${ctrl.status === 'OPEN-POAM' ? 'bg-yellow-900/5' : ''}`}
                    >
                      <td className="py-2.5 px-4 font-mono text-primary font-semibold whitespace-nowrap">{ctrl.id}</td>
                      <td className="py-2.5 px-4 text-foreground/90 max-w-[200px]">{ctrl.title}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap"><StatusChip status={ctrl.status} /></td>
                      <td className="py-2.5 px-4 text-muted-foreground max-w-[280px] leading-snug">{ctrl.mechanism}</td>
                      <td className="py-2.5 px-4 font-mono text-primary/70 whitespace-nowrap">
                        {catalogOnly ? "Not supplied — catalog reference only" : ctrl.gpReceipt}
                        {ctrl.poamId && (
                          <span className="ml-2 text-yellow-400/80">· {ctrl.poamId}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredControls.length === 0 && (
                <div className="text-center py-6 text-muted-foreground text-xs">
                  No controls match the current filter.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Registry() {
  const [filter, setFilter] = useState<'ALL' | ControlStatus>('ALL');
  const [searchQ, setSearchQ] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['control-registry'],
    queryFn: fetchRegistry,
    staleTime: 10 * 60 * 1000,
  });
  const catalogOnly = data?.catalogOnly === true ||
    (!!data?.families.length && data.families.every(f => f.controls.every(c => c.status === 'CATALOG_ONLY')));

  const filterCounts = useMemo(() => {
    if (!data) return { ALL: 0, MET: 0, PARTIAL: 0, 'OPEN-POAM': 0, CATALOG_ONLY: 0 };
    const all = data.families.flatMap(f => f.controls);
    return {
      ALL: all.length,
      MET: all.filter(c => c.status === 'MET').length,
      PARTIAL: all.filter(c => c.status === 'PARTIAL').length,
      'OPEN-POAM': all.filter(c => c.status === 'OPEN-POAM').length,
      CATALOG_ONLY: all.filter(c => c.status === 'CATALOG_ONLY').length,
    };
  }, [data]);

  return (
    <div className="min-h-screen pt-16">
      {/* Hero */}
      <section className="py-12 border-b border-border/50 bg-card/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-block px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-3">
              CMMC Level 2 · 110 Controls
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2">
              Evidence <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>Registry</span>
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              All 110 NIST SP 800-171 Revision 2 practices organized by control family. This reference catalog is not an assessment result or proof of implementation. Open an authenticated evidence snapshot for scoped evidence.
            </p>
          </motion.div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Controls bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6">
          {/* Search */}
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search practices, titles, mechanisms…"
              value={searchQ}
              onChange={e => setSearchQ(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-card border border-border rounded focus:outline-none focus:border-primary/60 text-foreground placeholder:text-muted-foreground/60"
            />
          </div>

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'CATALOG_ONLY', 'MET', 'PARTIAL', 'OPEN-POAM'] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                disabled={!data || isError || (catalogOnly && f !== 'ALL' && f !== 'CATALOG_ONLY')}
                title={catalogOnly && f !== 'ALL' && f !== 'CATALOG_ONLY' ? 'Assessment statuses are not available in the static catalog.' : undefined}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 text-xs font-mono rounded border transition-all disabled:opacity-40 ${
                  filter === f
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
                }`}
              >
                {f === 'CATALOG_ONLY' ? 'CATALOG ONLY' : f}
                {data && (!catalogOnly || f === 'ALL' || f === 'CATALOG_ONLY') && <span className="ml-1.5 opacity-70">({filterCounts[f]})</span>}
              </button>
            ))}
          </div>

          {/* Refresh */}
          <button
            onClick={() => refetch()}
            className="p-2 text-muted-foreground border border-border/50 rounded hover:bg-muted/40 transition-all shrink-0"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-24 gap-3 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading control registry…</span>
          </div>
        )}

        {isError && (
          <div className="text-center py-16">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Failed to load registry.</p>
            <button onClick={() => refetch()} className="mt-3 px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90">
              Retry
            </button>
          </div>
        )}

        {data && !isError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="space-y-3"
          >
            {/* Summary row */}
            <div className="flex items-center justify-between text-xs text-muted-foreground font-mono mb-4">
              <span>{data.framework} · {catalogOnly ? `${data.total} catalog practices · not assessed` : Number.isFinite(data.met) ? `${data.met}/${data.total} controls met` : 'Assessment result unavailable'} · {data.families.length} families</span>
              <Link
                href="/packages"
                className="flex items-center gap-1.5 text-primary hover:underline"
              >
                Open authenticated evidence snapshot
              </Link>
            </div>
            {catalogOnly && <p role="status" className="rounded border border-sky-500/30 bg-sky-500/5 p-3 text-sm text-muted-foreground">
              {data.disclaimer ?? 'Static reference catalog only. No assessment score, accepted evidence, or verified chain receipt is supplied by this catalog.'}
            </p>}

            {data.families.map((family) => (
              <FamilyBlock
                key={family.abbrev}
                family={family}
                filter={filter}
                searchQ={searchQ}
                catalogOnly={catalogOnly}
              />
            ))}

            <div className="text-xs text-muted-foreground/50 text-center pt-4 font-mono">
              {catalogOnly ? 'Reference identifiers only · no verified receipts or posture score supplied' : 'OICCF-CR per-family receipts · OICCP-CR posture snapshot · FAM-OIC GP-#1438–#1447'}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
