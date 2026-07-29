import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import { bridgeEvidence, flushBridgeQueue } from "@/lib/evcBridge";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface CmmcControl {
  id: string;
  code: string;
  domain: string;
  domainCode: string;
  plainName: string;
  plainDescription: string;
  monitoringType: "auto" | "manual" | "hybrid";
  status: "active" | "monitoring" | "partial" | "needs_evidence" | "evidence_submitted" | "complete";
  statusLabel: string;
  statusColor: "green" | "yellow" | "red" | "blue";
  evidenceExamples: string[];
  remediationSteps: string[];
  policyHint: string | null;
  evidence: { type: string; updatedAt: string; policyGenerated: boolean } | null;
}

interface ControlsResponse {
  controls: CmmcControl[];
  activeCount: number;
  total: number;
  nextFocus: string | null;
}

interface Summary {
  autoMonitored: number;
  manualRequired: number;
  manualComplete: number;
  totalActive: number;
  totalControls: number;
  coveragePct: number;
  readyForAssessment: boolean;
  domains: { code: string; name: string; total: number; active: number }[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const COLOR_MAP = {
  green: { bg: "bg-green-500/10", border: "border-green-500/30", text: "text-green-400", dot: "bg-green-400" },
  yellow: { bg: "bg-yellow-500/10", border: "border-yellow-500/30", text: "text-yellow-400", dot: "bg-yellow-400" },
  red: { bg: "bg-red-500/10", border: "border-red-500/30", text: "text-red-400", dot: "bg-red-400" },
  blue: { bg: "bg-blue-500/10", border: "border-blue-500/30", text: "text-blue-400", dot: "bg-blue-400" },
};

const DOMAIN_NAMES: Record<string, string> = {
  AC: "Access Control", IA: "Identity & Auth", MP: "Media Protection",
  PE: "Physical Protection", SC: "Network Protection", SI: "System Integrity",
};

const DOMAIN_EMOJIS: Record<string, string> = {
  AC: "🔐", IA: "🪪", MP: "💾", PE: "🏢", SC: "🌐", SI: "🛡️",
};

function ProgressRing({ active, total }: { active: number; total: number }) {
  const pct = active / total;
  const r = 52;
  const circ = 2 * Math.PI * r;
  const dash = circ * pct;

  return (
    <div className="relative inline-flex items-center justify-center w-36 h-36">
      <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128">
        <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor" strokeWidth="10" className="text-muted/20" />
        <circle
          cx="64" cy="64" r={r} fill="none" strokeWidth="10"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          className={active >= total ? "stroke-green-400" : active >= 12 ? "stroke-yellow-400" : "stroke-blue-400"}
          style={{ transition: "stroke-dasharray 0.6s ease" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-bold">{active}</div>
        <div className="text-xs text-muted-foreground">of {total}</div>
      </div>
    </div>
  );
}

// ── Detail Panel ──────────────────────────────────────────────────────────────

function ControlDetail({ control, onClose, onEvidenceSaved }: {
  control: CmmcControl;
  onClose: () => void;
  onEvidenceSaved: () => void;
}) {
  const [evidenceText, setEvidenceText] = useState("");
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [policy, setPolicy] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const c = COLOR_MAP[control.statusColor];

  async function saveEvidence() {
    if (!evidenceText.trim()) return;
    setSaving(true); setError(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/cmmc-coach/evidence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlId: control.id, content: evidenceText.trim() }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      setSaved(true);
      onEvidenceSaved();
      // Bridge to FAM-EVC Evidence Collector (fire-and-forget, EVBR-CR GP-#1458)
      void bridgeEvidence({
        controlId:    control.id,
        artifact:     evidenceText.trim().slice(0, 120),
        artifactType: "note",
        author:       "SpiderClaw Coach",
        note:         evidenceText.trim(),
        source:       "spiderclaw",
        sourcePage:   "cmmc-coach",
      });
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }

  async function generatePolicy() {
    setGenerating(true); setError(null); setPolicy(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/cmmc-coach/generate-policy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlId: control.id, orgName: orgName || undefined }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setPolicy(d.policy);
      onEvidenceSaved();
    } catch (e) { setError((e as Error).message); }
    finally { setGenerating(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative bg-background border border-border rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`px-6 py-5 border-b border-border ${c.bg}`}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono text-muted-foreground">{control.code}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${c.bg} ${c.border} ${c.text}`}>
                  {control.statusLabel}
                </span>
                {control.monitoringType === "auto" && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 border border-primary/30 text-primary">
                    Auto-monitored
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold">{control.plainName}</h2>
              <p className="text-sm text-muted-foreground mt-1">{control.plainDescription}</p>
            </div>
            <button className="text-muted-foreground hover:text-foreground text-xl leading-none shrink-0" onClick={onClose}>✕</button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Auto-monitoring explanation */}
          {control.monitoringType === "auto" && (
            <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3">
              <p className="text-sm font-medium text-primary mb-1">🤖 Automatically monitored by SpiderClaw</p>
              <p className="text-sm text-muted-foreground">
                SpiderClaw continuously checks this control on your behalf. You don't need to do anything — we alert you if something changes.
              </p>
              {control.status === "partial" && (
                <p className="text-sm text-yellow-400 mt-2">
                  ⚠️ Partial coverage — some signals require deeper system access. Review the steps below to strengthen this control.
                </p>
              )}
            </div>
          )}

          {/* Steps */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              {control.monitoringType === "manual" ? "What you need to do" : "How to strengthen this control"}
            </h3>
            <ol className="space-y-2">
              {control.remediationSteps.map((step, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Evidence examples */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              What good evidence looks like
            </h3>
            <ul className="space-y-1.5">
              {control.evidenceExamples.map((ex, i) => (
                <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                  <span className="text-green-400 shrink-0">✓</span>
                  {ex}
                </li>
              ))}
            </ul>
          </div>

          {/* Manual controls: policy generator + evidence submission */}
          {control.monitoringType === "manual" && (
            <>
              {/* Policy Generator */}
              {control.policyHint && (
                <div className="border border-border rounded-lg p-4 space-y-3">
                  <h3 className="text-sm font-semibold">📄 Generate a Policy Template</h3>
                  <p className="text-xs text-muted-foreground">
                    Not sure where to start? We'll write a ready-to-use policy document for you in plain English.
                  </p>
                  <div className="flex gap-2">
                    <input
                      className="flex-1 bg-background border border-border rounded px-3 py-1.5 text-sm"
                      placeholder="Your company name (optional)"
                      value={orgName}
                      onChange={e => setOrgName(e.target.value)}
                    />
                    <button
                      className="bg-primary text-primary-foreground text-sm px-4 py-1.5 rounded disabled:opacity-50 shrink-0"
                      onClick={generatePolicy}
                      disabled={generating}
                    >
                      {generating ? "Writing… (~30s)" : "Generate Policy"}
                    </button>
                  </div>
                  {policy && (
                    <div className="bg-muted/30 rounded border border-border p-4">
                      <pre className="text-xs whitespace-pre-wrap font-sans leading-relaxed">{policy}</pre>
                      <button
                        className="mt-3 text-xs text-primary hover:underline"
                        onClick={() => { navigator.clipboard?.writeText(policy); }}
                      >
                        📋 Copy to clipboard
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Evidence Submission */}
              {!saved ? (
                <div className="border border-border rounded-lg p-4 space-y-3">
                  <h3 className="text-sm font-semibold">✍️ Record Your Evidence</h3>
                  <p className="text-xs text-muted-foreground">
                    Describe what you have in place for this control. Even a brief description counts — the goal is to document that you've addressed it.
                  </p>
                  <textarea
                    className="w-full bg-background border border-border rounded px-3 py-2 text-sm resize-none"
                    rows={4}
                    placeholder={`Example: "We have a locked server closet on the 2nd floor. Only John and Sarah have keys. We reviewed the list in June 2025."`}
                    value={evidenceText}
                    onChange={e => setEvidenceText(e.target.value)}
                  />
                  {error && <p className="text-xs text-red-400">{error}</p>}
                  <button
                    className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50"
                    onClick={saveEvidence}
                    disabled={saving || !evidenceText.trim()}
                  >
                    {saving ? "Saving…" : "Save Evidence"}
                  </button>
                </div>
              ) : (
                <div className="border border-green-500/30 bg-green-500/10 rounded-lg p-4 text-center">
                  <p className="text-green-400 font-semibold text-lg">✓ Evidence recorded</p>
                  <p className="text-sm text-muted-foreground mt-1">This control is now on file. An assessor can review it.</p>
                </div>
              )}

              {/* Already has evidence */}
              {control.evidence && !saved && (
                <div className="border border-green-500/30 rounded-lg px-4 py-3 bg-green-500/5">
                  <p className="text-sm text-green-400 font-medium">✓ Evidence already on file</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Last updated: {new Date(control.evidence.updatedAt).toLocaleDateString()}
                    {control.evidence.policyGenerated && " · Includes AI-generated policy"}
                  </p>
                  <button className="text-xs text-primary hover:underline mt-2" onClick={() => setEvidenceText("")}>
                    Update evidence
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Control Card ──────────────────────────────────────────────────────────────

function ControlCard({ control, isFocus, onClick }: { control: CmmcControl; isFocus: boolean; onClick: () => void }) {
  const c = COLOR_MAP[control.statusColor];
  return (
    <button
      onClick={onClick}
      className={`w-full text-left border rounded-xl p-4 transition-all hover:shadow-md hover:scale-[1.01] ${c.border} ${c.bg} ${isFocus ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-muted-foreground/70">{control.domainCode}</span>
            {control.monitoringType === "auto" && <span className="text-xs text-primary/70">auto</span>}
          </div>
          <p className="text-sm font-medium leading-snug">{control.plainName}</p>
        </div>
        <div className={`w-3 h-3 rounded-full shrink-0 mt-1 ${c.dot}`} />
      </div>
      <p className={`text-xs mt-2 font-medium ${c.text}`}>{control.statusLabel}</p>
    </button>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function SpiderclawCmmcCoach() {
  const [data, setData] = useState<ControlsResponse | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CmmcControl | null>(null);
  const [filterDomain, setFilterDomain] = useState<string>("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cr, sr] = await Promise.all([
        fetch(`${API}/api/spiderclaw/cmmc-coach/controls`),
        fetch(`${API}/api/spiderclaw/cmmc-coach/summary`),
      ]);
      if (cr.ok) setData(await cr.json());
      if (sr.ok) setSummary(await sr.json());
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  // Flush any offline-queued bridge payloads now that we're online
  useEffect(() => { void flushBridgeQueue(); }, []);

  const domains = ["ALL", "AC", "IA", "MP", "PE", "SC", "SI"];
  const controls = data?.controls ?? [];
  const filtered = filterDomain === "ALL" ? controls : controls.filter(c => c.domainCode === filterDomain);
  const nextFocus = controls.find(c => c.id === data?.nextFocus);

  const statusGroups = {
    action: controls.filter(c => c.status === "needs_evidence" || c.status === "partial"),
    covered: controls.filter(c => ["active", "monitoring", "evidence_submitted", "complete"].includes(c.status)),
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">CMMC Level 1 Compliance Coach</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Plain-English guidance for all 17 controls · Monitored by SpiderClaw
        </p>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground animate-pulse py-8 text-center">Checking all 17 controls…</div>
      ) : (
        <>
          {/* ── Top row: Score + Focus + Domains ── */}
          <div className="grid sm:grid-cols-[auto,1fr,auto] gap-6 items-start">
            {/* Progress ring */}
            <div className="flex flex-col items-center gap-2">
              <ProgressRing active={data?.activeCount ?? 0} total={17} />
              <div className="text-center">
                <p className="text-xs text-muted-foreground">controls active</p>
                {summary?.readyForAssessment && (
                  <p className="text-xs text-green-400 font-medium mt-1">✓ Assessment ready</p>
                )}
              </div>
            </div>

            {/* Summary + Today's focus */}
            <div className="space-y-3">
              {/* Quick stats */}
              <div className="grid grid-cols-2 gap-2">
                <div className="border border-green-500/30 rounded-lg px-3 py-2 bg-green-500/5">
                  <p className="text-xs text-muted-foreground">Auto-monitored</p>
                  <p className="text-xl font-bold text-green-400">{summary?.autoMonitored ?? 12}</p>
                  <p className="text-xs text-muted-foreground">no action needed</p>
                </div>
                <div className={`border rounded-lg px-3 py-2 ${statusGroups.action.length > 0 ? "border-red-500/30 bg-red-500/5" : "border-green-500/30 bg-green-500/5"}`}>
                  <p className="text-xs text-muted-foreground">Need your help</p>
                  <p className={`text-xl font-bold ${statusGroups.action.length > 0 ? "text-red-400" : "text-green-400"}`}>
                    {statusGroups.action.length}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {statusGroups.action.length === 0 ? "all closed ✓" : `${5 - (summary?.manualComplete ?? 0)} remaining`}
                  </p>
                </div>
              </div>

              {/* Today's focus */}
              {nextFocus && (
                <div className="border border-primary/30 bg-primary/5 rounded-lg px-4 py-3">
                  <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Today's focus</p>
                  <p className="text-sm font-medium">{nextFocus.plainName}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{nextFocus.plainDescription}</p>
                  <button className="text-xs text-primary hover:underline mt-2" onClick={() => setSelected(nextFocus)}>
                    Start this control →
                  </button>
                </div>
              )}

              {!nextFocus && (
                <div className="border border-green-500/30 bg-green-500/5 rounded-lg px-4 py-3">
                  <p className="text-sm font-medium text-green-400">🎉 All controls addressed!</p>
                  <p className="text-xs text-muted-foreground mt-1">You've covered all 17 CMMC Level 1 controls. You're ready for an assessment.</p>
                </div>
              )}
            </div>

            {/* Domain breakdown */}
            {summary && (
              <div className="space-y-1.5 min-w-[180px]">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">By domain</p>
                {summary.domains.map(d => (
                  <div key={d.code} className="flex items-center gap-2">
                    <span className="text-sm w-5 shrink-0">{DOMAIN_EMOJIS[d.code]}</span>
                    <div className="flex-1 bg-muted/30 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${d.active === d.total ? "bg-green-400" : d.active > 0 ? "bg-yellow-400" : "bg-red-400"}`}
                        style={{ width: `${(d.active / d.total) * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">{d.active}/{d.total}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Action items call-out ── */}
          {statusGroups.action.length > 0 && (
            <div className="border border-red-500/20 rounded-xl p-4 bg-red-500/5 space-y-3">
              <p className="text-sm font-semibold text-red-400">
                ⚠️ {statusGroups.action.length} control{statusGroups.action.length > 1 ? "s" : ""} need{statusGroups.action.length === 1 ? "s" : ""} your attention
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {statusGroups.action.map(c => (
                  <button
                    key={c.id}
                    className="text-left border border-red-500/30 rounded-lg px-3 py-2.5 bg-red-500/5 hover:bg-red-500/10 transition-colors"
                    onClick={() => setSelected(c)}
                  >
                    <p className="text-xs text-muted-foreground">{DOMAIN_EMOJIS[c.domainCode]} {c.domainCode}</p>
                    <p className="text-sm font-medium mt-0.5">{c.plainName}</p>
                    <p className="text-xs text-red-400 mt-1">→ Click to fix this</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── All 17 Controls Grid ── */}
          <div>
            {/* Domain filter tabs */}
            <div className="flex gap-1 flex-wrap mb-4">
              {domains.map(d => (
                <button
                  key={d}
                  onClick={() => setFilterDomain(d)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors
                    ${filterDomain === d
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                >
                  {d === "ALL" ? "All 17" : `${DOMAIN_EMOJIS[d]} ${d}`}
                </button>
              ))}
              <button
                className="ml-auto text-xs text-muted-foreground hover:text-foreground"
                onClick={load}
              >
                ↺ Refresh
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map(c => (
                <ControlCard
                  key={c.id}
                  control={c}
                  isFocus={c.id === data?.nextFocus}
                  onClick={() => setSelected(c)}
                />
              ))}
            </div>
          </div>

          {/* ── Legend ── */}
          <div className="flex gap-4 flex-wrap text-xs text-muted-foreground border-t border-border pt-4">
            {[
              { dot: "bg-green-400", label: "Active / Covered" },
              { dot: "bg-blue-400", label: "Auto-monitoring" },
              { dot: "bg-yellow-400", label: "Partial coverage" },
              { dot: "bg-red-400", label: "Needs your input" },
            ].map(l => (
              <span key={l.label} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${l.dot}`} />
                {l.label}
              </span>
            ))}
            <span className="ml-auto">Click any card to view details and take action</span>
          </div>
        </>
      )}

      {/* Detail modal */}
      {selected && (
        <ControlDetail
          control={selected}
          onClose={() => setSelected(null)}
          onEvidenceSaved={() => { setSelected(null); load(); }}
        />
      )}
    </div>
  );
}
