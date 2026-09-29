import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClipboardCheck, FileClock, LockKeyhole, RefreshCw } from "lucide-react";
import {
  getGetMyDcglRegulatoryCalculationRunQueryKey,
  getListMyDcglRegulatoryCalculationRunsQueryKey,
  useCreateDcglRegulatoryCalculationRun,
  useGetMyDcglRegulatoryCalculationRun,
  useListMyDcglRegulatoryCalculationRuns,
} from "@workspace/api-client-react";
import type { DcglRegulatoryRun, DcglRegulatoryRunInput } from "@workspace/api-client-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

type ContextFields = Omit<DcglRegulatoryRunInput, "input" | "idempotencyKey">;
type Calculation = { isotopeId: string; method: string; measured: string; dcglW: number; area: string };

const fields: { name: keyof ContextFields & string; label: string; max: number; multiline?: boolean; hint?: string }[] = [
  { name: "siteLabel", label: "Site / facility", max: 200 },
  { name: "surveyUnitLabel", label: "Survey unit", max: 200 },
  { name: "regulationEditionOrAsOf", label: "Regulation edition or as-of date", max: 160, hint: "Identify the edition you are applying; this tool does not select it for you." },
  { name: "applicabilityRationale", label: "Why this regulation applies", max: 2000, multiline: true },
  { name: "selectedCalculatorRationale", label: "Why this calculator was selected", max: 2000, multiline: true },
  { name: "siteBasisDocumentRef", label: "Site basis document reference", max: 500, hint: "Your document identifier; the software does not fetch or inspect it." },
  { name: "siteBasisApprovalAssertion", label: "Your assertion of site basis approval", max: 1000, multiline: true, hint: "Operator-declared and UNVERIFIED by this software." },
];

const defaults: ContextFields = {
  siteLabel: "", surveyUnitLabel: "", regulationEditionOrAsOf: "",
  applicabilityRationale: "", selectedCalculatorRationale: "",
  siteBasisDocumentRef: "", siteBasisApprovalAssertion: "",
};

function readToken() {
  try { return localStorage.getItem("gp_token")?.trim() ?? ""; } catch { return ""; }
}

function normalizedContext(values: ContextFields): ContextFields {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()])) as ContextFields;
}

export function validDcglInput(c: Calculation): DcglRegulatoryRunInput["input"] | null {
  const measured = Number(c.measured);
  const area = Number(c.area);
  if (!c.isotopeId || c.isotopeId.length > 80 ||
      !["direct-scan", "smear", "lsc"].includes(c.method) ||
      (c.isotopeId === "H-3" && c.method !== "lsc") ||
      !c.measured.trim() || !c.area.trim() ||
      !Number.isFinite(measured) || measured < 0 || measured > 1e12 ||
      !Number.isFinite(c.dcglW) || c.dcglW <= 0 || c.dcglW > 1e12 ||
      !Number.isFinite(area) || area <= 0 || area > 1e9 ||
      !Number.isFinite(c.dcglW * area / 100) ||
      !Number.isFinite(measured / (c.dcglW * area / 100))) return null;
  return {
    isotopeId: c.isotopeId, method: c.method as DcglRegulatoryRunInput["input"]["method"],
    measuredDpm: measured, dcglW: c.dcglW, areaCm2: area,
  };
}

function errorText(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status: number }).status;
    if (status === 401 || status === 403) return "Session expired or access denied. Sign in again and retry.";
  }
  return error instanceof Error ? error.message : "Request failed. Check your connection and retry.";
}

