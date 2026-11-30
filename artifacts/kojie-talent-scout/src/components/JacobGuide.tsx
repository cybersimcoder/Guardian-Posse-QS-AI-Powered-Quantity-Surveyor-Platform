import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";

const steps = [
  { id: "focus", title: "Set your focus", detail: "Choose the role or client you want to move forward today.", href: "/jobs", action: "Open Jobs" },
  { id: "match", title: "Find a good match", detail: "Explore Scouts, or bring existing resumes into Resume Vault and connect them to the right job.", href: "/app/scouts", action: "Open Scouts" },
  { id: "review", title: "Review before you reach out", detail: "Check the draft, its source information and the intended recipient before deciding what happens next.", href: "/app/reviews", action: "Open Draft Reviews" },
];
type Progress = { marked: string[]; collapsed: boolean };
const empty = (): Progress => ({ marked: [], collapsed: false });
function readProgress(key: string | null): Progress {
  if (!key) return empty();
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!data || typeof data !== "object") return empty();
    const value = data as Partial<Progress>;
    return { marked: Array.isArray(value.marked) ? value.marked.filter(id => steps.some(step => step.id === id)) : [], collapsed: value.collapsed === true };
  } catch { return empty(); }
}

/** Deterministic guidance. Marks are operator notes, never evidence of actions. */
export function JacobGuide({ owner, expanded, route }: { owner: string | null; expanded: boolean; route: string }) {
  const storageKey = owner ? `jacob_ts_guide_v1:${encodeURIComponent(owner.toLowerCase())}` : null;
  const [progress, setProgress] = useState(() => readProgress(storageKey));
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const listener = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) setProgress(readProgress(storageKey)); };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [storageKey]);
  function save(next: Progress) {
    setProgress(next);
    if (!storageKey) { setStorageError(true); return; }
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
  }
  const suggestion = route.startsWith("/app/vault") ? { href: "/jobs", action: "Choose a target job", text: "Keep the original resume and its job-specific history together. Review extracted information before using it." }
    : route.startsWith("/app/reviews") || route.startsWith("/app/calls") ? { href: "/app/pipeline", action: "Open Pipeline", text: "Review the candidate, source and recipient before approving an action. Opening a tool does not send a message." }
    : route.startsWith("/app/pipeline") || route.startsWith("/app/employees") ? { href: "/app/feedback", action: "Open Learning", text: "Record the actual outcome and next action. A pipeline stage alone is not evidence that a person was staffed." }
    : { href: "/app/vault", action: "Open Resume Vault", text: "Start with the role and the candidate information you already have. Jacob helps you find the next tool; you make the decision." };
  const full = expanded && !progress.collapsed;
  return <section className="jacob-guide" aria-label="Jacob recruiting guide">
    {full ? <>
      <div className="welcome-line"><span className="eyebrow">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())} · YOUR WORKSPACE</span></div>
      <section className="hero-panel">
        <div className="hero-copy"><p className="eyebrow hero-eyebrow">A GOOD PLACE TO BEGIN</p><h1>Welcome back.<br /><em>Let’s find your next move.</em></h1><p className="hero-sub">A clear path through the work, with you in charge of every decision.</p><Link className="primary-button" href="/jobs">Choose a focus <ArrowRight size={17} /></Link></div>
        <div className="jacob-art-wrap"><div className="sun-disc" /><img className="jacob-art" src={`${import.meta.env.BASE_URL}images/jacob-wave.webp`} alt="Jacob, your Talent Scout guide, waving hello" /><span className="art-caption">YOUR GUIDE, NOT YOUR DECISION-MAKER</span></div>
      </section>
      <div className="guide-heading"><div><p className="eyebrow">A SMALL, USEFUL ROUTE</p><h2>Three steps. <em>Your call.</em></h2></div><button className="jacob-guide-link" onClick={() => save({ ...progress, collapsed: true })}>Collapse guide</button></div>
      <div className="guide-list">{steps.map((step, index) => <article className={`guide-row ${progress.marked.includes(step.id) ? "is-marked" : ""}`} key={step.id}>
        <div className="step-number">{String(index + 1).padStart(2, "0")}</div>
        <div className="step-copy"><h3>{step.title}</h3><p>{step.detail}</p><Link className="text-action" href={step.href}>{step.action} <ArrowUpRight size={15} /></Link>{step.id === "match" && <Link className="text-action jacob-vault-link" href="/app/vault">Open Resume Vault <ArrowUpRight size={15} /></Link>}</div>
        <label className="operator-mark"><input type="checkbox" aria-label={`Mark ${step.title} as reviewed`} checked={progress.marked.includes(step.id)} onChange={event => save({ ...progress, marked: event.target.checked ? [...progress.marked, step.id] : progress.marked.filter(id => id !== step.id) })} /><span className="check-visual">{progress.marked.includes(step.id) && <Check size={13} />}</span><span>Operator-marked<br /><small>guide note only</small></span></label>
      </article>)}</div>
      <p className="jacob-guide-disclosure" role="status">{storageError ? "Guide marks are only available for this visit; browser storage could not be saved." : "Guide marks stay on this browser for this account. They do not verify recruiting actions."} Deterministic guidance, not a live AI chat.</p>
    </> : <div className="jacob-compact-guide"><div><strong>A note from Jacob</strong><p>{suggestion.text}</p></div><Link href={suggestion.href}>{suggestion.action} <ArrowUpRight size={15} /></Link>{expanded ? <button onClick={() => save({ ...progress, collapsed: false })}>Show getting-started guide</button> : <Link href="/app/morning-brief">Getting started</Link>}</div>}
  </section>;
}
