/**
 * Assessment Readiness Checklist (ARC)
 *
 * Pre-assessment preparation per framework: evidence on hand,
 * evidence gaps, anticipated assessor questions, confidence level.
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  ClipboardCheck, Loader2, FileSpreadsheet, Download,
  CheckCircle2, AlertTriangle, XCircle, ChevronDown, ChevronUp,
  MessageSquare,
} from 'lucide-react';

interface FamilyChecklist {
  family:      string;
  familyFull:  string;
  total:       number;
  met:         number;
  score:       number;
  confidence:  { level: 'HIGH' | 'MEDIUM' | 'LOW'; label: string };
  assessorQuestions: string[];
  evidenceOnHand:    string[];
  gaps: { controlId: string; title: string; status: string; gaps: string[] }[];
}
interface ArcData {
  frameworkId:   string;
  frameworkName: string;
  threshold:     number;
  generatedAt:   string;
  summary:       { total: number; met: number; partial: number; notMet: number; na: number; score: number; readyPct: number; confidence: { level: string; label: string } };
  families:      FamilyChecklist[];
}

const FW_LIST = [
  { id: 'FEDRAMP',       name: 'FedRAMP Moderate',        color: '#38BDF8' },
  { id: 'CMMC',          name: 'CMMC Level 2',             color: '#10B981' },
  { id: 'HIPAA',         name: 'HIPAA Security Rule',      color: '#8B5CF6' },
  { id: 'NERC-CIP',      name: 'NERC CIP',                 color: '#F97316' },
  { id: 'SOC2',          name: 'SOC 2 Type II',            color: '#EC4899' },
  { id: 'PCI-DSS-4.0',   name: 'PCI DSS 4.0',             color: '#EF4444' },
  { id: 'ISO-27001',     name: 'ISO/IEC 27001:2022',       color: '#F59E0B' },
  { id: 'NIST-800-171',  name: 'NIST SP 800-171 Rev 2',   color: '#6366F1' },
];

const CONF_BADGE: Record<string, string> = {
  HIGH:   'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  LOW:    'bg-red-500/15 text-red-400 border-red-500/30',
};

async function triggerDownload(url: string, filename: string) {
  const res = await fetch(url, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob), download: filename,
  });
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

function FamilyCard({ fam }: { fam: FamilyChecklist }) {
  const [open, setOpen] = useState(false);
  const conf = fam.confidence;

  return (
    <div className="border border-border/60 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/10 transition-colors text-left"
      >
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-mono font-bold text-foreground text-sm">{fam.family}</span>
          <span className="text-xs text-muted-foreground">{fam.familyFull}</span>
          <span className={`px-2 py-0.5 rounded border text-[9px] font-mono font-bold ${CONF_BADGE[conf.level] ?? ''}`}>
            {conf.level}
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">{fam.met}/{fam.total} met · {fam.score}%</span>
          {fam.gaps.length > 0 && (
            <span className="text-[9px] font-mono text-amber-400">{fam.gaps.length} gap{fam.gaps.length !== 1 ? 's' : ''}</span>
          )}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
      </button>

      {open && (
        <div className="border-t border-border/40 px-4 py-4 space-y-4">

          {/* Evidence on hand */}
          {fam.evidenceOnHand.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">Evidence On Hand</span>
              </div>
              <ul className="space-y-1">
                {fam.evidenceOnHand.map((e, i) => (
                  <li key={i} className="text-[10px] text-muted-foreground font-mono leading-relaxed pl-2 border-l-2 border-emerald-500/30">{e}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Evidence gaps */}
          {fam.gaps.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider">Evidence Gaps</span>
              </div>
              <div className="space-y-2">
                {fam.gaps.map(g => (
                  <div key={g.controlId} className="bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono font-bold text-[10px] text-foreground">{g.controlId}</span>
                      <span className={`text-[9px] font-mono font-bold ${g.status === 'NOT_MET' ? 'text-red-400' : 'text-amber-400'}`}>{g.status}</span>
                      <span className="text-[9px] text-muted-foreground truncate">{g.title}</span>
                    </div>
                    {g.gaps.map((gap, i) => (
                      <div key={i} className="text-[9px] text-muted-foreground font-mono">{gap}</div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Assessor questions */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[10px] font-mono font-bold text-sky-400 uppercase tracking-wider">Anticipated Assessor Questions</span>
            </div>
            <ol className="space-y-1.5">
              {fam.assessorQuestions.map((q, i) => (
                <li key={i} className="text-[10px] text-muted-foreground leading-relaxed pl-2 border-l-2 border-sky-500/30">
                  <span className="font-mono text-sky-400/60 mr-1">{i + 1}.</span>{q}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AssessmentReadiness() {
  const [selectedFw, setSelectedFw] = useState('FEDRAMP');
  const [data,       setData]       = useState<ArcData | null>(null);
  const [loading,    setLoading]    = useState(false);
  const [dlBusy,     setDlBusy]     = useState(false);

  async function load(fwId: string) {
    setLoading(true); setData(null);
    try {
      const res = await fetch(`${getApiBase()}/api/evidence-hub/arc/${fwId}`, { headers: apiHeaders() });
      if (res.ok) setData(await res.json() as ArcData);
    } catch { /* */ } finally { setLoading(false); }
  }

  useEffect(() => { void load(selectedFw); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function dl() {
    setDlBusy(true);
    try {
      await triggerDownload(
        `${getApiBase()}/api/evidence-hub/arc/${selectedFw}/export.xlsx`,
        `gp-arc-${selectedFw.toLowerCase()}-${new Date().toISOString().slice(0,10)}.xlsx`,
      );
    } catch { /* */ } finally { setDlBusy(false); }
  }

  const fw  = FW_LIST.find(f => f.id === selectedFw);
  const s   = data?.summary;
  const confBadge = s ? (CONF_BADGE[s.confidence.level] ?? '') : '';

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardCheck className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · ARC
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Assessment Readiness Checklist</h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Per-framework pre-assessment preparation: evidence on hand, evidence gaps, anticipated
            assessor questions, and a readiness confidence score. Eliminate surprises before
            your formal assessment.
          </p>
        </div>

        {/* Framework selector */}
        <div className="flex flex-wrap gap-2 mb-6">
          {FW_LIST.map(f => (
            <button
              key={f.id}
              onClick={() => { setSelectedFw(f.id); void load(f.id); }}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-all ${
                selectedFw === f.id
                  ? 'border-border text-foreground bg-muted/30'
                  : 'border-border/40 text-muted-foreground hover:border-border'
              }`}
              style={selectedFw === f.id ? { borderColor: f.color, color: f.color } : {}}
            >
              {f.id}
            </button>
          ))}
        </div>

        {/* Download + header */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-lg font-bold text-foreground">{data.frameworkName}</h2>
              <div className="text-[10px] font-mono text-muted-foreground">
                Generated: {new Date(data.generatedAt).toLocaleString()} · ATO Threshold: {data.threshold}%
              </div>
            </div>
            <button
              onClick={dl} disabled={dlBusy}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 bg-card text-xs font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {dlBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              Download ARC Workbook (.xlsx)
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Building readiness checklist…</span>
          </div>
        )}

        {!loading && !data && (
          <div className="py-20 text-center text-muted-foreground text-sm italic">
            Sign in to load assessment readiness data.
          </div>
        )}

        {!loading && data && s && (
          <>
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
              {[
                { label: 'Posture Score', value: `${s.score}%`,      color: s.score >= data.threshold ? 'text-emerald-400' : 'text-red-400' },
                { label: 'Ready %',       value: `${s.readyPct}%`,   color: s.readyPct >= 90 ? 'text-emerald-400' : s.readyPct >= 70 ? 'text-amber-400' : 'text-red-400' },
                { label: 'Controls Met',  value: s.met,              color: 'text-emerald-400' },
                { label: 'Partial',       value: s.partial,          color: 'text-amber-400'  },
                { label: 'Not Met',       value: s.notMet,           color: 'text-red-400'    },
                { label: 'N/A',           value: s.na,               color: 'text-muted-foreground' },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border/60 rounded-xl p-3 text-center">
                  <div className={`text-2xl font-bold font-mono ${k.color}`}>{k.value}</div>
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">{k.label}</div>
                </div>
              ))}
            </div>

            {/* Confidence banner */}
            <div className={`mb-6 flex items-center gap-3 px-4 py-3 rounded-xl border ${confBadge}`}>
              {s.confidence.level === 'HIGH'
                ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                : s.confidence.level === 'MEDIUM'
                ? <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                : <XCircle className="w-5 h-5 flex-shrink-0" />}
              <div>
                <div className="text-sm font-bold">{s.confidence.label}</div>
                <div className="text-[10px] font-mono opacity-70">
                  {data.frameworkName} · {s.total} controls · {s.notMet} not implemented · {s.partial} partial
                </div>
              </div>
            </div>

            {/* Family checklists */}
            <div className="space-y-2">
              {data.families.map(fam => <FamilyCard key={fam.family} fam={fam} />)}
            </div>

            {/* Footer note */}
            <div className="mt-8 rounded-xl border border-border/40 bg-muted/10 p-5 text-[10px] text-muted-foreground leading-relaxed font-mono">
              <span className="text-foreground font-bold">Assessor questions</span> are derived from
              GP's framework-specific intelligence bank covering common examiner criteria for each
              control family. <span className="text-foreground">Evidence on hand</span> lists artifact
              references from MET controls. <span className="text-foreground">Evidence gaps</span> lists
              every PARTIAL and NOT_MET control with the specific gap that must be closed.
              Download the ARC workbook for a 3-sheet package: Cover · Readiness Checklist · Assessor Questions.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
