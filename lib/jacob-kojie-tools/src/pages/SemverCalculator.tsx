import { useState, useMemo } from "react";
import { Tag, Copy, Check, ArrowRight, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

/* ─── SemVer 2.0 parser ────────────────────────────────────────────────── */
interface SemVer {
  major: number;
  minor: number;
  patch: number;
  preRelease: string;
  build: string;
  raw: string;
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?(?:\+([\w.]+))?$/;

function parse(v: string): SemVer | null {
  const m = SEMVER_RE.exec(v.trim());
  if (!m) return null;
  return {
    major: parseInt(m[1]),
    minor: parseInt(m[2]),
    patch: parseInt(m[3]),
    preRelease: m[4] ?? "",
    build: m[5] ?? "",
    raw: v.trim(),
  };
}

function format(v: SemVer): string {
  let s = `${v.major}.${v.minor}.${v.patch}`;
  if (v.preRelease) s += `-${v.preRelease}`;
  if (v.build)      s += `+${v.build}`;
  return s;
}

type BumpType = "major" | "minor" | "patch" | "premajor" | "preminor" | "prepatch" | "prerelease";
type PreTag = "alpha" | "beta" | "rc" | "next" | "canary";

function bump(v: SemVer, type: BumpType, preTag: PreTag, preNum: number): string {
  switch (type) {
    case "major":      return format({ ...v, major: v.major + 1, minor: 0, patch: 0, preRelease: "", build: "" });
    case "minor":      return format({ ...v, minor: v.minor + 1, patch: 0, preRelease: "", build: "" });
    case "patch":      return format({ ...v, patch: v.patch + 1, preRelease: "", build: "" });
    case "premajor":   return format({ ...v, major: v.major + 1, minor: 0, patch: 0, preRelease: `${preTag}.${preNum}`, build: "" });
    case "preminor":   return format({ ...v, minor: v.minor + 1, patch: 0, preRelease: `${preTag}.${preNum}`, build: "" });
    case "prepatch":   return format({ ...v, patch: v.patch + 1, preRelease: `${preTag}.${preNum}`, build: "" });
    case "prerelease": {
      if (v.preRelease && v.preRelease.startsWith(preTag)) {
        const parts = v.preRelease.split(".");
        const last = parseInt(parts[parts.length - 1]);
        const next = isNaN(last) ? 1 : last + 1;
        return format({ ...v, preRelease: `${preTag}.${next}`, build: "" });
      }
      return format({ ...v, preRelease: `${preTag}.${preNum}`, build: "" });
    }
  }
}

function compareSemVer(a: SemVer, b: SemVer): -1 | 0 | 1 {
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (!a.preRelease && b.preRelease)  return 1;
  if (a.preRelease && !b.preRelease)  return -1;
  if (a.preRelease < b.preRelease)    return -1;
  if (a.preRelease > b.preRelease)    return 1;
  return 0;
}

const BUMP_OPTIONS: { value: BumpType; label: string; desc: string; breaking: boolean }[] = [
  { value: "major",      label: "Major",      desc: "Breaking change — incompatible API change",      breaking: true  },
  { value: "minor",      label: "Minor",      desc: "New feature — backwards-compatible addition",    breaking: false },
  { value: "patch",      label: "Patch",      desc: "Bug fix — backwards-compatible fix",             breaking: false },
  { value: "premajor",   label: "Pre-major",  desc: "Breaking change pre-release (e.g., 2.0.0-beta.0)", breaking: true  },
  { value: "preminor",   label: "Pre-minor",  desc: "Feature pre-release (e.g., 1.1.0-alpha.0)",     breaking: false },
  { value: "prepatch",   label: "Pre-patch",  desc: "Patch pre-release (e.g., 1.0.1-rc.0)",          breaking: false },
  { value: "prerelease", label: "Pre-release", desc: "Increment existing pre-release iteration",      breaking: false },
];

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button onClick={copy} className="p-1.5 rounded hover:bg-border/60 text-muted-foreground hover:text-foreground transition-colors" title="Copy">
      {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
    </button>
  );
}

export default function SemverCalculator() {
  const [current, setCurrent]     = useState("1.4.2");
  const [bumpType, setBumpType]   = useState<BumpType>("patch");
  const [preTag, setPreTag]       = useState<PreTag>("beta");
  const [preNum, setPreNum]       = useState("0");
  const [vA, setVA]               = useState("1.4.2");
  const [vB, setVB]               = useState("2.0.0-rc.1");
  const [showRef, setShowRef]     = useState(false);

  const parsed = useMemo(() => parse(current), [current]);
  const nextVersion = useMemo(() => {
    if (!parsed) return null;
    return bump(parsed, bumpType, preTag, parseInt(preNum) || 0);
  }, [parsed, bumpType, preTag, preNum]);

  const comparison = useMemo(() => {
    const a = parse(vA);
    const b = parse(vB);
    if (!a || !b) return null;
    const r = compareSemVer(a, b);
    if (r === 1)  return { result: `${vA.trim()} is NEWER than ${vB.trim()}`, icon: ">" };
    if (r === -1) return { result: `${vA.trim()} is OLDER than ${vB.trim()}`, icon: "<" };
    return { result: "Both versions are EQUAL", icon: "=" };
  }, [vA, vB]);

  const isPreBump = bumpType.startsWith("pre");
  const selectedBump = BUMP_OPTIONS.find(o => o.value === bumpType)!;

  const gitTagCmd    = nextVersion ? `git tag -a v${nextVersion} -m "Release v${nextVersion}"` : "";
  const npmVersionCmd= nextVersion ? `npm version ${bumpType} ${isPreBump ? `--preid=${preTag}` : ""}`.trim() : "";
  const dockerTagCmd = nextVersion ? `docker build -t myapp:${nextVersion} -t myapp:latest .` : "";

  return (
    <>
      <SiteMeta
        title="Semantic Version Calculator — SemVer 2.0 Bump & Compare | Kojie"
        description="Calculate the next semantic version from any SemVer 2.0 version string. Supports major, minor, patch, pre-release bumps with alpha/beta/rc tags. Compare two versions and generate matching git tag and npm version commands."
        keywords="semantic version calculator, semver 2.0 calculator, npm version bump, git tag semver, major minor patch pre-release, version string parser, semver compare"
        canonical="https://kojie.works/kojie-tools/semver-calculator"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">

        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono uppercase tracking-widest mb-3">
            <Tag className="w-3.5 h-3.5 text-primary" />
            Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Semantic Version Calculator</h1>
          <p className="mt-2 text-muted-foreground text-sm leading-relaxed max-w-2xl">
            SemVer 2.0 bump engine — compute the next version from any valid version string, generate matching Git tag and npm commands, and compare any two versions.
          </p>
        </div>

        {/* Version bump */}
        <div className="rounded-xl border border-border p-6 space-y-5">
          <h2 className="font-display font-semibold text-foreground">Version Bump</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Current Version</label>
              <input
                type="text"
                value={current}
                onChange={e => setCurrent(e.target.value)}
                placeholder="e.g. 1.4.2 or 2.0.0-beta.3"
                className={`w-full bg-background border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:border-primary ${parsed ? "border-primary/40" : "border-red-500/60"}`}
              />
              {!parsed && current.trim() && (
                <p className="text-xs text-red-400 mt-1">Invalid SemVer — use MAJOR.MINOR.PATCH format</p>
              )}
              {parsed && (
                <p className="text-xs text-muted-foreground mt-1">
                  Major: {parsed.major} · Minor: {parsed.minor} · Patch: {parsed.patch}
                  {parsed.preRelease && ` · Pre: ${parsed.preRelease}`}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Bump Type</label>
              <select
                value={bumpType}
                onChange={e => setBumpType(e.target.value as BumpType)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              >
                {BUMP_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label} — {o.desc}</option>
                ))}
              </select>
              {selectedBump.breaking && (
                <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                  ⚠ Breaking change — major version bump
                </p>
              )}
            </div>
          </div>

          {isPreBump && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Pre-release Tag</label>
                <select
                  value={preTag}
                  onChange={e => setPreTag(e.target.value as PreTag)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="alpha">alpha</option>
                  <option value="beta">beta</option>
                  <option value="rc">rc</option>
                  <option value="next">next</option>
                  <option value="canary">canary</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Pre-release Number</label>
                <input
                  type="number" min="0"
                  value={preNum}
                  onChange={e => setPreNum(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Result */}
          {nextVersion && parsed && (
            <div className="rounded-xl bg-primary/5 border border-primary/20 p-4">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="text-center">
                  <div className="text-xs text-muted-foreground font-mono">Current</div>
                  <div className="font-mono font-bold text-lg text-foreground">{format(parsed)}</div>
                </div>
                <ArrowRight className="w-5 h-5 text-primary" />
                <div className="text-center">
                  <div className="text-xs text-muted-foreground font-mono">Next</div>
                  <div className="font-mono font-bold text-2xl text-primary">{nextVersion}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Commands */}
        {nextVersion && (
          <div className="rounded-xl border border-border p-6 space-y-4">
            <h2 className="font-display font-semibold text-foreground">Generated Commands</h2>
            {[
              { label: "Git Tag", cmd: gitTagCmd },
              { label: "npm version", cmd: npmVersionCmd },
              { label: "Docker Tag", cmd: dockerTagCmd },
            ].map(({ label, cmd }) => (
              <div key={label}>
                <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide mb-1">{label}</div>
                <div className="flex items-center gap-2 rounded-lg bg-background border border-border px-3 py-2.5">
                  <code className="font-mono text-sm text-primary flex-1 break-all">{cmd}</code>
                  <CopyBtn text={cmd} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Version comparison */}
        <div className="rounded-xl border border-border p-6 space-y-4">
          <h2 className="font-display font-semibold text-foreground">Version Comparator</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Version A</label>
              <input
                type="text" value={vA} onChange={e => setVA(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1.5">Version B</label>
              <input
                type="text" value={vB} onChange={e => setVB(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>
          {comparison ? (
            <div className="rounded-lg bg-background border border-border px-4 py-3 flex items-center gap-3">
              <span className="font-mono text-2xl font-black text-primary">{comparison.icon}</span>
              <span className="font-mono text-sm text-foreground">{comparison.result}</span>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Enter two valid SemVer strings to compare.</p>
          )}
        </div>

        {/* Reference */}
        <div>
          <button onClick={() => setShowRef(r => !r)} className="flex items-center gap-2 text-sm font-medium text-primary hover:opacity-80">
            <Info className="w-4 h-4" />
            {showRef ? "Hide" : "Show"} SemVer 2.0 quick reference
          </button>
          {showRef && (
            <div className="mt-4 rounded-xl border border-border p-5 space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">Format:</strong> <code className="font-mono text-primary">MAJOR.MINOR.PATCH[-pre-release][+build]</code></p>
              <ul className="space-y-1.5 list-none">
                <li><span className="text-red-400 font-bold">MAJOR</span> — increment when you make incompatible API changes</li>
                <li><span className="text-yellow-400 font-bold">MINOR</span> — increment when you add backwards-compatible functionality</li>
                <li><span className="text-green-400 font-bold">PATCH</span> — increment when you make backwards-compatible bug fixes</li>
                <li><span className="text-primary font-bold">pre-release</span> — dotted identifier (alpha.0, beta.3, rc.1) — lower precedence than normal</li>
                <li><span className="text-muted-foreground font-bold">build metadata</span> — appended with +, ignored for precedence (e.g. +20240401)</li>
              </ul>
              <p><strong className="text-foreground">Precedence:</strong> 1.0.0-alpha &lt; 1.0.0-alpha.1 &lt; 1.0.0-beta &lt; 1.0.0-rc.1 &lt; 1.0.0</p>
            </div>
          )}
        </div>

      </div>
    </>
  );
}
