import { useEffect, useRef, useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { apiHeaders, getApiBase } from '@/lib/api';
import { buildCmmcExecutiveReport } from '@/lib/cmmcExecutiveReport';

export function CmmcExecutiveReportButton({ projectId, pilotId, scope, disabled = false }: {
  projectId: number | null; pilotId: number | null; scope: string; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const current = useRef('');
  const controller = useRef<AbortController | null>(null);
  const selection = `${scope}:${projectId}:${pilotId}`;
  current.current = selection;
  useEffect(() => {
    setBusy(false); setMessage('');
    return () => { controller.current?.abort(); };
  }, [selection]);
  async function generate() {
    if (busy || disabled || !projectId || !pilotId || scope === 'anonymous') return;
    const requested = selection;
    const abort = new AbortController();
    controller.current = abort;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; abort.abort(); }, 20_000);
    setBusy(true); setMessage('');
    try {
      const query = new URLSearchParams({ projectId: String(projectId), pilotId: String(pilotId) });
      const read = async (path: string, source: string) => {
        const response = await fetch(`${getApiBase()}/api/${path}`, {
          headers: apiHeaders(), credentials: 'include', cache: 'no-store', signal: abort.signal,
        });
        if (!response.ok) throw new Error(`${source} is unavailable (${response.status}). No report was generated.`);
        return response.json();
      };
      const [posture, inventory] = await Promise.all([
        read(`otcomply/intelligence/posture?${query}`, 'Pilot posture'),
        read(`cmmc-hub/evidence/artifacts?projectId=${projectId}`, 'Project evidence inventory'),
      ]);
      if (current.current !== requested || abort.signal.aborted) return;
      const generatedAt = new Date().toISOString();
      const html = buildCmmcExecutiveReport({ projectId, pilotId, posture, inventory, generatedAt });
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `cmmc-executive-report-project-${projectId}-pilot-${pilotId}-${generatedAt.slice(0, 10)}.html`;
        anchor.click();
      } finally {
        const revoke = URL.revokeObjectURL.bind(URL);
        setTimeout(() => revoke(url), 1000);
      }
      setMessage('Executive draft downloaded. Open it in your browser and use Print → Save as PDF if needed. Review before sharing; it is not an approved assessment report.');
    } catch (error) {
      if (current.current === requested && (!abort.signal.aborted || timedOut)) {
        setMessage(timedOut ? 'The report sources did not respond in time. No report was generated. Try again.'
          : error instanceof Error && /No report was generated\.$/.test(error.message)
          ? error.message : 'The report could not be generated from current, validated sources. Refresh and try again.');
      }
    } finally {
      clearTimeout(timeout); abort.abort();
      if (current.current === requested) setBusy(false);
    }
  }
  return <div className="mt-4">
    <button type="button" onClick={() => void generate()}
      disabled={disabled || busy || !projectId || !pilotId || scope === 'anonymous'}
      className="inline-flex min-h-11 items-center gap-2 rounded-md border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
      data-testid="button-cmmc-executive-report">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}
      {busy ? 'Preparing executive report…' : 'Download CMMC executive report'}
    </button>
    <p className="mt-2 text-xs text-muted-foreground">Select a project and pilot. Downloads a management draft from fresh authorized records, not a compliance certificate.</p>
    {message && <p className="mt-2 text-sm" role="status" aria-live="polite">{message}</p>}
  </div>;
}
