import { useRef, useState } from "react";
import { Header } from "@/components/Header";
import { API_BASE } from "@/lib/api";

const BASE = import.meta.env.BASE_URL;

const MAX_FILES = 80;
const MAX_FILE_BYTES = 160_000;
const MAX_TOTAL_BYTES = 900_000;

const SOURCE_EXT = [
  ".c", ".h", ".cpp", ".cc", ".cxx", ".c++",
  ".hpp", ".hh", ".hxx", ".h++", ".ino", ".s", ".asm",
  ".mk", ".cmake", ".ld",
];
const SOURCE_NAMES = ["makefile", "cmakelists.txt", "kconfig"];

function isSourceFile(name: string): boolean {
  const lower = name.toLowerCase();
  if (SOURCE_NAMES.includes(lower)) return true;
  return SOURCE_EXT.some((e) => lower.endsWith(e));
}

type Severity = "blocker" | "concern" | "note";

interface Finding {
  category: string;
  label: string;
  severity: Severity;
  file: string;
  line: number;
  snippet: string;
  why: string;
  fix: string;
}

interface ScanResult {
  filesScanned: number;
  linesScanned: number;
  findings: Finding[];
  byCategory: Record<string, number>;
  bySeverity: Record<Severity, number>;
  skippedFiles: string[];
  truncated: boolean;
}

interface GuidanceStep {
  order: number;
  title: string;
  rationale: string;
  action: string;
  addresses?: string[];
}

interface Guidance {
  overview?: string;
  steps?: GuidanceStep[];
  validationGate?: string;
  caveats?: string[];
}

type Coverage = "none" | "signal" | "partial";

interface Deliverable {
  id: string;
  title: string;
  plainTitle: string;
  meaning: string;
  sowBasis: string;
  coverage: Coverage;
  coverageNote: string;
  relatedCategories: string[];
  flagged: number;
}

interface RegFamily {
  id: string;
  label: string;
  blurb: string;
}

interface Regulation {
  id: string;
  short: string;
  full: string;
  family: string;
  appliesTo: string;
  coversCategories: string[];
  note: string;
  flagged: number;
}

interface PathStep {
  n: number;
  title: string;
  detail: string;
}

interface PathForward {
  note: string;
  summary: string;
  steps: PathStep[];
  bottomLine: string;
  bySeverity: { severity: Severity; plain: string }[];
}

interface Requirements {
  intro: string;
  deliverables: Deliverable[];
}

interface Regulations {
  intro: string;
  families: RegFamily[];
  items: Regulation[];
}

interface ApiResponse {
  scan: ScanResult;
  guidance: Guidance | null;
  guidanceNote: string;
  disclaimer: string;
  requirements?: Requirements;
  regulations?: Regulations;
  pathForward?: PathForward;
}