function RunDetail({ run, idempotent }: { run: DcglRegulatoryRun; idempotent?: boolean }) {
  const context = run.context as Record<string, unknown>;
  return (
    <div className="rounded-xl border border-primary/25 bg-background/50 p-4 sm:p-5 space-y-4" data-testid="panel-dcgl-run-detail">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-widest font-mono text-primary">Server record · {idempotent ? "Existing request returned" : "Immutable run"}</p>
          <h4 className="font-semibold text-foreground break-all" data-testid="text-dcgl-run-id">{run.runId}</h4>
        </div>
        <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-mono text-amber-400" data-testid="status-dcgl-run">SCREENING ONLY</span>
      </div>
      <p className="text-xs text-muted-foreground" data-testid="text-dcgl-run-created">Recorded {new Date(run.createdAt).toLocaleString()} · Calculation version {run.calculationVersion}</p>
      <p className="text-xs text-amber-400">Operator-declared site basis and approval are UNVERIFIED by software. This record is not clearance, release authorization, or a compliance determination.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        {([
          ["Context & regulatory source", run.context],
          ["Site basis / approval assertion (UNVERIFIED)", {
            siteBasisDocumentRef: context.siteBasisDocumentRef ?? "See context",
            siteBasisApprovalAssertion: context.siteBasisApprovalAssertion ?? "See context",
          }],
          ["Recorded input", run.input],
          ["Server-calculated screening output", run.output],
        ] as const).map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg border border-border bg-card/60 p-3">
            <h5 className="mb-2 text-[11px] uppercase tracking-wider font-mono text-primary">{label}</h5>
            <pre className="whitespace-pre-wrap break-all text-xs leading-relaxed text-foreground font-mono" data-testid={`text-dcgl-${label.startsWith("Context") ? "context" : label.startsWith("Site") ? "basis" : label.startsWith("Recorded") ? "input" : "output"}`}>{JSON.stringify(value, null, 2)}</pre>
          </div>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 border-t border-border pt-4">
        {(["inputHash", "outputHash", "contextHash", "receiptDigest"] as const).map(key => (
          <div key={key} className="min-w-0">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-mono">{key}</span>
            <p className="break-all font-mono text-xs text-foreground" data-testid={`text-dcgl-${key}`}>{run[key]}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DcglGovernedRuns({ calculation }: { calculation: Calculation }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } },
  }));
  const [token, setToken] = useState(readToken);
  const [authEpoch, setAuthEpoch] = useState(0);
  const authRef = useRef({ token, epoch: 0 });

  useEffect(() => {
    const check = () => {
      const next = readToken();
      if (next !== authRef.current.token) {
        // This QueryClient belongs only to this component. Clear every query and
        // mutation before mounting the next owner's observers, not just known keys.
        client.clear();
        const epoch = authRef.current.epoch + 1;
        authRef.current = { token: next, epoch };
        setToken(next);
        setAuthEpoch(epoch);
      }
    };
    window.addEventListener("storage", check);
    window.addEventListener("focus", check);
    const interval = window.setInterval(check, 1500);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener("focus", check);
      window.clearInterval(interval);
    };
  }, [client]);

  return <QueryClientProvider client={client}>
    <DcglGovernedRunsContent key={authEpoch} calculation={calculation} token={token} authEpoch={authEpoch} authRef={authRef} />
  </QueryClientProvider>;
}

