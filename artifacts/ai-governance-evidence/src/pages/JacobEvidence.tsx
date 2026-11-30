import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearch } from "wouter";
import { ArrowDownToLine, ArrowRight, BookOpen, Check, ClipboardList, ExternalLink, FileText, Search, ShieldCheck } from "lucide-react";
import {
  CMMC_L2_PRACTICES,
  EVIDENCE_REFERENCES,
  EVIDENCE_TRACKS,
  EVIDENCE_TOPICS,
  coachReferences,
  coachTopic,
  searchCoachTopics,
  type EvidenceTrack,
} from "@workspace/cmmc-l2-practices";

type JacobEvidenceProps = {
  questionPanel?: ReactNode | ((context: { track: EvidenceTrack; topicId: string; requirementId?: string }) => ReactNode);
};

const METHODS = [
  { key: "gather", label: "Gather", hint: "What to prepare" },
  { key: "examine", label: "Examine", hint: "What an assessor may inspect" },
  { key: "interview", label: "Interview", hint: "Who may be asked" },
  { key: "test", label: "Test", hint: "What may be demonstrated" },
] as const;

const reviewLabel = {
  "publisher-content-checked": "Publisher content checked",
  "publisher-locator": "Publisher locator only",
  legacy: "Legacy reference",
} as const;

