import { useRef, useState, useCallback } from "react";
import { API_BASE } from "@/lib/api";
import { AB_SDK_EXAMPLE, AB_SDK_FILE_COUNT, AB_SDK_TOTAL_BYTES } from "@/data/rtosExampleSdk";

const BASE = import.meta.env.BASE_URL;

const MAX_FILES = 80;
const MAX_FILE_BYTES = 160_000;
const MAX_TOTAL_BYTES = 900_000;

const SOURCE_EXT = [
  ".c", ".h", ".cpp", ".cc", ".cxx", ".c++",
  ".hpp", ".hh", ".hxx", ".h++", ".ino", ".s", ".asm",
  ".mk", ".cmake", ".ld", ".x", ".sct",
];
const SOURCE_NAMES = ["makefile", "cmakelists.txt", "kconfig", "prj.conf", "defconfig"];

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

interface RtosProfile {
  detected: string[];
  detectedNames: string[];
  primaryRtos: string | null;
  primaryRtosName: string | null;
  targetHints: string[];
  configFiles: string[];
  portingComplexity: "low" | "medium" | "high" | "unknown";
  notes: string[];
}

interface CmmcControl {
  id: string;
  cmmc: string;
  family: string;
  familyName: string;
  title: string;
  description: string;
  scanCategories: string[];
  rtosRelevance: string;
  improvement: string;
  flagged: number;
}

interface GuidanceStep {
  order: number;
  title: string;
  rationale: string;
  action: string;
  beforeCode?: string | null;
  afterCode?: string | null;
  addresses?: string[];
}

interface DesignImprovement {
  title: string;
  problem: string;
  recommendation: string;
  cmmcBenefit: string;
}

interface Guidance {
  overview?: string;
  positiveFindings?: string[];
  steps?: GuidanceStep[];
  designImprovements?: DesignImprovement[];
  rtosPortNotes?: string;
  cmmcGuidance?: string;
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
  rtosProfile?: RtosProfile;
  cmmcMap?: CmmcControl[];
  guidance: Guidance | null;
  guidanceNote: string;
  disclaimer: string;
  requirements?: Requirements;
  regulations?: Regulations;
  pathForward?: PathForward;
}

// ── Visual metadata ────────────────────────────────────────────────────────────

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

const SEV_META: Record<Severity, { label: string; cls: string; dot: string; border: string }> = {
  blocker: {
    label: "Blocker",
    cls: "border-red-500/40 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
    border: "border-l-red-500",
  },
  concern: {
    label: "Concern",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    border: "border-l-amber-500",
  },
  note: {
    label: "Note",
    cls: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    border: "border-l-sky-400",
  },
};

const SEV_ORDER: Severity[] = ["blocker", "concern", "note"];

const COMPLEXITY_META: Record<
  RtosProfile["portingComplexity"],
  { label: string; cls: string; desc: string }
> = {
  low: {
    label: "Low — port-friendly",
    cls: "text-emerald-300 border-emerald-500/40 bg-emerald-500/10",
    desc: "RTOS abstraction layer and port config files detected. Porting effort should be modest.",
  },
  medium: {
    label: "Medium — some work required",
    cls: "text-amber-300 border-amber-500/40 bg-amber-500/10",
    desc: "Partial RTOS targeting found. Expect moderate effort to complete the port.",
  },
  high: {
    label: "High — significant porting effort",
    cls: "text-red-300 border-red-500/40 bg-red-500/10",
    desc: "Heavy host-OS dependencies detected. Full abstraction layer needed.",
  },
  unknown: {
    label: "Unknown — insufficient signal",
    cls: "text-zinc-300 border-zinc-500/40 bg-zinc-500/10",
    desc: "Not enough signal to estimate. Upload the full SDK source tree for a better profile.",
  },
};

// ── VeriGate device-key provisioning panel ────────────────────────────────────

interface KeyPackage {
  keyId: string;
  secret: string;
  sourceNode: string;
  streamSeed: number;
  label: string;
  cFile: string;
  curlExample: string;
  testReceipt: unknown;
}

