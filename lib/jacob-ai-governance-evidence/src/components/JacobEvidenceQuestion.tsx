import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { customFetch, getAskEvidenceJacobUrl, type AskEvidenceJacobBody, type AskEvidenceJacob200 } from "@workspace/api-client-react";
import { EVIDENCE_REFERENCES, type EvidenceTrack } from "@workspace/cmmc-l2-practices";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";
import { useSessionScope } from "@/lib/cyberSourcesApi";
import { hasClerkProviderConfig } from "@/lib/auth";
import SignInModal from "@/components/SignInModal";

export type EvidenceQuestionContext = { track: EvidenceTrack; topicId: string; requirementId?: string };
export function JacobEvidenceQuestion(context: EvidenceQuestionContext) {
  const scope = useSessionScope();
  return <QuestionForm key={`${scope}:${context.track}:${context.topicId}:${context.requirementId ?? ""}`} {...context} />;
}

/** Avoid caching questions or model answers in a shared query cache or browser storage. */
function QuestionForm({ track, topicId, requirementId }: EvidenceQuestionContext) {
  const [question, setQuestion] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [answer, setAnswer] = useState<AskEvidenceJacob200 | null>(null);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [, navigate] = useLocation();
  const clerkEnabled = hasClerkProviderConfig(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
  const active = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; active.current?.abort(); clearTimeout(timer.current); };
  }, []);
  const signedIn = !!getStoredToken();
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !confirmed || question.trim().length < 5 || !signedIn) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 100_000);
    timer.current = timeout;
    setPending(true); setError(""); setAnswer(null);
    const data: AskEvidenceJacobBody = {
      question: question.trim(), track, topicId: topicId as AskEvidenceJacobBody["topicId"],
      ...(requirementId ? { requirementId } : {}), publicQuestionConfirmed: true,
    };
    try {
      const result = await customFetch<AskEvidenceJacob200>(`${getApiBase()}${getAskEvidenceJacobUrl()}`, {
        method: "POST", headers: apiHeaders(), credentials: "include", signal: controller.signal, body: JSON.stringify(data),
      });
      if (!isAnswer(result)) throw Error("invalid-answer");
      if (alive.current) setAnswer(result);
    } catch (failure) {
      if (!alive.current) return;
      const status = (failure as { status?: number })?.status;
      setError(status === 401 || status === 403 ? "Sign in again before asking Jacob. The public guide remains available."
        : status === 429 ? "Too many questions in a short time. Wait a minute, then retry."
        : controller.signal.aborted ? "The answer timed out. You can retry; the reference guide remains available."
        : "Jacob could not return a complete, source-referenced response. Retry or use the guidance and official references above. No assessment decision was made.");
    } finally {
      clearTimeout(timeout);
      if (alive.current) setPending(false);
    }
  }
  return <div className="space-y-5">
    <p className="text-sm leading-relaxed text-muted-foreground">Ask a general question about the framework and topic selected above{requirementId ? ` (${requirementId})` : ""}. Jacob receives the question and curated public reference context—not your selected project, files, logs or evidence. No conversation is saved by this feature.</p>
    <p className="text-xs leading-relaxed text-muted-foreground">The question is sent to the configured AI provider. Hosted answers use Replit AI Integrations and bill usage to credits; installed deployments keep their configured local-model route. Reference coverage is selective, not a guarantee of complete current regulatory knowledge.</p>
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-medium">Your general preparation question
        <textarea value={question} onChange={event => { setQuestion(event.target.value); setAnswer(null); }} minLength={5} maxLength={1000}
          disabled={pending || !signedIn} rows={3} placeholder="Example: How do I show that an approved procedure is actually followed?"
          className="mt-2 block w-full rounded-lg border border-input bg-background p-3 text-sm text-foreground disabled:opacity-60" />
      </label>
      <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <input type="checkbox" checked={confirmed} disabled={pending || !signedIn} onChange={event => setConfirmed(event.target.checked)} className="mt-0.5" />
        My question contains only general public information—not CUI, FCI, credentials, customer records or private assessment material.
      </label>
      {signedIn ? <button type="submit" disabled={pending || !confirmed || question.trim().length < 5}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{pending ? "Preparing guidance…" : "Ask Jacob"}</button>
        : <button type="button" onClick={() => clerkEnabled ? navigate("/sign-in") : setModalOpen(true)} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Sign in to ask Jacob</button>}
    </form>
    {!clerkEnabled && <SignInModal open={modalOpen} onClose={() => setModalOpen(false)} />}
    {error && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{error}</p>}
    {answer && <article aria-label="Jacob preparation answer" className="space-y-4 rounded-lg border border-primary/30 bg-card p-5">
      <div><p className="font-mono text-xs text-primary">AI PREPARATION ADVICE · {answer.providerMode === "local" ? "Configured local model" : "Configured hosted model"}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{answer.answer}</p></div>
      <div><h4 className="font-semibold">Useful evidence to gather</h4><ul className="ml-5 mt-2 list-disc space-y-1 text-sm text-muted-foreground">{answer.gather.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
      {(["examine", "interview", "test"] as const).map(method => <div key={method}><h4 className="font-semibold capitalize">{method}</h4><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{answer[method]}</p></div>)}
      <div><h4 className="font-semibold">Gaps and human checks</h4><ul className="ml-5 mt-2 list-disc space-y-1 text-sm text-muted-foreground">{answer.gaps.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
      <div><h4 className="font-semibold">Sources Jacob referenced</h4><ul className="mt-2 space-y-2">{answer.sourceIds.map(id => {
        const source = EVIDENCE_REFERENCES.find(item => item.id === id)!;
        return <li key={id} className="text-xs leading-relaxed"><a href={source.url} target="_blank" rel="noreferrer" className="text-primary underline">{source.title}</a><p className="text-muted-foreground">{source.edition} · {source.review.replaceAll("-", " ")}{source.checkedOn ? ` · checked ${source.checkedOn}` : " · content not reverified"}<br />{source.note}</p></li>;
      })}</ul></div>
      <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">{answer.notice} Generation time: {String(answer.generatedAt)}. Citation identifiers were checked against the supplied list; substantive answer accuracy still needs human review.</p>
    </article>}
  </div>;
}

function isAnswer(value: unknown): value is AskEvidenceJacob200 {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["answer", "examine", "interview", "test", "notice", "generatedAt"].every(key => typeof row[key] === "string")
    && ["gather", "gaps", "sourceIds"].every(key => Array.isArray(row[key]) && (row[key] as unknown[]).every(item => typeof item === "string"))
    && (row.sourceIds as string[]).length > 0 && (row.sourceIds as string[]).every(id => EVIDENCE_REFERENCES.some(source => source.id === id))
    && row.assessmentDecision === false && row.evidenceRead === false && ["local", "hosted"].includes(String(row.providerMode));
}
