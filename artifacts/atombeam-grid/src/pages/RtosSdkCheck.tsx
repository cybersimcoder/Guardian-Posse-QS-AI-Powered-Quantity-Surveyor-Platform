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

interface ApiResponse {
  scan: ScanResult;
  guidance: Guidance | null;
  guidanceNote: string;
  disclaimer: string;
}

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
            <a
              href={`${BASE}rtos`}
              className="mt-2 inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
            >
              See the on-target validation roadmap →
            </a>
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
            <ScanSummary scan={result.scan} disclaimer={result.disclaimer} />
            <FindingsList scan={result.scan} />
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
        <span className="text-primary font-mono text-base mr-3">3</span>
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
