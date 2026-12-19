import { useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { hubInstallCommands, hubSourceRepository, hubSourceRepositoryUrl, hubPlatformGuidance } from "@/lib/hubInstallationCopy";
import { ExistingMacUpgradePreparation } from "./ExistingMacUpgradePreparation";

const PI_RELEASE_BASE =
  "https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/releases/download/gpjacob-pi-v1.1.0";

const PI_RELEASES: Record<"pi1" | "pi2", { label: string; url: string; signatureUrl: string; sha256: string; manifestUrl?: string }> = {
  pi1: {
    label: "Pi 1 Sovereign Bundle v1.1.0 (.tar.gz)",
    url: `${PI_RELEASE_BASE}/GuardianPosse-Pi1-Sovereign-1.1.0-linux-arm64.tar.gz`,
    signatureUrl: `${PI_RELEASE_BASE}/GuardianPosse-Pi1-Sovereign-1.1.0-linux-arm64.tar.gz.asc`,
    manifestUrl: `${PI_RELEASE_BASE}/GuardianPosse-Pi1-Sovereign-1.1.0.manifest.json`,
    sha256: "7c8e6f2688682d2e76a89df688ef4ea73d5004e1b868825d5887b3255868514c",
  },
  pi2: {
    label: "Pi 2 Pentest / HAK5 Bundle v1.1.0 (.tar.gz)",
    url: `${PI_RELEASE_BASE}/GuardianPosse-Pi2-Pentest-1.1.0-linux-arm64.tar.gz`,
    signatureUrl: `${PI_RELEASE_BASE}/GuardianPosse-Pi2-Pentest-1.1.0-linux-arm64.tar.gz.asc`,
    sha256: "634abaa73c1ded823dd4876f1f0d8f53345d45208a1232a5209b74e421b1cae7",
  },
};

type Platform = "macbook" | "desktop" | "windows" | "linux";
export type MacInstallationMode = "existing" | "fresh";

const PLATFORMS: { id: Platform; label: string; sub: string }[] = [
  { id: "macbook", label: "MacBook Pro", sub: "Primary Hub design" },
  { id: "desktop", label: "Mac mini / Mac Studio", sub: "Desktop alternative, incl. Ultra-class" },
  { id: "windows", label: "Windows", sub: "Platform-specific path" },
  { id: "linux", label: "Linux", sub: "Platform-specific path" },
];

export function InstallationCommand({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  async function copy() {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  }
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-mono uppercase tracking-wide text-slate-500">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
        <pre tabIndex={0} aria-label={label} className="min-w-0 flex-1 overflow-x-auto whitespace-pre font-mono text-xs text-emerald-300 select-all">{text}</pre>
        <button type="button" aria-label={`Copy command: ${text}`}
          onClick={copy}
          className="rounded px-2 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-slate-100">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {copyError && <p role="alert" className="text-xs text-amber-200">Clipboard unavailable. Select the command and copy it manually.</p>}
    </div>
  );
}
const Cmd = InstallationCommand;

const RUN_NOTE = "Copy only. Run in Terminal from a complete, approved source checkout; this page does not install anything.";

function MacGuide() {
  return (
    <div className="space-y-4" data-testid="install-mac-guide">
      <p className="text-xs text-slate-400">
        MacBook Pro and Mac mini / Mac Studio use the same maintained Mac installer. There is no separate stack for desktop hardware.
        Approve native macOS prompts when asked. Target installation and acceptance are still required.
      </p>
      <p className="text-xs text-amber-200">{RUN_NOTE}</p>
      <p className="text-xs text-slate-300" data-testid="install-live-source">
        Source: <code>{hubSourceRepository}</code>, protected <code>master</code>.
        Review GitHub checks and approve an exact commit, then download into the new,
        unoccupied <code>$HOME/GuardianPosseHub-fresh</code> folder using the numbered guide below.
        Set GP_SOURCE_ROOT and GP_APPROVED_COMMIT through that procedure before copying installation commands.
        A new folder on a working Mac is not a fresh-machine installation.
      </p>
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-800 p-4" data-testid="install-online">
          <h4 className="text-sm font-bold text-slate-100">Online installation</h4>
          <ol className="list-decimal space-y-3 pl-5 text-xs text-slate-300">
            <li>Stage the approved complete source and confirm the target, approval and recovery evidence. These commands perform installation; they are not previews.</li>
            <li>Fresh Mac only:
              <div className="mt-1"><Cmd label="Fresh online full Hub" text={hubInstallCommands.freshOnline} /></div>
              <p className="mt-1 text-xs text-slate-400">The exact clean commit and all Hub platforms are required. Do not uninstall to repair missing telemetry.</p>
            </li>
            <li>After launch, run the read-only link check:
              <div className="mt-1"><Cmd label="Link check with commissioned ports" text={hubInstallCommands.checkLinks} /></div>
            </li>
          </ol>
        </section>
        <section className="space-y-3 rounded-xl border border-slate-800 p-4" data-testid="install-offline">
          <h4 className="text-sm font-bold text-slate-100">Offline installation</h4>
          <ol className="list-decimal space-y-3 pl-5 text-xs text-slate-300">
            <li>While connected, on the same Mac:
              <div className="mt-1"><Cmd label="Connected preparation" text={hubInstallCommands.prepareOffline} /></div>
            </li>
            <li>For a fresh Mac, disconnect, then use the same verified checkout:
              <div className="mt-1"><Cmd label="Fresh strict offline" text={hubInstallCommands.freshOffline} /></div>
            </li>
            <li>For an existing Hub, select the separate Existing Mac Hub path and use its preparation checklist.</li>
            <li>Missing offline prerequisites are blockers; the installer does not fetch them.</li>
          </ol>
        </section>
      </div>
      <p className="text-[11px] text-slate-500">
        The maintained installer is scripts/offline/install-mac-hub.sh. It attempts native service startup.
        Do not also run start.sh when the automatic service is loaded. Preparation and installation are not production acceptance;
        verify all products, stored records, Nucleus, SpiderClaw, Pi continuity and reboot/recovery on the target.
      </p>
    </div>
  );
}

function WindowsGuide() {
  return <PlatformGuide platform="windows" />;
}

function LinuxGuide() {
  return <PlatformGuide platform="linux" />;
}

function PlatformGuide({ platform }: { platform: "windows" | "linux" }) {
  const guide = hubPlatformGuidance[platform];
  return <section className="min-w-0 space-y-4 text-sm text-slate-300" data-testid={`install-${platform}-guide`}>
    <h3 className="text-lg font-semibold text-emerald-300">{guide.title}</h3>
    <p>{guide.summary}</p>
    <p className="rounded-lg border border-amber-800/50 bg-amber-950/20 p-4 text-amber-200">{guide.limitations}</p>
    <p>{guide.prerequisites}</p>
    <p className="text-amber-200">Copy only. Run each step separately after its approval gates; this page never executes commands.</p>
    <ol className="list-decimal space-y-4 pl-5">
      {guide.steps.map(step => <li key={step.label} className="min-w-0 space-y-2">
        <Cmd label={step.label} text={step.command} /><p>{step.note}</p>
      </li>)}
    </ol>
    <h4 className="font-semibold text-emerald-300">Update and recovery</h4>
    <p>{guide.update}</p>
  </section>;
}

function PiCard({ title, role, target, script, command }: {
  title: string; role: string; target: "pi1" | "pi2"; script: string; command: string;
}) {
  const [copiedSha, setCopiedSha] = useState(false);
  const release = PI_RELEASES[target];
  const copySha = async () => {
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-slate-800 p-4" data-testid={`install-${target}`}>
      <h4 className="text-sm font-bold text-slate-100">{title}</h4>
      <p className="text-xs text-slate-400">{role}</p>
      <div className="rounded-lg border border-emerald-400/35 bg-emerald-400/10 p-2.5 space-y-1.5">
        <a
          href={release.url}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-300"
          data-testid={`link-download-${target}`}
        >
          <Download className="size-3.5" /> Download {release.label}
        </a>
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-300">
          <span className="truncate" title={release.sha256}>SHA-256: {release.sha256.slice(0, 16)}…</span>
          <button type="button" className="shrink-0 text-emerald-300 underline" onClick={() => void copySha()}>
            {copiedSha ? "Copied" : "Copy SHA-256"}
          </button>
        </div>
        <div className="flex flex-wrap gap-3 text-[10px]">
          <a href={release.signatureUrl} className="text-emerald-300 underline">Verify detached signature (.asc)</a>
          <a href={`${PI_RELEASE_BASE}/GUARDIAN-POSSE-RELEASE-KEY.asc`} className="text-emerald-300 underline">Public GPG key</a>
          {release.manifestUrl && <a href={release.manifestUrl} className="text-emerald-300 underline">Bundle manifest</a>}
        </div>
      </div>
      <p className="text-xs text-amber-200">Approved fresh target only, on the ARM64 Pi itself. Do not reinstall a working Pi or run this on the Mac.</p>
      <p className="break-all font-mono text-[11px] text-slate-400">{script}</p>
      {target === "pi1" && <p className="text-xs text-amber-200">Run from the root of the independently verified extracted SovereignPi bundle, containing MANIFEST.sha256 and its role inventory. The source file alone is not a bundle.</p>}
      <Cmd label={target === "pi1" ? "Extracted approved role bundle required; native administrator approval" : "Reviewed complete source required; native administrator approval"} text={command} />
      <a href={`https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/blob/master/${script}`}
        className="inline-block text-xs text-emerald-300 underline" target="_blank" rel="noopener noreferrer">
        Review maintained {title} source (online)
      </a>
      <p className="text-[11px] text-slate-500">Offline: use the retained approved source and role-specific bundles. A branch link is not an approved release pin.</p>
    </div>
  );
}

function initialPlatformFromQuery(): Platform {
  if (typeof window === "undefined") return "macbook";
  const param = new URLSearchParams(window.location.search).get("platform")?.toLowerCase();
  if (param === "windows") return "windows";
  if (param === "linux") return "linux";
  if (param === "desktop") return "desktop";
  return "macbook";
}

export function InstallationStart({ onOpenAdvanced, macFlow }: {
  onOpenAdvanced: () => void;
  macFlow?: ReactNode | ((mode: MacInstallationMode) => ReactNode);
}) {
  const [platform, setPlatform] = useState<Platform>(initialPlatformFromQuery);
  const [macMode, setMacMode] = useState<MacInstallationMode>("existing");
  const isMac = platform === "macbook" || platform === "desktop";
  return (
    <div className="space-y-6" data-testid="installation-start">
      <header>
        <h2 className="text-lg font-bold text-slate-100">Install GPJacob Hub + Desktop</h2>
        <p className="mt-1 text-xs text-slate-400">Choose the Hub hardware, then follow the numbered steps. Pi 1 and Pi 2 are enrolled and authorized independently of the Hub.</p>
        <p className="mt-2 text-xs text-amber-200">Windows managed execution is blocked. Select Windows for prebuilt frontend preparation and current limits. Mac commands do not apply to Windows or Linux.</p>
      </header>
      <section aria-labelledby="source-setup-heading" className="space-y-3 rounded-xl border border-slate-700 bg-slate-900/50 p-4">
        <h3 id="source-setup-heading" className="text-lg font-semibold text-slate-100">Source, Hub &amp; Pi setup</h3>
        <a href={hubSourceRepositoryUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-md border border-emerald-600/60 px-4 py-2 text-sm font-semibold text-emerald-300">
          View GitHub source
        </a>
        <p className="text-sm text-slate-300">The same source and instructions are available to Jacob and Jill.
          GitHub may require repository access. Use the protected <code>master</code> branch, review its checks
          and approve an exact commit before downloading; do not substitute an unrelated production repository.</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-300">
          <li><strong>Start with the complete operator manual below.</strong> Choose your installed profile and preserve any working Hub, backups, device keys and Pi identities.</li>
          <li><strong>Hub:</strong> choose the computer platform, follow the numbered source-download procedure, then use the supporting installer-tool downloads below.
            A source checkout or bootstrap script is not a signed, self-contained desktop installer.</li>
          <li><strong>First-boot local Hub account:</strong> fresh Hubs start with zero local users and no default password. Open <code>/local-account</code> on the Hub (offline, without Clerk or internet) to create the first local administrator, then invite additional users from <code>/admin</code>. First-user setup locks permanently once any local account exists; upgrades preserve existing accounts.</li>
          <li><strong>Pis:</strong> open the <a href="#pi-installers" className="text-emerald-300 underline">role-specific Pi instructions</a>.
            Pi 1 requires its independently verified extracted role bundle; Pi 2 uses its reviewed complete source.
            Do not run Pi commands on the Hub or reinstall an existing Pi to obtain access.</li>
        </ol>
        <p className="text-xs text-amber-200">These links provide source and guidance only. They do not install software,
          approve a release, enroll a device or authorize an active pentest. If the required approved bundle is unavailable, stop rather than substituting a single script.</p>
      </section>
      <section aria-labelledby="operator-manual-heading" className="space-y-3 rounded-xl border border-emerald-600/60 bg-emerald-950/30 p-4" data-testid="primary-operator-manual">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">Start here · GP-OPS-001 · SSP Appendix A (GP-SSP-001)</p>
        <h3 id="operator-manual-heading" className="text-lg font-bold text-slate-100">Installation, Operations &amp; Work Instructions</h3>
        <p className="text-sm text-slate-300">One complete operator manual for installation, daily procedures and tool work instructions, formally linked as Appendix A to the draft Guardian Posse System Security Plan (GP-SSP-001).
          Choose your installed profile in the manual. The engineering downloads below are supporting references, not additional installation sequences.</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <a href="/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html" target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-300 underline">Open the complete operator manual</a>
          <a href="/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html" className="text-emerald-300 underline" download>Download the canonical operator manual · all platforms</a>
          <a href="/ai-governance-evidence/oscal-ssp" className="text-cyan-300 underline" data-testid="link-oscal-ssp">Open OSCAL SSP Generator (GP-SSP-001)</a>
        </div>
        <p className="text-xs text-slate-400">Keep the complete HTML file with the approved release for offline use.
          Reading it does not install software, complete site-specific SSP acceptance, or authorize changes to a working Hub.</p>
      </section>
      <div role="radiogroup" aria-label="Hub platform" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PLATFORMS.map(p => (
          <button key={p.id} type="button" role="radio" aria-checked={platform === p.id} onClick={() => setPlatform(p.id)}
            className={`rounded-xl border p-3 text-left ${platform === p.id ? "border-cyan-500 bg-cyan-950/30" : "border-slate-800 hover:border-slate-600"}`}>
            <span className="block text-sm font-bold text-slate-100">{p.label}</span>
            <span className="block text-[11px] text-slate-500">{p.sub}</span>
          </button>
        ))}
      </div>
      {isMac && <>
        <div role="radiogroup" aria-label="Mac installation path" className="grid gap-3 sm:grid-cols-2">
          {([
            ["existing", "Existing Mac Hub", "Preserve your identities, records and recovery path."],
            ["fresh", "Fresh Mac", "Prepare a new installation with its own identities."],
          ] as const).map(([mode, label, detail]) => <button key={mode} type="button" role="radio"
            aria-checked={macMode === mode} onClick={() => setMacMode(mode)}
            className={`rounded-xl border p-4 text-left ${macMode === mode ? "border-emerald-400 bg-emerald-950/40" : "border-slate-700 hover:border-slate-500"}`}>
            <span className="block text-sm font-semibold text-slate-100">{label}</span>
            <span className="mt-1 block text-xs text-slate-300">{detail}</span>
          </button>)}
        </div>
        {macMode === "existing" ? <ExistingMacUpgradePreparation /> : <MacGuide />}
      </>}
      {platform === "windows" && <WindowsGuide />}
      {platform === "linux" && <LinuxGuide />}
      <section id="pi-installers" aria-label="Pi installers" className="space-y-3 scroll-mt-24">
        <h3 className="text-sm font-bold text-slate-100">Raspberry Pi installers</h3>
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
          <PiCard title="Pi 1" target="pi1" script="scripts/spiderclaw-pi/sovereignpi-standalone.sh"
            command="sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi1"
            role="Existing Sovereign Pi 1. Keeps its own role, enrollment and credentials; no second Mac Hub stack." />
          <PiCard title="Pi 2" target="pi2" script="scripts/spiderclaw-pi/install-pentest-pi.sh"
            command="sudo bash scripts/spiderclaw-pi/install-pentest-pi.sh"
            role="Existing pentest Pi 2. Keeps its own role, enrollment and credentials. Active assessments require separate scoped campaign approval." />
        </div>
      </section>
      <section aria-label="Product downloads" className="space-y-2">
        <h3 className="text-sm font-bold text-slate-100">Product downloads</h3>
        <p className="text-xs text-slate-400">Installer source, checksums and the numbered guide are served by the Hub's delivery endpoint below.
          They are source tools, not a signed self-contained release.</p>
        <a href="/full-hub-install" className="text-xs text-emerald-300 underline">Public installation guide</a>
        {isMac && (typeof macFlow === "function" ? macFlow(macMode) : macFlow)}
      </section>
      <div className="flex items-center justify-between rounded-xl border border-slate-800 p-3">
        <p className="text-xs text-slate-400">Fleet, training packs and other tools are kept under Advanced / Operations.</p>
        <button type="button" onClick={onOpenAdvanced} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">
          Advanced / Operations
        </button>
      </div>
    </div>
  );
}