const COVERAGE_META: Record<Coverage, { label: string; cls: string }> = {
  none: {
    label: "Not covered — on-target work",
    cls: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
  },
  signal: {
    label: "Early signal only",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  partial: {
    label: "Partly addressed",
    cls: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  },
};

interface PreparedFile {
  path: string;
  content: string;
  bytes: number;
}

const SEV_META: Record<Severity, { label: string; cls: string; dot: string }> = {
  blocker: {
    label: "Blocker",
    cls: "border-red-500/40 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
  },
  concern: {
    label: "Concern",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  note: {
    label: "Note",
    cls: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
};

const SEV_ORDER: Severity[] = ["blocker", "concern", "note"];

export default function RtosSdkCheck() {
  const [files, setFiles] = useState<PreparedFile[]>([]);
  const [skippedNames, setSkippedNames] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  async function handleFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    const prepared: PreparedFile[] = [];
    const skipped: string[] = [];
    let total = 0;

    for (const file of Array.from(list)) {
      const path =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        file.name;
      if (!isSourceFile(file.name)) {
        skipped.push(path);
        continue;
      }
      if (prepared.length >= MAX_FILES) {
        skipped.push(`${path} (over ${MAX_FILES}-file limit)`);
        continue;
      }
      let content = await file.text();
      if (content.length > MAX_FILE_BYTES) {
        content = content.slice(0, MAX_FILE_BYTES);
      }
      if (total + content.length > MAX_TOTAL_BYTES) {
        skipped.push(`${path} (over ${MAX_TOTAL_BYTES}-byte budget)`);
        continue;
      }
      total += content.length;
      prepared.push({ path, content, bytes: content.length });
    }

    setFiles(prepared);
    setSkippedNames(skipped);
    setResult(null);
    setStatus("idle");
  }

  async function runScan() {
    if (files.length === 0) return;
    setStatus("loading");
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${API_BASE}rtos-sdk-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: files.map((f) => ({ path: f.path, content: f.content })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as ApiResponse;
      setResult(data);
      setStatus("done");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }

  function reset() {
    setFiles([]);
    setSkippedNames([]);
    setResult(null);
    setStatus("idle");
    setError(null);
    if (fileInput.current) fileInput.current.value = "";
    if (dirInput.current) dirInput.current.value = "";
  }

  const totalBytes = files.reduce((a, f) => a + f.bytes, 0);

  return (
    <div className="min-h-screen w-full flex flex-col font-sans bg-background">
      <Header />

      {/* Masthead */}
      <section className="pt-32 pb-12 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
            <span className="font-bold text-foreground">AtomBeam</span>
            <span>×</span>
            <span>Energration</span>
            <span className="text-primary">·</span>
            <span>Edge Verification Gate</span>
          </div>
          <h1 className="font-serif text-4xl md:text-5xl font-bold leading-tight mb-4">
            SDK → RTOS Compatibility Validator
          </h1>
          <p className="text-muted-foreground text-lg max-w-3xl leading-relaxed">
            Upload an SDK&rsquo;s source and headers. A deterministic scanner flags
            the patterns that most often block a bare-metal or RTOS port, and an
            advisory agent turns those concrete findings into a prioritized,
            step-by-step remediation plan.
          </p>

          <div className="mt-6 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm">
            <p className="text-amber-200/90 font-semibold mb-1">
              What this is — and what it is not.
            </p>
            <p className="text-muted-foreground">
              This is a <strong className="text-foreground">signal scan</strong>, not
              a proof. Flagged patterns are concerns to review; a clean result is{" "}
              <strong className="text-foreground">not</strong> a certification. Real
              proof is the on-target validation ladder (compile under the target
              toolchain → RTOS conformance suite → hardware timing/footprint), which
              this tool does not perform. The step-by-step plan is AI-generated
              guidance derived from the findings — advisory only.
            </p>
            <div className="mt-2 flex flex-col gap-1">
              <a
                href={`${BASE}rtos`}
                className="inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
              >
                See the on-target validation roadmap →
              </a>
              <a
                href={`${BASE}rtos`}
                className="inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
              >
                VxWorks drones pipeline &amp; certification matrix →
              </a>
            </div>
          </div>
        </div>
      </section>

      <main className="container mx-auto px-6 max-w-5xl py-12 flex flex-col gap-10">
        {/* Upload */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-4">
            <span className="text-primary font-mono text-base mr-3">1</span>
            Select SDK source
          </h2>
          <p className="text-muted-foreground text-sm mb-5 max-w-3xl">
            Files are read in your browser and only the recognized source/header/build
            files are sent ({SOURCE_EXT.slice(0, 8).join(", ")} …, Makefile,
            CMakeLists.txt, Kconfig). Limits: {MAX_FILES} files,{" "}
            {(MAX_TOTAL_BYTES / 1000).toFixed(0)} KB total. Nothing is stored.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => fileInput.current?.click()}
              className="rounded bg-card border border-border px-5 py-2.5 text-sm font-bold uppercase tracking-wide hover:border-primary/50 transition-colors"
              data-testid="button-select-files"
            >
              Choose files
            </button>
            <button
              onClick={() => dirInput.current?.click()}
              className="rounded bg-card border border-border px-5 py-2.5 text-sm font-bold uppercase tracking-wide hover:border-primary/50 transition-colors"
              data-testid="button-select-folder"
            >
              Choose folder
            </button>
            {files.length > 0 && (
              <button
                onClick={reset}
                className="rounded border border-border/60 px-5 py-2.5 text-sm font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-reset"
              >
                Clear
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <input
              ref={dirInput}
              type="file"
              multiple
              className="hidden"
              // @ts-expect-error non-standard but widely supported directory upload
              webkitdirectory=""
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div>

          {files.length > 0 && (
            <div className="mt-5 border border-border bg-card/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  {files.length} file{files.length === 1 ? "" : "s"} ·{" "}
                  {(totalBytes / 1000).toFixed(1)} KB queued
                </span>
                <button
                  onClick={runScan}
                  disabled={status === "loading"}
                  className="rounded bg-primary px-6 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  data-testid="button-run-scan"
                >
                  {status === "loading" ? "Analyzing…" : "Run analysis"}
                </button>
              </div>
              <div className="max-h-40 overflow-auto font-mono text-[11px] text-muted-foreground/80 space-y-0.5">
                {files.map((f) => (
                  <div key={f.path} className="truncate">
                    {f.path}{" "}
                    <span className="text-muted-foreground/50">
                      ({(f.bytes / 1000).toFixed(1)} KB)
                    </span>
                  </div>
                ))}
              </div>
              {skippedNames.length > 0 && (
                <p className="mt-3 text-[11px] text-muted-foreground/60">
                  Skipped {skippedNames.length} non-source / over-limit file
                  {skippedNames.length === 1 ? "" : "s"}.
                </p>
              )}
            </div>
          )}

          {status === "error" && error && (
            <div className="mt-4 border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
              {error}
            </div>
          )}
        </section>

        {/* Results */}
        {result && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                Analysis complete
              </p>
              <button
                onClick={() => downloadReport(result)}
                className="rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
                data-testid="button-download-report"
              >
                ↓ Download report (.md)
              </button>
            </div>
            <ScanSummary scan={result.scan} disclaimer={result.disclaimer} />
            <FindingsList scan={result.scan} />
            {result.requirements && (
              <RequirementsPanel requirements={result.requirements} />
            )}
            {result.regulations && (
              <RegulationsPanel regulations={result.regulations} />
            )}
            {result.pathForward && (
              <PathForwardPanel path={result.pathForward} />
            )}
            <GuidancePanel
              guidance={result.guidance}
              note={result.guidanceNote}
            />
          </>
        )}
      </main>
    </div>
  );
}

function ScanSummary({
  scan,
  disclaimer,
}: {
  scan: ScanResult;
  disclaimer: string;
}) {
  return (
    <section data-testid="scan-summary">
      <h2 className="font-serif text-2xl font-bold mb-4">
        <span className="text-primary font-mono text-base mr-3">2</span>
        Deterministic scan
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-border border border-border text-center">
        <div className="bg-background px-4 py-4">
          <div className="text-2xl font-bold text-foreground">
            {scan.filesScanned}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
            Files
          </div>
        </div>
        <div className="bg-background px-4 py-4">
          <div className="text-2xl font-bold text-foreground">
            {scan.linesScanned}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
            Lines
          </div>
        </div>
        <div className="bg-background px-4 py-4">
          <div className="text-2xl font-bold text-red-400">
            {scan.bySeverity.blocker}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
            Blockers
          </div>
        </div>
        <div className="bg-background px-4 py-4">
          <div className="text-2xl font-bold text-amber-400">
            {scan.bySeverity.concern}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
            Concerns
          </div>
        </div>
        <div className="bg-background px-4 py-4">
          <div className="text-2xl font-bold text-sky-400">
            {scan.bySeverity.note}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
            Notes
          </div>
        </div>
      </div>
      <div className="mt-4 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm text-muted-foreground">
        {disclaimer}
      </div>
      {scan.findings.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          No flagged patterns in the scanned files. This is{" "}
          <strong className="text-foreground">not</strong> a portability
          certification — the scan is heuristic and cannot see build flags, linker
          scripts, or runtime behaviour. Proceed to on-target validation.
        </p>
      )}
    </section>
  );
}

function FindingsList({ scan }: { scan: ScanResult }) {
  if (scan.findings.length === 0) return null;
  const sorted = [...scan.findings].sort(
    (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
  );
  return (
    <section data-testid="findings-list">
      <h3 className="font-serif text-xl font-bold mb-4">
        Findings ({scan.findings.length})
        {scan.truncated && (
          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
            (capped — large SDK)
          </span>
        )}
      </h3>
      <div className="flex flex-col gap-2">
        {sorted.map((f, i) => {
          const m = SEV_META[f.severity];
          return (
            <div
              key={`${f.file}-${f.line}-${i}`}
              className="border border-border bg-background/40 p-4"
              data-testid={`finding-${i}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-foreground">{f.label}</span>
                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${m.cls}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                  {m.label}
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-muted-foreground/70">
                {f.file}:{f.line}
              </div>
              <pre className="mt-2 overflow-x-auto rounded bg-card/60 border border-border/60 px-3 py-2 font-mono text-xs text-foreground/90">
                {f.snippet}
              </pre>
              <p className="mt-2 text-sm text-muted-foreground">{f.why}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                <span className="font-mono uppercase tracking-widest text-[10px] text-primary/80 mr-1.5">
                  Fix
                </span>
                {f.fix}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GuidancePanel({
  guidance,
  note,
}: {
  guidance: Guidance | null;
  note: string;
}) {
  return (
    <section data-testid="guidance-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">6</span>
        Advisory remediation plan
      </h2>
      <p className="text-xs text-muted-foreground mb-5 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-[10px] text-amber-300/80 mr-1.5">
          AI-generated · advisory
        </span>
        {note}
      </p>

      {!guidance && (
        <div className="border border-border bg-background/40 p-5 text-sm text-muted-foreground">
          No advisory plan was generated. The deterministic scan above stands on
          its own.
        </div>
      )}

      {guidance && (
        <div className="flex flex-col gap-5">
          {guidance.overview && (
            <p className="text-muted-foreground leading-relaxed max-w-3xl">
              {guidance.overview}
            </p>
          )}

          {Array.isArray(guidance.steps) && guidance.steps.length > 0 && (
            <ol className="flex flex-col gap-2">
              {guidance.steps.map((s, i) => (
                <li
                  key={i}
                  className="border border-border bg-background/40 p-5 flex gap-4"
                  data-testid={`guidance-step-${i}`}
                >
                  <div className="font-mono text-sm text-muted-foreground/60 pt-0.5">
                    {String(s.order ?? i + 1).padStart(2, "0")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-foreground">{s.title}</div>
                    {s.rationale && (
                      <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                        {s.rationale}
                      </p>
                    )}
                    {s.action && (
                      <p className="mt-1.5 text-sm text-foreground/90 leading-relaxed">
                        <span className="font-mono uppercase tracking-widest text-[10px] text-primary/80 mr-1.5">
                          Action
                        </span>
                        {s.action}
                      </p>
                    )}
                    {Array.isArray(s.addresses) && s.addresses.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {s.addresses.map((a) => (
                          <span
                            key={a}
                            className="font-mono text-[10px] rounded border border-border bg-card/60 px-2 py-0.5 text-muted-foreground"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {guidance.validationGate && (
            <div className="border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl">
              <p className="font-mono uppercase tracking-widest text-[10px] text-foreground/70 mb-1">
                Validation gate before any compatibility claim
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {guidance.validationGate}
              </p>
            </div>
          )}

          {Array.isArray(guidance.caveats) && guidance.caveats.length > 0 && (
            <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-5 max-w-3xl">
              {guidance.caveats.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function RequirementsPanel({ requirements }: { requirements: Requirements }) {
  return (
    <section data-testid="requirements-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">3</span>
        Requirements coverage — Statement of Work
      </h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl leading-relaxed">
        {requirements.intro}
      </p>
      <div className="flex flex-col gap-2">
        {requirements.deliverables.map((d) => {
          const m = COVERAGE_META[d.coverage];
          return (
            <div
              key={d.id}
              className="border border-border bg-background/40 p-4"
              data-testid={`deliverable-${d.id}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-foreground">{d.title}</span>
                  <span className="ml-2 text-sm text-muted-foreground">
                    ({d.plainTitle})
                  </span>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${m.cls}`}
                >
                  {m.label}
                  {d.flagged > 0 && (
                    <span className="opacity-80">· {d.flagged} flagged</span>
                  )}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                {d.meaning}
              </p>
              <p className="mt-1.5 text-sm text-foreground/80 leading-relaxed">
                <span className="font-mono uppercase tracking-widest text-[10px] text-primary/80 mr-1.5">
                  This scan
                </span>
                {d.coverageNote}
              </p>
              <p className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground/50">
                {d.sowBasis}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RegulationsPanel({ regulations }: { regulations: Regulations }) {
  return (
    <section data-testid="regulations-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">4</span>
        Regulations &amp; standards that govern this work
      </h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl leading-relaxed">
        {regulations.intro}
      </p>
      <div className="flex flex-col gap-6">
        {regulations.families.map((fam) => {
          const items = regulations.items.filter((r) => r.family === fam.id);
          if (items.length === 0) return null;
          return (
            <div key={fam.id} data-testid={`reg-family-${fam.id}`}>
              <h3 className="font-bold text-foreground">{fam.label}</h3>
              <p className="text-xs text-muted-foreground/80 mb-3 max-w-3xl">
                {fam.blurb}
              </p>
              <div className="grid md:grid-cols-2 gap-2">
                {items.map((r) => (
                  <div
                    key={r.id}
                    className="border border-border bg-background/40 p-4"
                    data-testid={`reg-${r.id}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-foreground">{r.short}</span>
                      {r.flagged > 0 && (
                        <span className="shrink-0 inline-flex items-center rounded px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest border border-amber-500/40 bg-amber-500/10 text-amber-300">
                          {r.flagged} touches
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground/80">{r.full}</p>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      <span className="font-mono uppercase tracking-widest text-[10px] text-primary/80 mr-1.5">
                        Applies
                      </span>
                      {r.appliesTo}
                    </p>
                    <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                      {r.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PathForwardPanel({ path }: { path: PathForward }) {
  return (
    <section data-testid="path-forward-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">5</span>
        Your path forward
      </h2>
      <p className="text-xs text-muted-foreground mb-4 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-[10px] text-sky-300/80 mr-1.5">
          Plain language
        </span>
        {path.note}
      </p>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl leading-relaxed">
        {path.summary}
      </p>

      <div className="flex flex-wrap gap-2 mb-6">
        {path.bySeverity.map((s) => {
          const m = SEV_META[s.severity];
          return (
            <div
              key={s.severity}
              className={`flex items-start gap-2 rounded border px-3 py-2 text-sm max-w-xs ${m.cls}`}
            >
              <span className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${m.dot}`} />
              <span>
                <span className="font-bold">{m.label}:</span> {s.plain}
              </span>
            </div>
          );
        })}
      </div>

      <ol className="flex flex-col gap-2">
        {path.steps.map((s) => (
          <li
            key={s.n}
            className="border border-border bg-background/40 p-5 flex gap-4"
            data-testid={`path-step-${s.n}`}
          >
            <div className="font-mono text-sm text-primary/70 pt-0.5">
              {String(s.n).padStart(2, "0")}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-foreground">{s.title}</div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                {s.detail}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl">
        <p className="text-sm text-foreground/90 leading-relaxed font-semibold">
          {path.bottomLine}
        </p>
      </div>
    </section>
  );
}

/** Build a plain-text Markdown report from the full API response and download it. */
function downloadReport(result: ApiResponse) {
  const md = buildReportMarkdown(result);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `rtos-sdk-report-${stamp}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildReportMarkdown(result: ApiResponse): string {
  const { scan, requirements, regulations, pathForward, guidance } = result;
  const L: string[] = [];
  const now = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";

  L.push("# SDK → RTOS Compatibility Report");
  L.push("");
  L.push("AtomBeam × Energration — Edge Verification Gate");
  L.push(`Generated: ${now}`);
  L.push("");
  L.push("> **What this is — and what it is not.** This is a *signal scan*, not a proof.");
  L.push("> Flagged patterns are concerns to review; a clean result is **not** a certification.");
  L.push("> Real proof is the on-target validation ladder (compile under the target toolchain →");
  L.push("> RTOS conformance suite → hardware timing/footprint), which this tool does not perform.");
  L.push("");

  L.push("## 1. Scan summary");
  L.push("");
  L.push(`- Files scanned: ${scan.filesScanned}`);
  L.push(`- Lines scanned: ${scan.linesScanned}`);
  L.push(`- Blockers: ${scan.bySeverity.blocker}`);
  L.push(`- Concerns: ${scan.bySeverity.concern}`);
  L.push(`- Notes: ${scan.bySeverity.note}`);
  if (scan.truncated) L.push("- Note: output was capped (large SDK).");
  L.push("");
  L.push(`> ${result.disclaimer}`);
  L.push("");

  L.push("## 2. Findings");
  L.push("");
  if (scan.findings.length === 0) {
    L.push("No flagged patterns in the scanned files. This is **not** a portability");
    L.push("certification — the scan cannot see build flags, linker scripts, or runtime");
    L.push("behaviour. Proceed to on-target validation.");
  } else {
    const order: Severity[] = ["blocker", "concern", "note"];
    const sorted = [...scan.findings].sort(
      (a, b) => order.indexOf(a.severity) - order.indexOf(b.severity),
    );
    for (const f of sorted) {
      L.push(`### [${SEV_META[f.severity].label}] ${f.label}`);
      L.push(`- Location: \`${f.file}:${f.line}\``);
      L.push(`- Code: \`${f.snippet}\``);
      L.push(`- Why: ${f.why}`);
      L.push(`- Fix: ${f.fix}`);
      L.push("");
    }
  }
  L.push("");

  if (requirements) {
    L.push("## 3. Requirements coverage — Statement of Work");
    L.push("");
    L.push(requirements.intro);
    L.push("");
    for (const d of requirements.deliverables) {
      const cov = COVERAGE_META[d.coverage].label;
      const flag = d.flagged > 0 ? ` (${d.flagged} flagged)` : "";
      L.push(`### ${d.title} — ${d.plainTitle}`);
      L.push(`- Coverage by this scan: **${cov}**${flag}`);
      L.push(`- What it means: ${d.meaning}`);
      L.push(`- This scan: ${d.coverageNote}`);
      L.push(`- SOW basis: ${d.sowBasis}`);
      L.push("");
    }
  }

  if (regulations) {
    L.push("## 4. Regulations & standards that govern this work");
    L.push("");
    L.push(regulations.intro);
    L.push("");
    for (const fam of regulations.families) {
      const items = regulations.items.filter((r) => r.family === fam.id);
      if (items.length === 0) continue;
      L.push(`### ${fam.label}`);
      L.push(fam.blurb);
      L.push("");
      for (const r of items) {
        const flag = r.flagged > 0 ? ` — ${r.flagged} touches` : "";
        L.push(`- **${r.short}**${flag}: ${r.full}`);
        L.push(`  - Applies: ${r.appliesTo}`);
        L.push(`  - ${r.note}`);
      }
      L.push("");
    }
  }

  if (pathForward) {
    L.push("## 5. Your path forward (plain language)");
    L.push("");
    L.push(pathForward.summary);
    L.push("");
    for (const s of pathForward.bySeverity) {
      L.push(`- **${SEV_META[s.severity].label}:** ${s.plain}`);
    }
    L.push("");
    for (const s of pathForward.steps) {
      L.push(`${s.n}. **${s.title}** — ${s.detail}`);
    }
    L.push("");
    L.push(`> ${pathForward.bottomLine}`);
    L.push("");
  }

  if (guidance) {
    L.push("## 6. Advisory remediation plan (AI-generated — advisory only)");
    L.push("");
    if (guidance.overview) {
      L.push(guidance.overview);
      L.push("");
    }
    if (Array.isArray(guidance.steps)) {
      for (const s of guidance.steps) {
        L.push(`${s.order}. **${s.title}**`);
        if (s.rationale) L.push(`   - Why: ${s.rationale}`);
        if (s.action) L.push(`   - Action: ${s.action}`);
      }
      L.push("");
    }
    if (guidance.validationGate) {
      L.push(`> Validation gate: ${guidance.validationGate}`);
      L.push("");
    }
    if (Array.isArray(guidance.caveats) && guidance.caveats.length > 0) {
      for (const c of guidance.caveats) L.push(`- Caveat: ${c}`);
      L.push("");
    }
  }

  L.push("---");
  L.push("");
  L.push("This report is a signal scan and a planning aid. It is not a certification");
  L.push("and not on-target validation. No RTOS-readiness claim should be made until the");
  L.push("on-target ladder (build → conformance suite → hardware timing/footprint) is complete.");

  return L.join("\n");
}