function VeriGateConnectPanel() {
  const [email, setEmail]       = useState("");
  const [label, setLabel]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [pkg, setPkg]           = useState<KeyPackage | null>(null);
  const [copied, setCopied]     = useState<string | null>(null);

  const copy = useCallback((text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    });
  }, []);

  const downloadCFile = useCallback(() => {
    if (!pkg) return;
    const blob = new Blob([pkg.cFile], { type: "text/plain" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = "verigate_device_key.h";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [pkg]);

  const submit = useCallback(async () => {
    if (!email.trim()) { setError("Email is required."); return; }
    if (!label.trim()) { setError("Device label is required."); return; }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}verigate/keys`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ email: email.trim(), label: label.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Error ${res.status}`);
      } else {
        setPkg(data as KeyPackage);
      }
    } catch (e: any) {
      setError(e?.message ?? "Network error");
    } finally {
      setLoading(false);
    }
  }, [email, label]);

  return (
    <section className="mt-10 border border-cyan-500/30 bg-cyan-950/20 p-6">
      <h2 className="font-serif text-2xl font-bold mb-1">
        <span className="text-primary font-mono text-base mr-3">10</span>
        VeriGate API Key — connect your device
      </h2>
      <p className="text-xs text-muted-foreground mb-6 max-w-3xl">
        Provision a per-device secret that authenticates live attestation receipts
        sent to the VeriGate ingest endpoint. The secret is shown <strong>once</strong>{" "}
        and never stored — save it immediately. You receive a ready-to-embed C header
        and a curl verify command.
      </p>

      {!pkg && (
        <div className="flex flex-col gap-4 max-w-lg">
          <div className="flex flex-col gap-1">
            <label className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Your email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500/60"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Device / project label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. STM32-Actuator-Node-1"
              className="bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500/60"
            />
          </div>
          {error && (
            <p className="text-xs text-red-400 font-mono">{error}</p>
          )}
          <button
            onClick={submit}
            disabled={loading}
            className="bg-cyan-500/20 border border-cyan-500/40 hover:bg-cyan-500/30 text-cyan-200 font-mono text-xs uppercase tracking-widest px-5 py-2.5 disabled:opacity-50 transition-colors self-start"
          >
            {loading ? "Provisioning…" : "Provision device key"}
          </button>
        </div>
      )}

      {pkg && (
        <div className="flex flex-col gap-5 max-w-3xl">
          <div className="bg-green-900/20 border border-green-500/30 px-4 py-3 text-sm text-green-300">
            <span className="font-mono font-bold">Key issued.</span> Copy or download
            everything below now — the secret cannot be retrieved again.
          </div>

          {/* Key ID + secret */}
          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Key ID (public)
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-background border border-border px-3 py-2 text-xs text-cyan-300 font-mono break-all">
                {pkg.keyId}
              </code>
              <button
                onClick={() => copy(pkg.keyId, "keyId")}
                className="border border-border px-3 py-2 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              >
                {copied === "keyId" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-amber-300">
              Secret — shown once, never stored
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-background border border-amber-500/40 px-3 py-2 text-xs text-amber-200 font-mono break-all">
                {pkg.secret}
              </code>
              <button
                onClick={() => copy(pkg.secret, "secret")}
                className="border border-amber-500/40 px-3 py-2 text-xs font-mono uppercase tracking-widest text-amber-300 hover:text-amber-100 transition-colors whitespace-nowrap"
              >
                {copied === "secret" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          {/* C header download */}
          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              C header — embed in your RTOS build
            </p>
            <button
              onClick={downloadCFile}
              className="bg-background border border-border hover:border-cyan-500/40 px-4 py-2.5 text-xs font-mono text-muted-foreground hover:text-cyan-300 transition-colors self-start"
            >
              ↓ Download verigate_device_key.h
            </button>
          </div>

          {/* curl verify */}
          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Curl — test authenticated receipt ingest
            </p>
            <div className="flex items-start gap-2">
              <pre className="flex-1 bg-background border border-border px-3 py-2 text-xs text-foreground font-mono whitespace-pre-wrap break-all overflow-x-auto">
                {pkg.curlExample}
              </pre>
              <button
                onClick={() => copy(pkg.curlExample, "curl")}
                className="border border-border px-3 py-2 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap mt-0"
              >
                {copied === "curl" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <button
            onClick={() => { setPkg(null); setEmail(""); setLabel(""); }}
            className="text-xs font-mono text-muted-foreground underline underline-offset-2 hover:text-foreground self-start transition-colors"
          >
            Provision another key
          </button>
        </div>
      )}
    </section>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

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
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      if (!isSourceFile(file.name)) {
        skipped.push(path);
        continue;
      }
      if (prepared.length >= MAX_FILES) {
        skipped.push(`${path} (over ${MAX_FILES}-file limit)`);
        continue;
      }
      let content = await file.text();
      if (content.length > MAX_FILE_BYTES) content = content.slice(0, MAX_FILE_BYTES);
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

  const loadExample = useCallback(async () => {
    const prepared = AB_SDK_EXAMPLE.map((f) => ({
      path: f.path,
      content: f.content,
      bytes: f.content.length,
    }));
    setFiles(prepared);
    setSkippedNames([]);
    setResult(null);
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}rtos-sdk-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: prepared.map((f) => ({ path: f.path, content: f.content })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as ApiResponse;
      setResult(data);
      setStatus("done");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, []);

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
        throw new Error((body as { error?: string }).error || `HTTP ${res.status}`);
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

      {/* Masthead */}
      <section className="pt-32 pb-12 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[320px] rounded-full bg-cyan-500/6 blur-[100px] pointer-events-none" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex items-center gap-3 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-6">
            <span className="font-bold text-foreground">Guardian Posse™</span>
            <span className="text-primary">·</span>
            <span>VeriGate</span>
            <span className="text-primary">·</span>
            <span>SDK Compatibility Gate</span>
          </div>

          <h1 className="font-serif text-4xl md:text-5xl font-bold leading-tight mb-4">
            PCM<sup className="text-primary text-2xl align-super">RTOS</sup> SDK Compatibility Gate
          </h1>

          <p className="text-muted-foreground text-lg max-w-3xl leading-relaxed mb-4">
            A pre-integration audit surface for RTOS SDKs entering the PCM^RTOS governance boundary.
            The scanner identifies RTOS target, maps portability blockers to the exact source line,
            scores CMMC 2.0 control coverage, and produces a step-by-step before/after remediation plan
            — so your team knows exactly what changes are required before committing to integration.
          </p>

          {/* Tier callout */}
          <div className="mt-4 mb-2 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl">
            <div className="border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-widest text-primary mb-1">Tier 0 — PCM^RTOS Native</div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                SDKs built on AtomBeam Nucleus or the Guardian Posse PCM^RTOS architecture are
                governance-native by design. They carry CRTA chain bindings, static-allocation
                contracts, and CMMC control coverage as first-class properties — not retrofits.
                Loading the AtomBeam example demonstrates a Tier 0 baseline: what a clean,
                governance-ready SDK looks like in this gate.
              </p>
            </div>
            <div className="border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-widest text-amber-400 mb-1">Tier 1 — External / Third-Party</div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Commercial, open-source, or partner SDKs targeting FreeRTOS, VxWorks, QNX, Zephyr,
                or bare-metal. The scanner surfaces host-OS dependencies, heap usage patterns, missing
                abstraction layers, and control gaps — giving your team a prioritized integration
                workplan before any code merges into the governance boundary.
              </p>
            </div>
          </div>

          <div className="mt-5 border-l-2 border-zinc-600/50 bg-zinc-800/20 pl-4 py-3 max-w-3xl text-sm">
            <p className="text-zinc-300/80 font-semibold mb-1">
              Gate boundary — what this does and does not prove.
            </p>
            <p className="text-muted-foreground text-xs leading-relaxed">
              This is a <strong className="text-foreground">static-signal gate</strong>, not a certification.
              Flagged patterns are integration concerns — a clean scan means the SDK presents no
              obvious portability blockers, not that it is validated against your specific hardware target.
              Formal proof requires the full on-target ladder: compile under the target toolchain →
              RTOS conformance harness → hardware timing/footprint measurement. The AI remediation
              plan is advisory guidance derived from findings — not a guaranteed fix sequence.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href={`${BASE}rtos`}
                className="inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
              >
                On-target validation roadmap →
              </a>
              <a
                href={`${BASE}rtos-compliance`}
                className="inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
              >
                RTOS compliance evidence report →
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
            Files are read in your browser and only recognized source/header/build files are sent
            ({SOURCE_EXT.slice(0, 8).join(", ")} …, Makefile, CMakeLists.txt, Kconfig,
            prj.conf). Limits: {MAX_FILES} files,{" "}
            {(MAX_TOTAL_BYTES / 1000).toFixed(0)} KB total. Nothing is stored.
          </p>

          {/* Tier 0 baseline loader */}
          <div className="mb-5 border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <p className="text-xs font-mono uppercase tracking-widest text-primary">
                  AtomBeam Nucleus SDK — Tier 0 Baseline
                </p>
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest border border-primary/40 bg-primary/10 text-primary px-1.5 py-0.5">
                  PCM^RTOS Native
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                Load the canonical AtomBeam Nucleus C++ SDK ({AB_SDK_FILE_COUNT} files ·{" "}
                {(AB_SDK_TOTAL_BYTES / 1000).toFixed(1)} KB) — a Tier 0, PCM^RTOS-native
                SDK built with CRTA chain bindings and static-allocation contracts as
                first-class properties. This run shows what a governance-ready baseline looks
                like in the gate — use it as a reference before scanning a third-party SDK.
              </p>
            </div>
            <button
              onClick={loadExample}
              disabled={status === "loading"}
              className="shrink-0 rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
              data-testid="button-load-example"
            >
              Load &amp; Analyze
            </button>
          </div>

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
              <div className="max-h-40 overflow-auto font-mono text-xs text-muted-foreground/80 space-y-0.5">
                {files.map((f) => (
                  <div key={f.path} className="truncate">
                    {f.path}{" "}
                    <span className="text-muted-foreground/80">({(f.bytes / 1000).toFixed(1)} KB)</span>
                  </div>
                ))}
              </div>
              {skippedNames.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground/85">
                  Skipped {skippedNames.length} non-source / over-limit file
                  {skippedNames.length === 1 ? "" : "s"}.
                </p>
              )}
            </div>
          )}

          {status === "loading" && (
            <div className="mt-6 flex items-center gap-3 text-sm text-muted-foreground">
              <span className="inline-block h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              Running deterministic scan + RTOS detection + AI advisory plan…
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
            {/* Admin export bar */}
            <div className="rounded border border-primary/30 bg-primary/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-primary mb-0.5">
                    Admin Export — Restricted
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Analysis complete · {result.scan.filesScanned} files · {result.scan.linesScanned} lines scanned
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => downloadMarkdown(result)}
                    className="rounded border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-bold uppercase tracking-wide text-primary transition-colors hover:bg-primary/20"
                    data-testid="button-download-md"
                  >
                    ↓ Markdown (.md)
                  </button>
                  <button
                    onClick={() => downloadJsonReport(result)}
                    className="rounded border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-bold uppercase tracking-wide text-primary transition-colors hover:bg-primary/20"
                    data-testid="button-download-json"
                  >
                    ↓ JSON (machine-readable)
                  </button>
                  <button
                    onClick={() => downloadHtmlReport(result)}
                    className="rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
                    data-testid="button-download-report"
                  >
                    ↓ Professional Report (HTML/PDF)
                  </button>
                </div>
              </div>
            </div>

            <ScanSummary scan={result.scan} disclaimer={result.disclaimer} />

            {result.rtosProfile && <RtosProfilePanel profile={result.rtosProfile} />}

            <FindingsList scan={result.scan} />

            {result.guidance?.positiveFindings && result.guidance.positiveFindings.length > 0 && (
              <DoneWellPanel positiveFindings={result.guidance.positiveFindings} />
            )}

            {result.guidance?.designImprovements && result.guidance.designImprovements.length > 0 && (
              <DesignImprovementsPanel improvements={result.guidance.designImprovements} />
            )}

            {result.cmmcMap && result.cmmcMap.length > 0 && (
              <CmmcPanel
                cmmcMap={result.cmmcMap}
                cmmcGuidance={result.guidance?.cmmcGuidance}
              />
            )}

            {result.requirements && <RequirementsPanel requirements={result.requirements} />}

            {result.regulations && <RegulationsPanel regulations={result.regulations} />}

            {result.pathForward && <PathForwardPanel path={result.pathForward} />}

            <GuidancePanel guidance={result.guidance} note={result.guidanceNote} />

            <div id="verigate-key">
              <VeriGateConnectPanel />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// ── Sub-panels ────────────────────────────────────────────────────────────────

function ScanSummary({ scan, disclaimer }: { scan: ScanResult; disclaimer: string }) {
  return (
    <section data-testid="scan-summary">
      <h2 className="font-serif text-2xl font-bold mb-4">
        <span className="text-primary font-mono text-base mr-3">2</span>
        Deterministic scan
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-border border border-border text-center">
        {[
          { val: scan.filesScanned, label: "Files", cls: "text-foreground" },
          { val: scan.linesScanned, label: "Lines", cls: "text-foreground" },
          { val: scan.bySeverity.blocker, label: "Blockers", cls: "text-red-400" },
          { val: scan.bySeverity.concern, label: "Concerns", cls: "text-amber-400" },
          { val: scan.bySeverity.note, label: "Notes", cls: "text-sky-400" },
        ].map(({ val, label, cls }) => (
          <div key={label} className="bg-background px-4 py-4">
            <div className={`text-2xl font-bold ${cls}`}>{val}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">{label}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm text-muted-foreground">
        {disclaimer}
      </div>
      {scan.findings.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          No flagged patterns in the scanned files. This is{" "}
          <strong className="text-foreground">not</strong> a portability certification — the scan
          is heuristic and cannot see build flags, linker scripts, or runtime behaviour. Proceed to
          on-target validation.
        </p>
      )}
    </section>
  );
}

function RtosProfilePanel({ profile }: { profile: RtosProfile }) {
  const cx = COMPLEXITY_META[profile.portingComplexity];
  return (
    <section data-testid="rtos-profile-panel">
      <h2 className="font-serif text-2xl font-bold mb-4">
        <span className="text-primary font-mono text-base mr-3">3</span>
        RTOS port configuration profile
      </h2>
      <p className="text-sm text-muted-foreground mb-4 max-w-3xl">
        Detected from source patterns — deterministic signal only. Absence of detection does not
        mean no RTOS dependency; custom HALs and build-flag-driven macros are invisible to a source
        scan.
      </p>

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {/* Primary RTOS */}
        <div className="border border-border bg-background/40 p-4">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-2">Primary RTOS detected</p>
          {profile.primaryRtosName ? (
            <p className="text-lg font-bold text-foreground">{profile.primaryRtosName}</p>
          ) : (
            <p className="text-sm text-muted-foreground italic">None detected — bare-metal or custom HAL</p>
          )}
          {profile.detectedNames.length > 1 && (
            <p className="mt-1 text-xs text-muted-foreground">
              Also detected: {profile.detectedNames.slice(1).join(", ")}
            </p>
          )}
        </div>

        {/* Porting complexity */}
        <div className="border border-border bg-background/40 p-4">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-2">Estimated porting effort</p>
          <span className={`inline-flex items-center rounded px-2.5 py-1 text-sm font-bold border ${cx.cls}`}>
            {cx.label}
          </span>
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{cx.desc}</p>
        </div>
      </div>

      {/* MCU hints */}
      {profile.targetHints.length > 0 && (
        <div className="border border-border bg-background/40 p-4 mb-4">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-2">MCU / architecture hints</p>
          <div className="flex flex-wrap gap-2">
            {profile.targetHints.map((h) => (
              <span key={h} className="font-mono text-xs rounded border border-primary/30 bg-primary/5 px-2 py-1 text-primary/90">
                {h}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Config files */}
      {profile.configFiles.length > 0 && (
        <div className="border border-border bg-background/40 p-4 mb-4">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-2">
            Port configuration files detected ({profile.configFiles.length})
          </p>
          <ul className="text-sm text-muted-foreground space-y-1">
            {profile.configFiles.map((f, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary/60 shrink-0" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Profile notes */}
      {profile.notes.length > 0 && (
        <div className="flex flex-col gap-2">
          {profile.notes.map((note, i) => (
            <div key={i} className="border-l-2 border-primary/40 bg-primary/5 pl-4 py-2 text-sm text-muted-foreground">
              {note}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FindingsList({ scan }: { scan: ScanResult }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  if (scan.findings.length === 0) return null;

  const sorted = [...scan.findings].sort(
    (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
  );

  function toggle(i: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  return (
    <section data-testid="findings-list">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">4</span>
        Findings — parsed to code level
        {scan.truncated && (
          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
            (capped — large SDK)
          </span>
        )}
      </h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl">
        {scan.findings.length} pattern{scan.findings.length === 1 ? "" : "s"} flagged across{" "}
        {scan.filesScanned} file{scan.filesScanned === 1 ? "" : "s"}. Blockers first, then
        concerns, then notes. Click any finding to expand the fix guidance.
      </p>
      <div className="flex flex-col gap-2">
        {sorted.map((f, i) => {
          const m = SEV_META[f.severity];
          const open = expanded.has(i);
          return (
            <div
              key={`${f.file}-${f.line}-${i}`}
              className={`border border-l-4 ${m.border} border-border bg-background/40`}
              data-testid={`finding-${i}`}
            >
              {/* Header row — always visible */}
              <button
                className="w-full text-left p-4 flex flex-wrap items-start justify-between gap-2"
                onClick={() => toggle(i)}
                aria-expanded={open}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-bold text-foreground">{f.label}</span>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest ${m.cls}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                      {m.label}
                    </span>
                    {(f as any).isAbsence && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest bg-amber-950/60 text-amber-300 border border-amber-700/40">
                        ↯ requirement missing
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground/88">
                    {(f as any).isAbsence ? (
                      <span className="text-amber-400/70">SDK-wide — pattern not found in any file</span>
                    ) : (
                      <>{f.file}:{f.line}</>
                    )}
                  </div>
                  {!(f as any).isAbsence && (
                    <pre className="mt-2 overflow-x-auto rounded bg-card/60 border border-border/60 px-3 py-2 font-mono text-xs text-foreground/90 whitespace-pre-wrap break-all">
                      {f.snippet}
                    </pre>
                  )}
                </div>
                <span className="text-xs text-muted-foreground/85 shrink-0 mt-1">
                  {open ? "▲ collapse" : "▼ details"}
                </span>
              </button>

              {/* Expanded body */}
              {open && (
                <div className="px-4 pb-4 flex flex-col gap-4 border-t border-border/40 pt-4">
                  {/* Why */}
                  <div>
                    <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/85 mb-1">Why this is flagged</p>
                    <p className="text-sm text-muted-foreground leading-relaxed">{f.why}</p>
                  </div>
                  {/* How to fix */}
                  <div>
                    <p className="font-mono text-xs uppercase tracking-widest text-primary/92 mb-1">How to fix</p>
                    <p className="text-sm text-foreground/90 leading-relaxed">{f.fix}</p>
                  </div>
                  {/* Category + patent tags */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs rounded border border-border bg-card/60 px-2 py-0.5 text-muted-foreground">
                      category: {f.category}
                    </span>
                    {(f as any).patents?.map((p: string) => (
                      <a
                        key={p}
                        href={`https://patents.google.com/patent/${p}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary/80 hover:bg-primary/20 transition-colors"
                      >
                        {p}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DoneWellPanel({ positiveFindings }: { positiveFindings: string[] }) {
  return (
    <section data-testid="done-well-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">5</span>
        What&apos;s done correctly
      </h2>
      <p className="text-xs text-muted-foreground mb-4 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-xs text-emerald-300/80 mr-1.5">
          AI advisory · grounded in scan data
        </span>
        These are areas the scan data supports as already RTOS-friendly or clean. Positive
        signals only — the scan cannot confirm correctness of areas it did not check.
      </p>
      <div className="flex flex-col gap-2">
        {positiveFindings.map((finding, i) => (
          <div
            key={i}
            className="border border-l-4 border-l-emerald-500/60 border-border bg-background/40 px-4 py-3 flex items-start gap-3"
          >
            <span className="mt-1 text-emerald-400 text-sm shrink-0">✓</span>
            <p className="text-sm text-muted-foreground leading-relaxed">{finding}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function DesignImprovementsPanel({ improvements }: { improvements: DesignImprovement[] }) {
  return (
    <section data-testid="design-improvements-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">6</span>
        Design-level improvements
      </h2>
      <p className="text-xs text-muted-foreground mb-4 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-xs text-amber-300/80 mr-1.5">
          AI advisory · architectural
        </span>
        These are not line-level fixes but design-pattern changes that address the root causes of
        multiple findings simultaneously.
      </p>
      <div className="flex flex-col gap-3">
        {improvements.map((imp, i) => (
          <div key={i} className="border border-border bg-background/40 p-5">
            <p className="font-bold text-foreground mb-2">{imp.title}</p>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-red-400/70 mb-1">Problem</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{imp.problem}</p>
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-primary/92 mb-1">Recommendation</p>
                <p className="text-sm text-foreground/90 leading-relaxed">{imp.recommendation}</p>
              </div>
            </div>
            {imp.cmmcBenefit && (
              <div className="mt-3 pt-3 border-t border-border/40">
                <p className="font-mono text-xs uppercase tracking-widest text-sky-400/70 mb-1">CMMC benefit</p>
                <p className="text-sm text-muted-foreground">{imp.cmmcBenefit}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function CmmcPanel({
  cmmcMap,
  cmmcGuidance,
}: {
  cmmcMap: CmmcControl[];
  cmmcGuidance?: string;
}) {
  const triggered = cmmcMap.filter((c) => c.flagged > 0).sort((a, b) => b.flagged - a.flagged);
  const clean = cmmcMap.filter((c) => c.flagged === 0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section data-testid="cmmc-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">7</span>
        CMMC 2.0 / NIST SP 800-171r2 control impact map
      </h2>
      <p className="text-sm text-muted-foreground mb-2 max-w-3xl">
        Maps the scan findings to specific 800-171r2 controls. This is signal toward those
        controls — not a compliance assessment. Which controls are binding depends on your
        program and customer requirements.
      </p>

      {cmmcGuidance && (
        <div className="mb-5 border-l-2 border-sky-500/50 bg-sky-500/5 pl-4 py-3 max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-widest text-sky-300/80 mb-1">
            AI advisory · CMMC posture guidance
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">{cmmcGuidance}</p>
        </div>
      )}

      {triggered.length > 0 && (
        <>
          <p className="font-mono text-xs uppercase tracking-widest text-amber-300/80 mb-3">
            Controls with signal from findings ({triggered.length})
          </p>
          <div className="flex flex-col gap-2 mb-6">
            {triggered.map((ctrl) => {
              const open = expanded.has(ctrl.id);
              return (
                <div
                  key={ctrl.id}
                  className="border border-l-4 border-l-amber-500/50 border-border bg-background/40"
                  data-testid={`cmmc-ctrl-${ctrl.id}`}
                >
                  <button
                    className="w-full text-left p-4 flex flex-wrap items-start justify-between gap-2"
                    onClick={() => toggle(ctrl.id)}
                    aria-expanded={open}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-bold text-primary">{ctrl.cmmc}</span>
                        <span className="text-xs text-muted-foreground">{ctrl.familyName}</span>
                        <span className="shrink-0 inline-flex items-center rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest border border-amber-500/40 bg-amber-500/10 text-amber-300">
                          {ctrl.flagged} finding{ctrl.flagged === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="font-bold text-foreground">{ctrl.title}</p>
                    </div>
                    <span className="text-xs text-muted-foreground/85 shrink-0 mt-1">
                      {open ? "▲" : "▼"}
                    </span>
                  </button>
                  {open && (
                    <div className="px-4 pb-4 border-t border-border/40 pt-4 grid md:grid-cols-2 gap-4">
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/85 mb-1">Control description</p>
                        <p className="text-sm text-muted-foreground leading-relaxed">{ctrl.description}</p>
                        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/85 mt-3 mb-1">Why it matters for RTOS</p>
                        <p className="text-sm text-muted-foreground leading-relaxed">{ctrl.rtosRelevance}</p>
                      </div>
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-primary/92 mb-1">Improvement action</p>
                        <p className="text-sm text-foreground/90 leading-relaxed">{ctrl.improvement}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {ctrl.scanCategories.map((c) => (
                            <span key={c} className="font-mono text-xs rounded border border-border bg-card/60 px-2 py-0.5 text-muted-foreground">
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {clean.length > 0 && (
        <>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-300/80 mb-3">
            Controls with no signal from findings ({clean.length})
          </p>
          <div className="grid md:grid-cols-2 gap-2">
            {clean.map((ctrl) => (
              <div
                key={ctrl.id}
                className="border border-l-4 border-l-emerald-500/40 border-border bg-background/40 px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-400">{ctrl.cmmc}</span>
                  <span className="text-xs text-muted-foreground">{ctrl.title}</span>
                </div>
                <p className="text-xs text-muted-foreground/85 mt-1">
                  No findings in related scan categories.
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function GuidancePanel({ guidance, note }: { guidance: Guidance | null; note: string }) {
  return (
    <section data-testid="guidance-panel">
      <h2 className="font-serif text-2xl font-bold mb-2">
        <span className="text-primary font-mono text-base mr-3">9</span>
        Advisory remediation plan — step-by-step with code fixes
      </h2>
      <p className="text-xs text-muted-foreground mb-5 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-xs text-amber-300/80 mr-1.5">
          AI-generated · advisory
        </span>
        {note}
      </p>

      {!guidance && (
        <div className="border border-border bg-background/40 p-5 text-sm text-muted-foreground">
          No advisory plan was generated. The deterministic scan above stands on its own.
        </div>
      )}

      {guidance && (
        <div className="flex flex-col gap-6">
          {guidance.overview && (
            <p className="text-muted-foreground leading-relaxed max-w-3xl">{guidance.overview}</p>
          )}

          {/* Remediation steps with before/after code */}
          {Array.isArray(guidance.steps) && guidance.steps.length > 0 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-3">
                Prioritized remediation steps (blockers first)
              </p>
              <ol className="flex flex-col gap-3">
                {guidance.steps.map((s, i) => (
                  <li
                    key={i}
                    className="border border-border bg-background/40 p-5"
                    data-testid={`guidance-step-${i}`}
                  >
                    <div className="flex gap-4">
                      <div className="font-mono text-sm text-muted-foreground/85 pt-0.5 shrink-0">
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
                            <span className="font-mono uppercase tracking-widest text-xs text-primary/80 mr-1.5">
                              Action
                            </span>
                            {s.action}
                          </p>
                        )}

                        {/* Before / after code blocks */}
                        {(s.beforeCode || s.afterCode) && (
                          <div className="mt-3 grid md:grid-cols-2 gap-3">
                            {s.beforeCode && (
                              <div>
                                <p className="font-mono text-xs uppercase tracking-widest text-red-400/70 mb-1">
                                  ✗ Problematic code
                                </p>
                                <pre className="overflow-x-auto rounded bg-red-950/40 border border-red-500/20 px-3 py-2.5 font-mono text-xs text-red-200/90 whitespace-pre-wrap">
                                  {s.beforeCode}
                                </pre>
                              </div>
                            )}
                            {s.afterCode && (
                              <div>
                                <p className="font-mono text-xs uppercase tracking-widest text-emerald-400/70 mb-1">
                                  ✓ RTOS-safe replacement
                                </p>
                                <pre className="overflow-x-auto rounded bg-emerald-950/40 border border-emerald-500/20 px-3 py-2.5 font-mono text-xs text-emerald-200/90 whitespace-pre-wrap">
                                  {s.afterCode}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}

                        {Array.isArray(s.addresses) && s.addresses.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {s.addresses.map((a) => (
                              <span
                                key={a}
                                className="font-mono text-xs rounded border border-border bg-card/60 px-2 py-0.5 text-muted-foreground"
                              >
                                {a}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* RTOS port notes */}
          {guidance.rtosPortNotes && (
            <div className="border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl">
              <p className="font-mono uppercase tracking-widest text-xs text-foreground/90 mb-1">
                RTOS port configuration notes
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {guidance.rtosPortNotes}
              </p>
            </div>
          )}

          {/* Validation gate */}
          {guidance.validationGate && (
            <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl">
              <p className="font-mono uppercase tracking-widest text-xs text-foreground/90 mb-1">
                Validation gate before any compatibility claim
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {guidance.validationGate}
              </p>
            </div>
          )}

          {/* Caveats */}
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
        <span className="text-primary font-mono text-base mr-3">8a</span>
        Requirements coverage — Statement of Work
      </h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl leading-relaxed">
        {requirements.intro}
      </p>
      <div className="flex flex-col gap-2">
        {requirements.deliverables.map((d) => {
          const m = COVERAGE_META[d.coverage];
          return (
            <div key={d.id} className="border border-border bg-background/40 p-4" data-testid={`deliverable-${d.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-foreground">{d.title}</span>
                  <span className="ml-2 text-sm text-muted-foreground">({d.plainTitle})</span>
                </div>
                <span className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-mono uppercase tracking-widest ${m.cls}`}>
                  {m.label}
                  {d.flagged > 0 && <span className="opacity-80">· {d.flagged} flagged</span>}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{d.meaning}</p>
              <p className="mt-1.5 text-sm text-foreground/93 leading-relaxed">
                <span className="font-mono uppercase tracking-widest text-xs text-primary/80 mr-1.5">This scan</span>
                {d.coverageNote}
              </p>
              <p className="mt-1.5 font-mono text-xs uppercase tracking-widest text-muted-foreground/80">{d.sowBasis}</p>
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
        <span className="text-primary font-mono text-base mr-3">8b</span>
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
              <p className="text-xs text-muted-foreground/80 mb-3 max-w-3xl">{fam.blurb}</p>
              <div className="grid md:grid-cols-2 gap-2">
                {items.map((r) => (
                  <div key={r.id} className="border border-border bg-background/40 p-4" data-testid={`reg-${r.id}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-foreground">{r.short}</span>
                      {r.flagged > 0 && (
                        <span className="shrink-0 inline-flex items-center rounded px-2 py-0.5 text-xs font-mono uppercase tracking-widest border border-amber-500/40 bg-amber-500/10 text-amber-300">
                          {r.flagged} touches
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground/80">{r.full}</p>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      <span className="font-mono uppercase tracking-widest text-xs text-primary/80 mr-1.5">Applies</span>
                      {r.appliesTo}
                    </p>
                    <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{r.note}</p>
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
        <span className="text-primary font-mono text-base mr-3">8c</span>
        Your path forward
      </h2>
      <p className="text-xs text-muted-foreground mb-4 max-w-3xl">
        <span className="font-mono uppercase tracking-widest text-xs text-sky-300/80 mr-1.5">
          Plain language
        </span>
        {path.note}
      </p>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl leading-relaxed">{path.summary}</p>

      <div className="flex flex-wrap gap-2 mb-6">
        {path.bySeverity.map((s) => {
          const m = SEV_META[s.severity];
          return (
            <div key={s.severity} className={`flex items-start gap-2 rounded border px-3 py-2 text-sm max-w-xs ${m.cls}`}>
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
          <li key={s.n} className="border border-border bg-background/40 p-5 flex gap-4" data-testid={`path-step-${s.n}`}>
            <div className="font-mono text-sm text-primary/92 pt-0.5">{String(s.n).padStart(2, "0")}</div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-foreground">{s.title}</div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 border-l-2 border-primary/50 bg-primary/5 pl-4 py-3 max-w-3xl">
        <p className="text-sm text-foreground/90 leading-relaxed font-semibold">{path.bottomLine}</p>
      </div>
    </section>
  );
}

// ── Export functions ──────────────────────────────────────────────────────────

function downloadJsonReport(result: ApiResponse) {
  const json = JSON.stringify(result, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `rtos-sdk-result-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadMarkdown(result: ApiResponse) {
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

function downloadHtmlReport(result: ApiResponse) {
  const html = buildHtmlReport(result);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (win) {
    win.addEventListener("load", () => {
      setTimeout(() => {
        win.print();
        URL.revokeObjectURL(url);
      }, 600);
    });
  }
}

// ── HTML report builder ───────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtmlReport(result: ApiResponse): string {
  const { scan, rtosProfile, cmmcMap, guidance, requirements, regulations, pathForward } = result;
  const now = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const stamp = new Date().toISOString().slice(0, 10);

  const triggered = (cmmcMap ?? []).filter((c) => c.flagged > 0).sort((a, b) => b.flagged - a.flagged);
  const sortedFindings = [...scan.findings].sort(
    (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
  );

  const sevBg: Record<Severity, string> = {
    blocker: "#3b0000",
    concern: "#2d1a00",
    note: "#001a2d",
  };
  const sevBorder: Record<Severity, string> = {
    blocker: "#ef4444",
    concern: "#f59e0b",
    note: "#38bdf8",
  };
  const sevText: Record<Severity, string> = {
    blocker: "#fca5a5",
    concern: "#fcd34d",
    note: "#7dd3fc",
  };

  function findingRows() {
    if (sortedFindings.length === 0) {
      return `<p style="color:#94a3b8">No flagged patterns. Proceed to on-target validation.</p>`;
    }
    return sortedFindings.map((f) => `
      <div style="margin:8px 0;border-left:3px solid ${sevBorder[f.severity]};background:${sevBg[f.severity]};padding:12px 16px;border-radius:2px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
          <strong style="color:#f1f5f9;font-size:13px">${esc(f.label)}</strong>
          <span style="font-size:10px;font-family:monospace;text-transform:uppercase;letter-spacing:0.1em;padding:2px 8px;border-radius:3px;background:${sevBg[f.severity]};color:${sevText[f.severity]};border:1px solid ${sevBorder[f.severity]}">${esc(SEV_META[f.severity].label)}</span>
        </div>
        <div style="font-family:monospace;font-size:11px;color:#64748b;margin:4px 0">${esc(f.file)}:${f.line}</div>
        <pre style="background:#0f172a;border:1px solid #1e293b;padding:8px 12px;font-family:monospace;font-size:11px;color:#cbd5e1;border-radius:3px;overflow-x:auto;white-space:pre-wrap;word-break:break-all;margin:8px 0">${esc(f.snippet)}</pre>
        <div style="font-size:12px;color:#94a3b8;margin:4px 0"><strong style="color:#cbd5e1">Why:</strong> ${esc(f.why)}</div>
        <div style="font-size:12px;margin:4px 0"><strong style="color:#00c8a0">Fix:</strong> <span style="color:#e2e8f0">${esc(f.fix)}</span></div>
      </div>`).join("");
  }

  function stepRows() {
    if (!guidance?.steps?.length) return `<p style="color:#94a3b8">No AI steps generated.</p>`;
    return (guidance.steps ?? []).map((s) => `
      <div style="margin:8px 0;background:#0f172a;border:1px solid #1e293b;padding:16px;border-radius:3px">
        <div style="display:flex;gap:12px;align-items:flex-start">
          <span style="font-family:monospace;font-size:12px;color:#00c8a0;min-width:28px;font-weight:bold">${String(s.order).padStart(2, "0")}</span>
          <div style="flex:1">
            <strong style="color:#f1f5f9;font-size:13px">${esc(s.title)}</strong>
            ${s.rationale ? `<p style="color:#94a3b8;font-size:12px;margin:6px 0">${esc(s.rationale)}</p>` : ""}
            ${s.action ? `<p style="color:#e2e8f0;font-size:12px;margin:6px 0"><strong style="color:#00c8a0;font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em">Action: </strong>${esc(s.action)}</p>` : ""}
            ${s.beforeCode || s.afterCode ? `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px">
              ${s.beforeCode ? `<div>
                <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#f87171;margin-bottom:4px">✗ Problematic code</div>
                <pre style="background:#2d0000;border:1px solid #7f1d1d;padding:8px 10px;font-family:monospace;font-size:11px;color:#fca5a5;border-radius:3px;overflow-x:auto;white-space:pre-wrap;margin:0">${esc(s.beforeCode)}</pre>
              </div>` : ""}
              ${s.afterCode ? `<div>
                <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#4ade80;margin-bottom:4px">✓ RTOS-safe replacement</div>
                <pre style="background:#002d1a;border:1px solid #14532d;padding:8px 10px;font-family:monospace;font-size:11px;color:#86efac;border-radius:3px;overflow-x:auto;white-space:pre-wrap;margin:0">${esc(s.afterCode)}</pre>
              </div>` : ""}
            </div>` : ""}
          </div>
        </div>
      </div>`).join("");
  }

  function cmmcRows() {
    if (!triggered.length) return `<p style="color:#94a3b8">No CMMC controls touched by findings.</p>`;
    return triggered.map((ctrl) => `
      <tr style="border-bottom:1px solid #1e293b">
        <td style="padding:10px 12px;font-family:monospace;font-size:12px;color:#00c8a0;white-space:nowrap;font-weight:bold">${esc(ctrl.cmmc)}</td>
        <td style="padding:10px 12px;color:#94a3b8;font-size:11px">${esc(ctrl.familyName)}</td>
        <td style="padding:10px 12px;color:#f1f5f9;font-size:12px;font-weight:600">${esc(ctrl.title)}</td>
        <td style="padding:10px 12px;text-align:center">
          <span style="background:#422006;color:#fcd34d;border:1px solid #92400e;padding:2px 8px;border-radius:3px;font-family:monospace;font-size:11px">${ctrl.flagged}</span>
        </td>
        <td style="padding:10px 12px;color:#94a3b8;font-size:11px">${esc(ctrl.improvement.slice(0, 120))}${ctrl.improvement.length > 120 ? "…" : ""}</td>
      </tr>`).join("");
  }

  const rtosDetectedStr = rtosProfile?.primaryRtosName ?? "None detected";
  const complexityMeta = rtosProfile ? COMPLEXITY_META[rtosProfile.portingComplexity] : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RTOS SDK Compatibility Report — ${stamp}</title>
<style>
  @page { margin: 20mm 18mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Arial, sans-serif; background: #020609; color: #cbd5e1; margin: 0; padding: 0; font-size: 13px; line-height: 1.6; }
  @media print {
    body { background: #fff; color: #111; }
    .no-print { display: none !important; }
    pre { background: #f8f8f8 !important; color: #111 !important; border-color: #ddd !important; }
    .page-break { page-break-before: always; }
    a { color: inherit; text-decoration: none; }
  }
  .container { max-width: 900px; margin: 0 auto; padding: 32px 24px; }
  h1 { font-size: 28px; font-weight: 800; color: #f1f5f9; margin: 0 0 4px; }
  h2 { font-size: 18px; font-weight: 700; color: #f1f5f9; margin: 32px 0 12px; padding-bottom: 8px; border-bottom: 1px solid #1e293b; }
  h3 { font-size: 14px; font-weight: 700; color: #e2e8f0; margin: 16px 0 8px; }
  p { margin: 0 0 8px; }
  pre { background: #0f172a; border: 1px solid #1e293b; padding: 10px 14px; font-size: 11px; border-radius: 3px; overflow-x: auto; white-space: pre-wrap; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th { text-align: left; padding: 8px 12px; font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; background: #0f172a; border-bottom: 1px solid #1e293b; }
  td { vertical-align: top; }
  .badge { display: inline-block; font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; padding: 2px 8px; border-radius: 3px; font-weight: 700; }
  .header-bar { background: linear-gradient(135deg,#0a1628,#0d1f35); border-bottom: 2px solid #00c8a0; padding: 28px 24px; }
  .header-meta { font-family: monospace; font-size: 11px; color: #64748b; margin-top: 8px; }
  .stat-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 1px; background: #1e293b; border: 1px solid #1e293b; margin: 16px 0; }
  .stat-cell { background: #0a0f1a; padding: 16px; text-align: center; }
  .stat-val { font-size: 24px; font-weight: 800; }
  .stat-label { font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin-top: 4px; }
  .disclaimer { border-left: 3px solid #f59e0b; background: #1a1000; padding: 12px 16px; color: #94a3b8; font-size: 12px; margin: 12px 0; border-radius: 0 3px 3px 0; }
  .positive-item { border-left: 3px solid #22c55e; background: #001a0d; padding: 10px 14px; margin: 6px 0; border-radius: 0 3px 3px 0; color: #86efac; font-size: 12px; }
  .profile-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0; }
  .profile-card { background: #0f172a; border: 1px solid #1e293b; padding: 14px; border-radius: 3px; }
  .card-label { font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #475569; margin-bottom: 6px; }
  .footer { margin-top: 48px; padding-top: 24px; border-top: 1px solid #1e293b; font-size: 11px; color: #475569; text-align: center; }
  .print-btn { position: fixed; bottom: 24px; right: 24px; background: #00c8a0; color: #000; border: none; padding: 12px 24px; font-weight: 800; font-size: 13px; border-radius: 4px; cursor: pointer; letter-spacing: 0.05em; }
</style>
</head>
<body>

<button class="no-print print-btn" onclick="window.print()">Print / Save as PDF</button>

<div class="header-bar">
  <div style="font-family:monospace;font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#00c8a0;margin-bottom:8px">
    Guardian Posse™ — SDK Validator
  </div>
  <h1>RTOS SDK Compatibility Report</h1>
  <div class="header-meta">
    Generated: ${now} &nbsp;·&nbsp; Files: ${scan.filesScanned} &nbsp;·&nbsp; Lines: ${scan.linesScanned}
    &nbsp;·&nbsp; RTOS: ${esc(rtosDetectedStr)}
    ${rtosProfile ? `&nbsp;·&nbsp; Porting effort: ${esc(complexityMeta?.label ?? "unknown")}` : ""}
  </div>
</div>

<div class="container">

<div class="disclaimer">
  <strong style="color:#fcd34d">What this is — and what it is not.</strong>
  This is a signal scan, not a proof. Flagged patterns are concerns to review; a clean result is <strong>not</strong> a
  certification. Real proof is the on-target validation ladder (compile under the target toolchain → RTOS conformance
  suite → hardware timing/footprint). The AI advisory plan is guidance derived from the findings, not a certification.
</div>

<!-- SCAN SUMMARY -->
<h2>1. Scan summary</h2>
<div class="stat-grid">
  <div class="stat-cell"><div class="stat-val" style="color:#f1f5f9">${scan.filesScanned}</div><div class="stat-label">Files</div></div>
  <div class="stat-cell"><div class="stat-val" style="color:#f1f5f9">${scan.linesScanned}</div><div class="stat-label">Lines</div></div>
  <div class="stat-cell"><div class="stat-val" style="color:#ef4444">${scan.bySeverity.blocker}</div><div class="stat-label">Blockers</div></div>
  <div class="stat-cell"><div class="stat-val" style="color:#f59e0b">${scan.bySeverity.concern}</div><div class="stat-label">Concerns</div></div>
  <div class="stat-cell"><div class="stat-val" style="color:#38bdf8">${scan.bySeverity.note}</div><div class="stat-label">Notes</div></div>
</div>

${rtosProfile ? `
<!-- RTOS PORT PROFILE -->
<h2>2. RTOS port configuration profile</h2>
<div class="profile-grid">
  <div class="profile-card">
    <div class="card-label">Primary RTOS detected</div>
    <strong style="color:#f1f5f9;font-size:15px">${esc(rtosProfile.primaryRtosName ?? "None")}</strong>
    ${rtosProfile.detectedNames.length > 1 ? `<p style="color:#64748b;font-size:11px;margin-top:4px">Also: ${esc(rtosProfile.detectedNames.slice(1).join(", "))}</p>` : ""}
  </div>
  <div class="profile-card">
    <div class="card-label">Estimated porting effort</div>
    <strong style="font-size:14px;color:${rtosProfile.portingComplexity === "low" ? "#4ade80" : rtosProfile.portingComplexity === "high" ? "#f87171" : "#fcd34d"}">${esc(COMPLEXITY_META[rtosProfile.portingComplexity].label)}</strong>
    <p style="color:#64748b;font-size:11px;margin-top:4px">${esc(COMPLEXITY_META[rtosProfile.portingComplexity].desc)}</p>
  </div>
</div>
${rtosProfile.targetHints.length > 0 ? `<p style="font-size:12px;color:#94a3b8"><strong style="color:#e2e8f0">MCU/Architecture hints:</strong> ${esc(rtosProfile.targetHints.join(", "))}</p>` : ""}
${rtosProfile.configFiles.length > 0 ? `<p style="font-size:12px;color:#94a3b8"><strong style="color:#e2e8f0">Port config files (${rtosProfile.configFiles.length}):</strong> ${esc(rtosProfile.configFiles.join("; "))}</p>` : ""}
${rtosProfile.notes.map((n) => `<div class="disclaimer" style="border-color:#00c8a0;background:#001a12">${esc(n)}</div>`).join("")}
` : ""}

<!-- FINDINGS -->
<div class="page-break"></div>
<h2>3. Findings — parsed to code level (${sortedFindings.length})</h2>
${findingRows()}

${guidance?.positiveFindings?.length ? `
<!-- DONE CORRECTLY -->
<h2>4. What's done correctly</h2>
<p style="font-size:12px;color:#64748b;margin-bottom:8px">Areas the scan data supports as already RTOS-friendly or clean. Advisory only — grounded in scan data.</p>
${guidance.positiveFindings.map((p) => `<div class="positive-item">✓ ${esc(p)}</div>`).join("")}
` : ""}

${guidance?.designImprovements?.length ? `
<!-- DESIGN IMPROVEMENTS -->
<h2>5. Design-level improvements</h2>
<p style="font-size:12px;color:#64748b;margin-bottom:12px">Architectural changes that address root causes across multiple findings.</p>
${(guidance.designImprovements ?? []).map((imp) => `
<div style="background:#0f172a;border:1px solid #1e293b;padding:16px;margin:8px 0;border-radius:3px">
  <strong style="color:#f1f5f9;font-size:13px">${esc(imp.title)}</strong>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:10px">
    <div>
      <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#f87171;margin-bottom:4px">Problem</div>
      <p style="color:#94a3b8;font-size:12px">${esc(imp.problem)}</p>
    </div>
    <div>
      <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#00c8a0;margin-bottom:4px">Recommendation</div>
      <p style="color:#e2e8f0;font-size:12px">${esc(imp.recommendation)}</p>
    </div>
  </div>
  ${imp.cmmcBenefit ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #1e293b"><span style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#38bdf8">CMMC benefit: </span><span style="color:#94a3b8;font-size:12px">${esc(imp.cmmcBenefit)}</span></div>` : ""}
</div>`).join("")}
` : ""}

${triggered.length > 0 ? `
<!-- CMMC CONTROL MAP -->
<div class="page-break"></div>
<h2>6. CMMC 2.0 / NIST SP 800-171r2 control impact map</h2>
<p style="font-size:12px;color:#64748b;margin-bottom:8px">Signal toward controls from scan findings — not a compliance assessment. Binding controls depend on your program and customer requirements.</p>
${guidance?.cmmcGuidance ? `<div class="disclaimer" style="border-color:#38bdf8;background:#001020">${esc(guidance.cmmcGuidance)}</div>` : ""}
<table>
  <thead><tr>
    <th>Control</th><th>Family</th><th>Title</th><th style="text-align:center">Findings</th><th>Improvement action</th>
  </tr></thead>
  <tbody>${cmmcRows()}</tbody>
</table>
` : ""}

<!-- ADVISORY REMEDIATION PLAN -->
<div class="page-break"></div>
<h2>7. Advisory remediation plan — step-by-step</h2>
<p style="font-size:12px;color:#f59e0b;margin-bottom:8px">AI-generated · advisory only · not a certification · validate on-target.</p>
${guidance?.overview ? `<p style="color:#94a3b8;font-size:13px;margin-bottom:16px">${esc(guidance.overview)}</p>` : ""}
${stepRows()}

${guidance?.rtosPortNotes ? `
<div style="border-left:3px solid #00c8a0;background:#001812;padding:12px 16px;margin:16px 0;border-radius:0 3px 3px 0">
  <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#00c8a0;margin-bottom:4px">RTOS port configuration notes</div>
  <p style="color:#94a3b8;font-size:12px">${esc(guidance.rtosPortNotes)}</p>
</div>` : ""}

${guidance?.validationGate ? `
<div style="border-left:3px solid #f59e0b;background:#1a1000;padding:12px 16px;margin:16px 0;border-radius:0 3px 3px 0">
  <div style="font-family:monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:#f59e0b;margin-bottom:4px">Validation gate before any compatibility claim</div>
  <p style="color:#94a3b8;font-size:12px">${esc(guidance.validationGate)}</p>
</div>` : ""}

${requirements ? `
<!-- SOW REQUIREMENTS -->
<div class="page-break"></div>
<h2>8. Requirements coverage — Statement of Work</h2>
<p style="font-size:12px;color:#64748b;margin-bottom:12px">${esc(requirements.intro)}</p>
<table>
  <thead><tr><th>Deliverable</th><th>Coverage</th><th>Scan note</th></tr></thead>
  <tbody>
    ${requirements.deliverables.map((d) => `
    <tr style="border-bottom:1px solid #1e293b">
      <td style="padding:10px 12px"><strong style="color:#f1f5f9;font-size:12px">${esc(d.title)}</strong><br><span style="color:#64748b;font-size:11px">${esc(d.plainTitle)}</span></td>
      <td style="padding:10px 12px;white-space:nowrap"><span class="badge" style="background:${d.coverage === "none" ? "#1e2030" : d.coverage === "signal" ? "#2d1a00" : "#001a2d"};color:${d.coverage === "none" ? "#94a3b8" : d.coverage === "signal" ? "#fcd34d" : "#7dd3fc"}">${esc(COVERAGE_META[d.coverage].label)}</span>${d.flagged > 0 ? `<br><span style="font-size:10px;color:#64748b">${d.flagged} flagged</span>` : ""}</td>
      <td style="padding:10px 12px;font-size:11px;color:#64748b">${esc(d.coverageNote)}</td>
    </tr>`).join("")}
  </tbody>
</table>` : ""}

<!-- FOOTER -->
<div class="footer">
  <p>This report is a signal scan and a planning aid. It is not a certification and not on-target validation.</p>
  <p>No RTOS-readiness claim should be made until the on-target ladder (build → conformance suite → hardware timing/footprint) is complete.</p>
  <p style="margin-top:8px">Guardian Posse™ &nbsp;·&nbsp; Generated ${now}</p>
</div>

</div><!-- .container -->
</body>
</html>`;
}

// ── Markdown report builder (unchanged + enhanced) ────────────────────────────

function buildReportMarkdown(result: ApiResponse): string {
  const { scan, rtosProfile, cmmcMap, requirements, regulations, pathForward, guidance } = result;
  const L: string[] = [];
  const now = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";

  L.push("# SDK → RTOS Compatibility Report");
  L.push("");
  L.push("Guardian Posse™ — SDK Validator");
  L.push(`Generated: ${now}`);
  L.push("");
  L.push("> **What this is — and what it is not.** This is a *signal scan*, not a proof.");
  L.push("> Flagged patterns are concerns to review; a clean result is **not** a certification.");
  L.push("> Real proof is the on-target validation ladder — compile → RTOS conformance suite →");
  L.push("> hardware timing/footprint. The AI advisory plan is guidance only, not a certification.");
  L.push("");

  L.push("## 1. Scan summary");
  L.push(`- Files: ${scan.filesScanned}  Lines: ${scan.linesScanned}`);
  L.push(`- Blockers: ${scan.bySeverity.blocker}  Concerns: ${scan.bySeverity.concern}  Notes: ${scan.bySeverity.note}`);
  if (scan.truncated) L.push("- Output capped (large SDK).");
  L.push(`> ${result.disclaimer}`);
  L.push("");

  if (rtosProfile) {
    L.push("## 2. RTOS port configuration profile");
    L.push(`- Primary RTOS detected: **${rtosProfile.primaryRtosName ?? "None"}**`);
    L.push(`- Estimated porting effort: **${COMPLEXITY_META[rtosProfile.portingComplexity].label}**`);
    if (rtosProfile.targetHints.length > 0) L.push(`- MCU/Architecture hints: ${rtosProfile.targetHints.join(", ")}`);
    if (rtosProfile.configFiles.length > 0) L.push(`- Port config files (${rtosProfile.configFiles.length}): ${rtosProfile.configFiles.join("; ")}`);
    for (const n of rtosProfile.notes) L.push(`> ${n}`);
    L.push("");
  }

  L.push("## 3. Findings — parsed to code level");
  if (scan.findings.length === 0) {
    L.push("No flagged patterns. Proceed to on-target validation.");
  } else {
    const sorted = [...scan.findings].sort(
      (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
    );
    for (const f of sorted) {
      L.push(`### [${SEV_META[f.severity].label}] ${f.label}`);
      L.push(`- Location: \`${f.file}:${f.line}\``);
      L.push(`- Code snippet:`);
      L.push("```c");
      L.push(f.snippet);
      L.push("```");
      L.push(`- **Why:** ${f.why}`);
      L.push(`- **Fix:** ${f.fix}`);
      L.push(`- Category: \`${f.category}\``);
      L.push("");
    }
  }

  if (guidance?.positiveFindings?.length) {
    L.push("## 4. What's done correctly");
    L.push("*(Advisory — grounded in scan data)*");
    for (const p of guidance.positiveFindings) L.push(`- ✓ ${p}`);
    L.push("");
  }

  if (guidance?.designImprovements?.length) {
    L.push("## 5. Design-level improvements");
    for (const imp of guidance.designImprovements) {
      L.push(`### ${imp.title}`);
      L.push(`**Problem:** ${imp.problem}`);
      L.push(`**Recommendation:** ${imp.recommendation}`);
      if (imp.cmmcBenefit) L.push(`**CMMC benefit:** ${imp.cmmcBenefit}`);
      L.push("");
    }
  }

  const triggered = (cmmcMap ?? []).filter((c) => c.flagged > 0).sort((a, b) => b.flagged - a.flagged);
  if (triggered.length > 0) {
    L.push("## 6. CMMC 2.0 / NIST SP 800-171r2 control impact map");
    for (const ctrl of triggered) {
      L.push(`### ${ctrl.cmmc} — ${ctrl.title}`);
      L.push(`- Family: ${ctrl.familyName}`);
      L.push(`- Findings triggering this control: **${ctrl.flagged}**`);
      L.push(`- RTOS relevance: ${ctrl.rtosRelevance}`);
      L.push(`- Improvement: ${ctrl.improvement}`);
      L.push("");
    }
  }

  L.push("## 7. Advisory remediation plan");
  L.push("*(AI-generated · advisory only · not a certification)*");
  if (guidance?.overview) { L.push(""); L.push(guidance.overview); }
  if (guidance?.steps?.length) {
    L.push("");
    for (const s of guidance.steps) {
      L.push(`${s.order}. **${s.title}**`);
      if (s.rationale) L.push(`   - Why: ${s.rationale}`);
      if (s.action) L.push(`   - Action: ${s.action}`);
      if (s.beforeCode) { L.push("   - **Problematic code:**"); L.push("```c"); L.push(s.beforeCode); L.push("```"); }
      if (s.afterCode) { L.push("   - **RTOS-safe replacement:**"); L.push("```c"); L.push(s.afterCode); L.push("```"); }
    }
  }
  if (guidance?.rtosPortNotes) { L.push(""); L.push(`> **RTOS port notes:** ${guidance.rtosPortNotes}`); }
  if (guidance?.validationGate) { L.push(""); L.push(`> **Validation gate:** ${guidance.validationGate}`); }
  if (guidance?.cmmcGuidance) { L.push(""); L.push(`> **CMMC posture guidance:** ${guidance.cmmcGuidance}`); }
  L.push("");

  if (requirements) {
    L.push("## 8. Requirements coverage — Statement of Work");
    L.push(requirements.intro);
    for (const d of requirements.deliverables) {
      L.push(`### ${d.title}`);
      L.push(`- Coverage: **${COVERAGE_META[d.coverage].label}**${d.flagged > 0 ? ` (${d.flagged} flagged)` : ""}`);
      L.push(`- ${d.coverageNote}`);
    }
    L.push("");
  }

  if (regulations) {
    L.push("## 9. Regulations & standards");
    for (const fam of regulations.families) {
      const items = regulations.items.filter((r) => r.family === fam.id);
      if (!items.length) continue;
      L.push(`### ${fam.label}`);
      for (const r of items) {
        L.push(`- **${r.short}**${r.flagged > 0 ? ` (${r.flagged} touches)` : ""}: ${r.note}`);
      }
    }
    L.push("");
  }

  if (pathForward) {
    L.push("## 10. Path forward");
    for (const s of pathForward.steps) L.push(`${s.n}. **${s.title}** — ${s.detail}`);
    L.push(`> ${pathForward.bottomLine}`);
    L.push("");
  }

  L.push("---");
  L.push("Signal scan and planning aid only. Not a certification. Not on-target validation.");
  L.push("On-target ladder (build → conformance suite → hardware timing/footprint) is required before any compatibility claim.");

  return L.join("\n");
}
