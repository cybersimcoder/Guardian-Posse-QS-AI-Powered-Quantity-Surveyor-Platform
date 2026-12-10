/**
 * OSCAL SSP Generator
 *
 * Downloads NIST OSCAL 1.1.2 System Security Plan JSON for any supported
 * framework. Also provides the GP Platform Component Definition JSON.
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import { Code2, Download, Loader2, CheckCircle2, ExternalLink } from 'lucide-react';

interface FrameworkEntry {
  frameworkId: string;
  name:        string;
  version:     string;
  sspUrl:      string;
}

const FW_COLORS: Record<string, string> = {
  FEDRAMP:       '#38BDF8', CMMC:          '#10B981', 'NIST-800-171': '#6366F1',
  HIPAA:         '#8B5CF6', 'NERC-CIP':    '#F97316', SOC2:          '#EC4899',
  'PCI-DSS-4.0': '#EF4444', 'ISO-27001':   '#F59E0B',
};

const OSCAL_FIELDS = [
  { label: 'OSCAL Version',   value: '1.1.2' },
  { label: 'Format',          value: 'JSON (application/json)' },
  { label: 'SSP Type',        value: 'System Security Plan (full)' },
  { label: 'Component Def',   value: 'GP Platform — all 8 frameworks' },
  { label: 'UUID Scheme',     value: 'Deterministic SHA-256 → RFC 4122' },
  { label: 'Implementation',  value: 'implemented / partially-implemented / planned / not-applicable' },
];

export default function OscalSsp() {
  const [frameworks, setFrameworks] = useState<FrameworkEntry[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [busy,       setBusy]       = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch(`${getApiBase()}/api/evidence-hub/oscal/frameworks`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((d: { supported: FrameworkEntry[] } | null) => {
        if (d?.supported) setFrameworks(d.supported);
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  async function dl(fwId: string, filename: string) {
    setBusy(b => ({ ...b, [fwId]: true }));
    try {
      const url = `${getApiBase()}/api/evidence-hub/oscal/ssp/${fwId}`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const link = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(blob), download: filename,
      });
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
    } catch { /* */ } finally { setBusy(b => ({ ...b, [fwId]: false })); }
  }

  async function dlComponentDef() {
    setBusy(b => ({ ...b, _comp: true }));
    try {
      const url = `${getApiBase()}/api/evidence-hub/oscal/component-definition`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const link = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(blob),
        download: `gp-oscal-component-definition-${new Date().toISOString().slice(0,10)}.json`,
      });
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
    } catch { /* */ } finally { setBusy(b => ({ ...b, _comp: false })); }
  }

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Code2 className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · OSCAL SSP
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">OSCAL SSP Generator</h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Machine-readable NIST OSCAL 1.1.2 System Security Plan JSON from live GP compliance
            control data. FedRAMP, CMMC, and DoD RMF authorization packages ingest this format
            directly. Each SSP includes full control implementation status and GP receipt anchors.
          </p>
          <div className="mt-4">
            <button
              onClick={dlComponentDef} disabled={!!busy['_comp']}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {busy['_comp'] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Download GP Platform Component Definition (all 8 frameworks)
            </button>
          </div>
        </div>

        {/* Format spec */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-8">
          {OSCAL_FIELDS.map(f => (
            <div key={f.label} className="bg-card border border-border/60 rounded-xl px-4 py-3">
              <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{f.label}</div>
              <div className="text-xs font-semibold text-foreground">{f.value}</div>
            </div>
          ))}
        </div>

        {/* Framework SSP cards */}
        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading supported frameworks…</span>
          </div>
        ) : frameworks.length === 0 ? (
          <div className="py-20 text-center text-muted-foreground text-sm italic">
            Sign in to generate OSCAL SSP exports.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            {frameworks.map(fw => {
              const color = FW_COLORS[fw.frameworkId] ?? '#94A3B8';
              const filename = `gp-oscal-ssp-${fw.frameworkId.toLowerCase()}-${new Date().toISOString().slice(0,10)}.json`;
              return (
                <div key={fw.frameworkId} className="bg-card border border-border/60 rounded-xl overflow-hidden hover:border-border transition-colors">
                  <div className="h-1 w-full" style={{ backgroundColor: color }} />
                  <div className="p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div
                          className="inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded border mb-1.5"
                          style={{ color, borderColor: `${color}40`, backgroundColor: `${color}12` }}
                        >
                          {fw.frameworkId}
                        </div>
                        <div className="text-sm font-bold text-foreground">{fw.name}</div>
                        <div className="text-[10px] font-mono text-muted-foreground">{fw.version}</div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    </div>

                    {/* SSP structure preview */}
                    <div className="bg-muted/20 rounded-lg p-3 font-mono text-[9px] text-muted-foreground leading-relaxed">
                      <span className="text-sky-400">system-security-plan</span>
                      {' { '}
                      <span className="text-emerald-400">metadata</span>
                      {' · '}
                      <span className="text-emerald-400">import-profile</span>
                      {' · '}
                      <span className="text-emerald-400">system-characteristics</span>
                      {' · '}
                      <span className="text-emerald-400">system-implementation</span>
                      {' · '}
                      <span className="text-violet-400">control-implementation</span>
                      {' }'}
                    </div>

                    <button
                      onClick={() => dl(fw.frameworkId, filename)}
                      disabled={!!busy[fw.frameworkId]}
                      className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-border/60 text-[11px] font-semibold hover:border-border hover:bg-muted/20 transition-all disabled:opacity-50"
                    >
                      {busy[fw.frameworkId]
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Download className="w-3.5 h-3.5" />}
                      Download OSCAL SSP (.json)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Info footer */}
        <div className="rounded-xl border border-border/40 bg-muted/10 p-5 text-[10px] text-muted-foreground leading-relaxed font-mono">
          <span className="text-foreground font-bold">OSCAL SSP structure:</span>{' '}
          Each exported JSON follows the{' '}
          <a
            href="https://pages.nist.gov/OSCAL/concepts/layer/implementation/ssp/"
            target="_blank" rel="noopener noreferrer"
            className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-0.5"
          >
            NIST OSCAL 1.1.2 SSP schema <ExternalLink className="w-3 h-3" />
          </a>.{' '}
          Control IDs map 1:1 to the hub's control catalogue.
          Implementation status: <code className="text-foreground bg-muted/40 px-1 rounded">implemented</code> (MET) ·{' '}
          <code className="text-foreground bg-muted/40 px-1 rounded">partially-implemented</code> (PARTIAL) ·{' '}
          <code className="text-foreground bg-muted/40 px-1 rounded">planned</code> (NOT_MET) ·{' '}
          <code className="text-foreground bg-muted/40 px-1 rounded">not-applicable</code> (N/A).
          UUIDs are deterministic (SHA-256 seeded) so repeated exports produce consistent IDs —
          safe to reference in downstream authorization toolchains (Xacta, eMASS, Telos Xacta).
        </div>
      </div>
    </div>
  );
}