function DcglGovernedRunsContent({ calculation, token, authEpoch, authRef }: {
  calculation: Calculation;
  token: string;
  authEpoch: number;
  authRef: { current: { token: string; epoch: number } };
}) {
  const [selectedId, setSelectedId] = useState("");
  const [submitted, setSubmitted] = useState<{ run: DcglRegulatoryRun; payloadSignature: string; idempotent: boolean } | null>(null);
  const pendingKey = useRef<{ signature: string; key: string } | null>(null);
  const form = useForm<ContextFields>({ defaultValues: defaults, mode: "onChange" });
  const input = validDcglInput(calculation);
  const payloadSignature = JSON.stringify({ input, context: normalizedContext(form.watch()) });
  // A changed field invalidates the pending retry, even if later changed back.
  // This is not persisted: an unknown outcome after a page reload requires review
  // of recent runs before making another submission.
  useEffect(() => { pendingKey.current = null; }, [payloadSignature]);

  const list = useListMyDcglRegulatoryCalculationRuns({ limit: 20 }, {
    query: { enabled: !!token, queryKey: [...getListMyDcglRegulatoryCalculationRunsQueryKey({ limit: 20 }), authEpoch], staleTime: 0 },
    request: { headers: { Authorization: `Bearer ${token}` } },
  });
  const detail = useGetMyDcglRegulatoryCalculationRun(selectedId, {
    query: { enabled: !!token && !!selectedId, queryKey: [...getGetMyDcglRegulatoryCalculationRunQueryKey(selectedId), authEpoch], staleTime: 0 },
    request: { headers: { Authorization: `Bearer ${token}` } },
  });
  const create = useCreateDcglRegulatoryCalculationRun({
    request: { headers: { Authorization: `Bearer ${token}` } },
  });

  async function submit(values: ContextFields) {
    const current = validDcglInput(calculation);
    const submittingAuth = { ...authRef.current };
    if (!current || !token || readToken() !== token || submittingAuth.epoch !== authEpoch || create.isPending) return;
    const context = normalizedContext(values);
    const signature = JSON.stringify({ input: current, context });
    if (pendingKey.current?.signature !== signature) {
      pendingKey.current = { signature, key: crypto.randomUUID() };
    }
    const data: DcglRegulatoryRunInput = {
      idempotencyKey: pendingKey.current.key,
      ...context,
      input: current,
    };
    try {
      const result = await create.mutateAsync({ data });
      if (authRef.current.epoch !== submittingAuth.epoch || readToken() !== token) return;
      // A confirmed response permits an intentional new run with a fresh key.
      // Do not erase a new pending key if fields changed while this was in flight.
      if (pendingKey.current?.key === data.idempotencyKey) pendingKey.current = null;
      setSubmitted({ run: result.run, payloadSignature: signature, idempotent: result.idempotent });
      setSelectedId("");
      await list.refetch();
    } catch {
      // Mutation error is rendered below; keep the form and inputs for retry.
    }
  }

  return (
    <section className="marssim-card rounded-2xl p-5 sm:p-6 space-y-6" aria-labelledby="governed-dcgl-title" data-testid="section-dcgl-governed-runs">
      <div className="flex gap-3 items-start">
        <div className="rounded-lg bg-primary/10 border border-primary/20 p-2 text-primary"><ClipboardCheck className="w-5 h-5" aria-hidden /></div>
        <div>
          <p className="font-mono uppercase tracking-widest text-[11px] text-primary">Governed record · optional</p>
          <h2 id="governed-dcgl-title" className="text-lg font-display font-bold text-foreground">Record a DCGL screening run</h2>
          <p className="text-sm text-muted-foreground mt-1">Separate from Save to Calculation Report. Declare the governing context yourself; the server records your inputs and calculates a screening comparison.</p>
        </div>
      </div>
      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-400" role="note">
        <strong>SCREENING ONLY.</strong> Your basis reference and approval assertion are UNVERIFIED by this software. A saved run does not establish clearance, compliance, or release authorization.
      </div>
      {!token && <div className="flex items-start gap-2 rounded-lg border border-border bg-background/60 p-3 text-sm text-muted-foreground" role="status" data-testid="status-dcgl-auth"><LockKeyhole className="w-4 h-4 shrink-0 mt-0.5" />Sign in to Guardian Posse to record and view your private runs. A verified gp_token is required.</div>}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" data-testid="form-dcgl-governed">
          <div className="grid sm:grid-cols-2 gap-x-5 gap-y-4">
            {fields.map(f => (
              <FormField key={f.name} control={form.control} name={f.name}
                rules={{ required: "Required — provide your own context", validate: v => !!v.trim() || "Enter a non-blank value", maxLength: { value: f.max, message: `Maximum ${f.max} characters` } }}
                render={({ field }) => (
                  <FormItem className={f.multiline ? "sm:col-span-2" : ""}>
                    <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{f.label}</FormLabel>
                    <FormControl>
                      {f.multiline ? (
                        <textarea {...field} rows={3} maxLength={f.max} data-testid={`input-dcgl-${f.name}`} className="w-full resize-y rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
                      ) : (
                        <input {...field} maxLength={f.max} data-testid={`input-dcgl-${f.name}`} className="w-full rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
                      )}
                    </FormControl>
                    {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <button type="submit" disabled={!token || !input || !form.formState.isValid || create.isPending} data-testid="button-submit-dcgl-run" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed">
              {create.isPending ? "Recording run…" : "Record screening run"}
            </button>
            {!input && <p className="text-xs text-amber-400" data-testid="status-dcgl-invalid">Enter finite, valid measurement, area, DCGL_W, isotope and method values before recording.</p>}
          </div>
          {create.isError && <p role="alert" className="text-sm text-red-400" data-testid="error-dcgl-create">{errorText(create.error)}</p>}
        </form>
      </Form>
      {submitted && (submitted.payloadSignature === payloadSignature
        ? <div aria-live="polite" data-testid="status-dcgl-saved"><p className="mb-3 text-sm text-primary">Server result recorded. The receipt and hashes below come from the server.</p><RunDetail run={submitted.run} idempotent={submitted.idempotent} /></div>
        : <p className="text-xs text-amber-400" data-testid="status-dcgl-stale">Calculator inputs or declared context changed. The last recorded run is not the current request; select it in recent runs to review its historical input.</p>)}
      <div className="border-t border-border pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><FileClock className="w-4 h-4 text-primary" aria-hidden /><h3 className="font-semibold text-foreground">Your recent runs</h3></div>
          <button type="button" disabled={!token || list.isFetching} onClick={() => list.refetch()} data-testid="button-refresh-dcgl-runs" className="text-xs font-mono text-primary flex gap-1 items-center hover:underline disabled:opacity-40"><RefreshCw className="w-3 h-3" />Refresh</button>
        </div>
        {token && list.isLoading && <div className="space-y-2" role="status" data-testid="status-dcgl-list-loading"><div className="h-10 rounded-lg bg-muted/50 animate-pulse" /><div className="h-10 rounded-lg bg-muted/50 animate-pulse" /></div>}
        {token && list.isError && <p role="alert" className="text-sm text-red-400" data-testid="error-dcgl-list">{errorText(list.error)} <button type="button" onClick={() => list.refetch()} className="underline" data-testid="button-retry-dcgl-list">Retry</button></p>}
        {token && list.isSuccess && !list.data.runs.length && <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border p-4" data-testid="status-dcgl-empty">No recorded runs yet. Submit a valid calculation and your declared context to create your first immutable record.</p>}
        {token && !!list.data?.runs.length && <div className="grid sm:grid-cols-2 gap-2" data-testid="list-dcgl-runs">
          {list.data.runs.map(run => (
            <button key={run.runId} type="button" onClick={() => setSelectedId(run.runId)} aria-pressed={selectedId === run.runId} data-testid={`button-select-dcgl-run-${run.runId}`} className={`min-w-0 text-left rounded-lg border p-3 transition-colors hover:border-primary/50 ${selectedId === run.runId ? "border-primary bg-primary/10" : "border-border bg-background/40"}`}>
              <span className="block text-sm font-medium text-foreground truncate">{String(run.context.siteLabel ?? "Recorded site")} · {String(run.context.surveyUnitLabel ?? "Survey unit")}</span>
              <span className="block text-xs text-muted-foreground font-mono truncate">{new Date(run.createdAt).toLocaleString()} · {run.runId}</span>
            </button>
          ))}
        </div>}
        {!!selectedId && token && (detail.isLoading ? <div className="h-40 rounded-xl bg-muted/50 animate-pulse" role="status" data-testid="status-dcgl-detail-loading" />
          : detail.isError ? <p role="alert" className="text-sm text-red-400" data-testid="error-dcgl-detail">{errorText(detail.error)} <button type="button" onClick={() => detail.refetch()} className="underline" data-testid="button-retry-dcgl-detail">Retry</button></p>
          : detail.data ? <RunDetail run={detail.data} /> : null)}
      </div>
    </section>
  );
}