function downloadChecklist(track: EvidenceTrack, topicId: string, practiceId?: string) {
  const trackInfo = EVIDENCE_TRACKS.find(item => item.id === track)!;
  const topic = coachTopic(topicId);
  const refs = coachReferences(track, topicId);
  const practice = practiceId ? CMMC_L2_PRACTICES.find(item => item.id === practiceId) : undefined;
  const lines = [
    "JACOB EVIDENCE — DRAFT PREPARATION CHECKLIST",
    "Preparation aid only. This is not approved evidence, an assessment finding, or a compliance determination.",
    "",
    `Framework: ${trackInfo.title}`,
    `Baseline context: ${trackInfo.baseline}`,
    `Guidance topic: ${topic.title}`,
    ...(practice ? [`Selected catalog practice: ${practice.id}`, `Catalog requirement wording (verify against the operative source): ${practice.requirement}`] : []),
    "",
    "GATHER — preparation prompts, not evidence acceptance criteria",
    ...topic.gather.map(item => `- [ ] ${item}`),
    "",
    "ASSESSOR PERSPECTIVE",
    `Examine: ${topic.examine}`,
    `Interview: ${topic.interview}`,
    `Test: ${topic.test}`,
    "",
    "SOURCE REFERENCES — open and verify the operative edition and applicability",
    ...refs.flatMap(ref => [
      `- ${ref.title} (${ref.edition})`,
      `  URL: ${ref.url}`,
      `  Review state: ${reviewLabel[ref.review]}${ref.checkedOn ? `; checked ${ref.checkedOn}` : ""}`,
      `  Limit: ${ref.note}`,
    ]),
    "",
    "SOURCE-REVIEW LIMITS",
    "This public guide provides general preparation guidance. A checked publisher passage is not a complete objective-by-objective review or original-source custody. Locator-only references have not been reverified here. Legacy mappings remain reference-only. Confirm current editions, contract applicability, boundary, objective text and assessor instructions with the responsible authority.",
    "Do not put customer records, CUI, credentials, or private assessment material in this checklist. No records were accessed or changed to create it.",
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `jacob-${track}-${topicId}${practice ? `-${practice.id.replaceAll(".", "-")}` : ""}-preparation-checklist.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function JacobEvidence({ questionPanel }: JacobEvidenceProps) {
  const search = useSearch();
  const [track, setTrack] = useState<EvidenceTrack>("cmmc-l2");
  const [query, setQuery] = useState("");
  const [topicId, setTopicId] = useState("scope");
  const [practiceQuery, setPracticeQuery] = useState("");
  const [practiceId, setPracticeId] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(search);
    const requested = params.get("track");
    const nextTrack = EVIDENCE_TRACKS.find(item => item.id === requested)?.id ?? "cmmc-l2";
    setTrack(nextTrack);
    const requestedTopic = params.get("topic");
    setTopicId(EVIDENCE_TOPICS.find(item => item.id === requestedTopic)?.id ?? (nextTrack === "fedramp" ? "fedramp" : "scope"));
    setPracticeId("");
  }, [search]);
  const visibleTopics = useMemo(() => searchCoachTopics(query), [query]);
  const visiblePractices = useMemo(() => {
    const term = practiceQuery.trim().toLowerCase();
    return CMMC_L2_PRACTICES.filter(practice =>
      !term || `${practice.id} ${practice.ref} ${practice.domainName} ${practice.requirement}`.toLowerCase().includes(term)
    );
  }, [practiceQuery]);
  const topic = coachTopic(topicId);
  const selectedPractice = CMMC_L2_PRACTICES.find(item => item.id === practiceId);
  const references = coachReferences(track, topicId);

  const changeTrack = (value: EvidenceTrack) => {
    setTrack(value);
    setTopicId(value === "fedramp" ? "fedramp" : "scope");
    if (value !== "cmmc-l2") setPracticeId("");
  };

  return (
    <main className="min-h-[100dvh] bg-background text-foreground pt-16 pb-20">
      <header className="evidence-masthead relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 grid-pattern opacity-20" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-7 px-4 py-10 sm:px-8 sm:py-14 lg:grid-cols-[1fr_250px]">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-primary">
              <BookOpen className="size-4" /> Jacob Evidence · Public preparation guide
            </p>
            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Know what to ask for.<br /><span className="text-primary">Keep what you trust.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Practical CMMC and FedRAMP evidence guidance, grounded in named sources and an assessor’s point of view. Browse first; your records stay where they are.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                Set your workspace scope <ArrowRight className="size-4" />
              </Link>
              <Link href="/evidence-collection-center" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card/60 px-4 text-sm font-medium transition-colors hover:bg-sidebar-accent">
                Open evidence intake
              </Link>
            </div>
          </div>
          <div className="mx-auto w-40 sm:w-48 lg:w-full">
            <img src={`${import.meta.env.BASE_URL}images/jacob-wave.webp`} alt="Jacob, the approved Evidence guide mascot" className="w-full object-contain drop-shadow-xl" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-12 px-4 pt-8 sm:px-8 sm:pt-10">
        <section aria-labelledby="track-heading" className="grid gap-5 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Start with the right lens</p>
            <h2 id="track-heading" className="mt-2 text-2xl font-semibold">Choose a framework</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">A guide is not a scope decision. Confirm the contract, system boundary, applicable edition and assessment path with the responsible people.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Choose framework">
            {EVIDENCE_TRACKS.map(item => (
              <button key={item.id} type="button" onClick={() => changeTrack(item.id)} aria-pressed={track === item.id}
                data-testid={`button-track-${item.id}`}
                className={`rounded-lg border p-4 text-left transition-colors ${track === item.id ? "border-primary/70 bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}>
                <span className="block text-sm font-semibold">{item.title}</span>
                <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">{item.baseline}</span>
                {track === item.id && <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-primary"><Check className="size-3.5" /> Selected</span>}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="guidance-heading" className="grid gap-7 lg:grid-cols-[minmax(240px,0.75fr)_minmax(0,1.5fr)]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Source-based guidance</p>
            <h2 id="guidance-heading" className="mt-2 text-2xl font-semibold">Find a topic</h2>
            <label className="relative mt-4 block">
              <span className="sr-only">Search evidence guidance</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search scope, CUI, cloud…"
                data-testid="input-guidance-search"
                className="min-h-11 w-full rounded-md border border-input bg-card pl-10 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none" />
            </label>
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">{visibleTopics.length} of {EVIDENCE_TOPICS.length} guidance topics · {EVIDENCE_REFERENCES.length} source references indexed</p>
            <div className="mt-3 max-h-[28rem] space-y-1 overflow-y-auto pr-1" aria-label="Guidance topics">
              {visibleTopics.length ? visibleTopics.map(item => (
                <button key={item.id} type="button" onClick={() => setTopicId(item.id)} aria-current={topicId === item.id ? "true" : undefined}
                  data-testid={`button-topic-${item.id}`}
                  className={`w-full rounded-md border px-3 py-3 text-left transition-colors ${topicId === item.id ? "border-primary/60 bg-sidebar-accent" : "border-transparent hover:border-border hover:bg-card"}`}>
                  <span className={`block text-sm font-medium ${topicId === item.id ? "text-primary" : ""}`}>{item.title}</span>
                  <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">{item.explanation}</span>
                </button>
              )) : <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No guidance matched. Try a broader term, such as “scope” or “source”.</p>}
            </div>
          </div>

          <article className="rounded-xl border border-card-border bg-card/70 p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-primary">{track === "fedramp" ? "FedRAMP" : track === "cmmc-l1" ? "CMMC Level 1" : "CMMC Level 2"} · assessor perspective</p>
                <h3 className="mt-2 text-2xl font-semibold">{topic.title}</h3>
              </div>
              <ShieldCheck className="size-6 shrink-0 text-primary" aria-hidden="true" />
            </div>
            <p className="py-5 text-sm leading-relaxed text-muted-foreground">{topic.explanation}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {METHODS.map(({ key, label, hint }) => {
                const content = topic[key];
                const isList = Array.isArray(content);
                return <section key={key} className="rounded-lg border border-border/70 bg-background/50 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-primary">{label} <span className="text-muted-foreground">/ {hint}</span></p>
                  {isList
                    ? <ul className="mt-3 space-y-2 text-sm leading-relaxed">{content.map((line, index) => <li key={line} className="flex gap-2"><span className="mt-0.5 text-primary">—</span><span>{line}</span></li>)}</ul>
                    : <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{content}</p>}
                </section>;
              })}
            </div>

            {track === "cmmc-l2" && <section className="mt-6 rounded-lg border border-border bg-background/40 p-4 sm:p-5" aria-labelledby="practice-heading">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-primary">110 CMMC L2 baseline requirements · Rev. 2 catalog</p>
                  <h4 id="practice-heading" className="mt-1 text-lg font-semibold">Find a requirement</h4>
                  <p className="mt-1 text-xs text-muted-foreground">Reference wording from the practice catalog only. Verify exact objective text and applicability in the operative source.</p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">{visiblePractices.length} shown</span>
              </div>
              <label className="relative mt-4 block">
                <span className="sr-only">Search all Level 2 practice identifiers and requirements</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input type="search" value={practiceQuery} onChange={event => setPracticeQuery(event.target.value)} placeholder="Search practice ID or requirement"
                  data-testid="input-practice-search"
                  className="min-h-10 w-full rounded-md border border-input bg-card pl-10 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none" />
              </label>
              <div className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-md" role="listbox" aria-label="All 110 CMMC Level 2 baseline requirements">
                {visiblePractices.map(practice => <button key={practice.id} type="button" role="option" aria-selected={practiceId === practice.id} onClick={() => setPracticeId(practice.id)}
                  data-testid={`button-practice-${practice.id.replaceAll(".", "-")}`}
                  className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${practiceId === practice.id ? "border-primary/60 bg-primary/10" : "border-transparent hover:border-border hover:bg-card"}`}>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-xs text-primary">{practice.id}</span>
                    <span className="text-[11px] text-muted-foreground">{practice.domainName}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{practice.requirement}</span>
                </button>)}
                {!visiblePractices.length && <p className="p-4 text-sm text-muted-foreground">No practice matched. Search an identifier such as AC.L1-3.1.1 or a requirement phrase.</p>}
              </div>
              {selectedPractice && <p className="mt-3 flex items-start gap-2 text-xs text-primary"><Check className="mt-0.5 size-3.5 shrink-0" />Checklist selection: <span className="font-mono">{selectedPractice.id}</span>. This is not a status, finding, or statement about your organization.</p>}
            </section>}

            <section aria-labelledby="references-heading" className="mt-6">
              <div className="flex items-center gap-2">
                <BookOpen className="size-4 text-primary" />
                <h4 id="references-heading" className="text-base font-semibold">Official source references</h4>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Citation state is explicit. Check the linked publisher source and operative edition before relying on it.</p>
              <ul className="mt-3 divide-y divide-border/70 border-y border-border/70">
                {references.map(ref => <li key={ref.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <a href={ref.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground underline decoration-primary/50 underline-offset-4 hover:text-primary">
                      {ref.title}<ExternalLink className="size-3.5 shrink-0 text-primary" />
                    </a>
                    <span className={`rounded px-2 py-1 font-mono text-[9px] uppercase tracking-wider ${ref.review === "publisher-content-checked" ? "bg-primary/10 text-primary" : ref.review === "legacy" ? "bg-amber-500/10 text-amber-300" : "bg-secondary text-muted-foreground"}`}>
                      {reviewLabel[ref.review]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{ref.edition}{ref.checkedOn ? ` · Checked ${ref.checkedOn}` : " · No content check date"}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{ref.note}</p>
                  <a href={ref.url} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all font-mono text-[10px] text-primary/80 hover:text-primary">{ref.url}</a>
                </li>)}
              </ul>
            </section>
          </article>
        </section>

        <section className="grid gap-6 border-y border-border/70 py-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Take a useful next step</p>
            <h2 className="mt-2 text-2xl font-semibold">A request draft, not evidence</h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Download a plain-text preparation checklist for the selected framework and topic{selectedPractice ? `, including ${selectedPractice.id}` : ""}. It contains guidance and source links only—no customer records are read, saved, or sent.</p>
            <button type="button" onClick={() => downloadChecklist(track, topicId, practiceId || undefined)} data-testid="button-download-checklist"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
              <ArrowDownToLine className="size-4" /> Download preparation checklist
            </button>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">This draft is not approved evidence, an official request, legal advice, or a compliance determination. Original source URLs and source-review limits are included.</p>
          </div>
          <div className="rounded-xl border border-border bg-card/60 p-5">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-primary"><ClipboardList className="size-4" />Keep the evidence chain intact</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Jacob points you toward the next conversation; the tools you already trust remain the place for artifacts, provenance, review and export. Nothing here auto-collects or changes a record.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Link href="/cmmc-l2" className="rounded-md border border-border bg-background/70 p-3 text-sm transition-colors hover:border-primary/50"><span className="block font-semibold">CMMC L2 collection</span><span className="mt-1 block text-xs text-muted-foreground">Collect against the existing workspace.</span></Link>
              <Link href="/evidence-collection-center" className="rounded-md border border-border bg-background/70 p-3 text-sm transition-colors hover:border-primary/50"><span className="block font-semibold">Intake &amp; documents</span><span className="mt-1 block text-xs text-muted-foreground">General collection and saved records.</span></Link>
              <Link href="/project-governance" className="rounded-md border border-border bg-background/70 p-3 text-sm transition-colors hover:border-primary/50"><span className="block font-semibold">Verify provenance</span><span className="mt-1 block text-xs text-muted-foreground">Integrity checks for governed records.</span></Link>
              <Link href="/nuclear-compliance" className="rounded-md border border-border bg-background/70 p-3 text-sm transition-colors hover:border-primary/50"><span className="block font-semibold">Independent review &amp; export</span><span className="mt-1 block text-xs text-muted-foreground">Qualification and evidence packages.</span></Link>
              <Link href="/fedramp" className="rounded-md border border-border bg-background/70 p-3 text-sm transition-colors hover:border-primary/50 sm:col-span-2"><span className="block font-semibold">FedRAMP retained reference mappings</span><span className="mt-1 block text-xs text-muted-foreground">Reference mappings are not a live customer assessment; confirm the selected pathway and current rules.</span></Link>
            </div>
          </div>
        </section>

        <section id="ask-jacob" aria-labelledby="ask-jacob-heading" className="scroll-mt-24 rounded-xl border border-primary/30 bg-sidebar-accent/30 p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <img src={`${import.meta.env.BASE_URL}images/jacob-wave.webp`} alt="" className="size-12 object-contain" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-primary">Ask Jacob</p>
              <h2 id="ask-jacob-heading" className="text-xl font-semibold">Questions grounded in sources</h2>
            </div>
          </div>
          {questionPanel ? <div className="mt-5">{typeof questionPanel === "function" ? questionPanel({ track, topicId, ...(track === "cmmc-l2" && practiceId ? { requirementId: practiceId } : {}) }) : questionPanel}</div> : <p className="mt-4 rounded-md border border-dashed border-border bg-background/40 p-4 text-sm leading-relaxed text-muted-foreground">General guidance and official references above are available whether or not an AI question service is enabled. Keep customer records, CUI, credentials and private assessment material out of public guidance.</p>}
        </section>

        <footer className="flex flex-col gap-3 border-t border-border/70 pt-5 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-start sm:justify-between">
          <p className="max-w-3xl">General preparation guidance only. Not certification, an authorization decision, legal advice, or a substitute for the operative contract, current publisher sources, approved scope, or independent assessment judgment.</p>
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono"><FileText className="size-3.5" /> Jacob Evidence</span>
        </footer>
      </div>
    </main>
  );
}
