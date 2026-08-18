/**
 * Evidence Chain Custody Ledger (ECCL)
 *
 * Postgres-persisted tamper-evident log of every evidence collection
 * event across all compliance frameworks. Each entry is chain-linked
 * via SHA-256 (eventId + artifactHash + prevHash + timestamp).
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  Link2, Loader2, FileSpreadsheet, Plus, RefreshCw,
  CheckCircle2, AlertTriangle, ChevronRight,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

interface EcclEvent {
  id:           number;
  event_id:     string;
  hub_id:       string;
  framework_id: string;
  control_id:   string;
  event_type:   string;
  artifact_name:string;
  artifact_hash:string;
  crta_receipt: string;
  collected_at: string;
  collected_by: string;
  chain_seq:    number;
  prev_hash:    string;
  chain_hash:   string;
  notes:        string;
}

const EVENT_TYPE_BADGE: Record<string, string> = {
  EVIDENCE_COLLECTED:   'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  POAM_GENERATED:       'bg-sky-500/15 text-sky-400 border-sky-500/30',
  POLICY_REVIEWED:      'bg-violet-500/15 text-violet-400 border-violet-500/30',
  PARTIAL_REMEDIATION:  'bg-amber-500/15 text-amber-400 border-amber-500/30',
  BASELINE_CAPTURED:    'bg-teal-500/15 text-teal-400 border-teal-500/30',
};

const HUB_OPTIONS = [
  { value: '', label: 'All Frameworks' },
  { value: 'cmmc-hub',       label: 'CMMC Level 2'        },
  { value: 'fedramp-hub',    label: 'FedRAMP Moderate'    },
  { value: 'hipaa-hub',      label: 'HIPAA Security Rule' },
  { value: 'nerc-hub',       label: 'NERC CIP'            },
  { value: 'soc2-hub',       label: 'SOC 2 Type II'       },
  { value: 'pci-hub',        label: 'PCI DSS 4.0'         },
  { value: 'iso27001-hub',   label: 'ISO/IEC 27001:2022'  },
  { value: 'nist800171-hub', label: 'NIST SP 800-171 Rev 2' },
];

// ── Log event form ─────────────────────────────────────────────────────────

function LogEventForm({ onLogged }: { onLogged: () => void }) {
  const [open, setOpen]       = useState(false);
  const [busy, setBusy]       = useState(false);
  const [form, setForm]       = useState({
    hubId:        'fedramp-hub',
    frameworkId:  'FEDRAMP',
    controlId:    '',
    eventType:    'EVIDENCE_COLLECTED',
    artifactName: '',
    crtaReceipt:  'CRTA-CR',
    collectedBy:  'ISSO',
    notes:        '',
  });

  async function submit() {
    if (!form.controlId || !form.artifactName) return;
    setBusy(true);
    try {
      const res = await fetch(`${getApiBase()}/api/evidence-hub/eccl/log`, {
        method: 'POST',
        headers: { ...apiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) { setOpen(false); onLogged(); }
    } catch { /* */ } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/60 bg-card text-[11px] font-semibold hover:border-border hover:bg-muted/30 transition-all"
      >
        <Plus className="w-3.5 h-3.5" /> Log Evidence Event
      </button>
    );
  }

  return (
    <div className="border border-border/60 rounded-xl p-4 bg-muted/5 mb-4">
      <div className="flex items-center gap-2 mb-3">
        <Plus className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold">Log New Evidence Collection Event</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        <div>
          <label className="block text-[10px] font-mono text-muted-foreground mb-1">Hub *</label>
          <select
            value={form.hubId}
            onChange={e => setForm(f => ({ ...f, hubId: e.target.value }))}
            className="w-full bg-background border border-border/60 rounded-lg px-2.5 py-1.5 text-xs text-foreground"
          >
            {HUB_OPTIONS.filter(h => h.value).map(h => (
              <option key={h.value} value={h.value}>{h.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-muted-foreground mb-1">Control ID *</label>
          <input
            value={form.controlId}
            onChange={e => setForm(f => ({ ...f, controlId: e.target.value }))}
            placeholder="e.g. AC-2"
            className="w-full bg-background border border-border/60 rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono text-muted-foreground mb-1">Event Type</label>
          <select
            value={form.eventType}
            onChange={e => setForm(f => ({ ...f, eventType: e.target.value }))}
            className="w-full bg-background border border-border/60 rounded-lg px-2.5 py-1.5 text-xs text-foreground"
          >
            {['EVIDENCE_COLLECTED','POAM_GENERATED','POLICY_REVIEWED','PARTIAL_REMEDIATION','BASELINE_CAPTURED'].map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono text-muted-foreground mb-1">CRTA Receipt</label>
          <input
            value={form.crtaReceipt}
            onChange={e => setForm(f => ({ ...f, crtaReceipt: e.target.value }))}
            className="w-full bg-background border border-border/60 rounded-lg px-2.5 py-1.5 text-xs text-foreground"
          />
        </div>
      </div>
      <div className="mb-3">
        <label className="block text-[10px] font-mono text-muted-foreground mb-1">Artifact Name *</label>
        <input
          value={form.artifactName}
          onChange={e => setForm(f => ({ ...f, artifactName: e.target.value }))}
          placeholder="e.g. Quarterly access review log + CRTA-CR timestamp anchor"
          className="w-full bg-background border border-border/60 rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
        />
      </div>
      <div className="flex gap-2">
        <button
          onClick={submit} disabled={busy || !form.controlId || !form.artifactName}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
          Record Event
        </button>
        <button onClick={() => setOpen(false)} className="px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:border-border">
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function EvidenceProvenance() {
  const [events,  setEvents]  = useState<EcclEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [dlBusy,  setDlBusy]  = useState(false);
  const [hubFilter, setHubFilter] = useState('');

  async function load(hub = hubFilter) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ days: '90', limit: '200' });
      if (hub) params.set('hubId', hub);
      const res = await fetch(`${getApiBase()}/api/evidence-hub/eccl/events?${params}`, { headers: apiHeaders() });
      if (res.ok) {
        const d = await res.json() as { events: EcclEvent[] };
        setEvents(d.events ?? []);
      }
    } catch { /* */ } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function seed() {
    setSeeding(true);
    try {
      await fetch(`${getApiBase()}/api/evidence-hub/eccl/seed`, { method: 'POST', headers: apiHeaders() });
      await load();
    } catch { /* */ } finally { setSeeding(false); }
  }

  async function dl() {
    setDlBusy(true);
    try {
      const res = await fetch(`${getApiBase()}/api/evidence-hub/eccl/export.xlsx`, { headers: apiHeaders() });
      if (!res.ok) throw new Error('');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = Object.assign(document.createElement('a'), {
        href: url, download: `gp-eccl-chain-of-custody-${new Date().toISOString().slice(0,10)}.xlsx`,
      });
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch { /* */ } finally { setDlBusy(false); }
  }

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Link2 className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · ECCL
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Evidence Chain Custody Ledger
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Tamper-evident, Postgres-persisted log of every evidence collection event across all
            compliance frameworks. Each entry is chain-linked — its hash binds eventId + artifactHash
            + prevHash + timestamp. Any gap or mutation breaks the chain.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={dl} disabled={dlBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {dlBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Download Chain-of-Custody (.xlsx)
            </button>
            <button
              onClick={() => load()} disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 text-sm text-muted-foreground hover:border-border hover:text-foreground transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            {events.length === 0 && !loading && (
              <button
                onClick={seed} disabled={seeding}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 text-sm text-muted-foreground hover:border-border hover:text-foreground transition-all disabled:opacity-50"
              >
                {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Seed Representative Evidence Events
              </button>
            )}
          </div>
        </div>

        {/* Stats */}
        {events.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: 'Total Events',   value: events.length,           color: 'text-foreground'  },
              { label: 'Chain Position', value: events[0]?.chain_seq ?? 0, color: 'text-sky-400'   },
              { label: 'Frameworks',     value: new Set(events.map(e => e.framework_id)).size, color: 'text-violet-400' },
              { label: 'Controls',       value: new Set(events.map(e => e.control_id)).size,   color: 'text-emerald-400' },
            ].map(s => (
              <div key={s.label} className="bg-muted/20 border border-border/30 rounded-xl p-3 text-center">
                <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Filter + log form */}
        <div className="flex flex-wrap gap-3 items-start mb-4">
          <select
            value={hubFilter}
            onChange={e => { setHubFilter(e.target.value); void load(e.target.value); }}
            className="bg-background border border-border/60 rounded-lg px-3 py-1.5 text-xs text-foreground"
          >
            {HUB_OPTIONS.map(h => <option key={h.value} value={h.value}>{h.label}</option>)}
          </select>
          <span className="text-[11px] text-muted-foreground font-mono mt-2">{events.length} events</span>
          <div className="ml-auto">
            <LogEventForm onLogged={() => void load()} />
          </div>
        </div>

        {/* Chain event list */}
        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-16 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading evidence chain…</span>
          </div>
        ) : events.length === 0 ? (
          <div className="py-16 text-center">
            <Link2 className="w-10 h-10 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-sm text-muted-foreground italic mb-4">
              No evidence events recorded yet. Seed representative events or log the first entry above.
            </p>
            <button
              onClick={seed} disabled={seeding}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> : null}
              Seed Representative Events
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {events.map((evt, idx) => (
              <div
                key={evt.id}
                className={`group flex gap-3 p-3.5 rounded-xl border border-border/40 transition-all hover:border-border/70 hover:bg-muted/5 ${idx % 2 === 0 ? '' : 'bg-muted/5'}`}
              >
                {/* Chain link visual */}
                <div className="flex flex-col items-center gap-1 flex-shrink-0 pt-0.5">
                  <div className="w-7 h-7 rounded-full bg-muted/30 border border-border/50 flex items-center justify-center">
                    <span className="text-[8px] font-mono font-bold text-muted-foreground">{evt.chain_seq}</span>
                  </div>
                  {idx < events.length - 1 && (
                    <div className="w-px flex-1 bg-border/30 min-h-[8px]" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${EVENT_TYPE_BADGE[evt.event_type] ?? 'bg-muted/20 text-muted-foreground border-border/40'}`}>
                      {evt.event_type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-foreground">{evt.control_id}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">{evt.framework_id}</span>
                    <ChevronRight className="w-3 h-3 text-muted-foreground/40" />
                    <span className="text-xs text-foreground leading-tight max-w-md truncate">{evt.artifact_name}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[9px] font-mono text-muted-foreground">
                    <span>{new Date(evt.collected_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {evt.collected_by}</span>
                    <span className="text-sky-400">{evt.crta_receipt}</span>
                    <span title={evt.chain_hash} className="opacity-50 hover:opacity-100 transition-opacity cursor-help">
                      #{evt.chain_hash.slice(0, 16)}…
                    </span>
                    {evt.prev_hash !== 'GENESIS' && (
                      <span title={evt.prev_hash} className="opacity-30 hover:opacity-70 transition-opacity cursor-help">
                        ← #{evt.prev_hash.slice(0, 12)}…
                      </span>
                    )}
                    {evt.prev_hash === 'GENESIS' && (
                      <span className="text-emerald-400/60">⊕ GENESIS (chain root)</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="mt-8 rounded-xl border border-border/40 bg-muted/10 p-5 text-[10px] text-muted-foreground leading-relaxed font-mono">
          <span className="text-foreground font-bold">Chain integrity model:</span>{' '}
          Each row's <code className="text-foreground bg-muted/40 px-1 rounded">chain_hash</code> =
          SHA-256(eventId | artifactHash | prevHash | collectedAt). Any insertion, deletion, or
          modification of a prior row produces a chain_hash mismatch detectable during verification.
          The <code className="text-foreground bg-muted/40 px-1 rounded">artifact_hash</code> is
          computed from the artifact name + control ID + collection timestamp — it uniquely
          fingerprints the artifact at the moment of collection without requiring binary upload.
          Use <code className="text-foreground bg-muted/40 px-1 rounded">POST /api/evidence-hub/eccl/log</code> to
          record evidence events from automated pipelines or CI/CD.
        </div>
      </div>
    </div>
  );
}
