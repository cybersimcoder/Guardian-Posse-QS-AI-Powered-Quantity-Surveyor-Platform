import { useState, type ReactNode } from "react";
import { hubInstallCommands, hubSourceRepository } from "@/lib/hubInstallationCopy";

type Platform = "macbook" | "desktop" | "windows" | "linux";

const PLATFORMS: { id: Platform; label: string; sub: string }[] = [
  { id: "macbook", label: "MacBook Pro", sub: "Primary Hub design" },
  { id: "desktop", label: "Mac mini / Mac Studio", sub: "Desktop alternative, incl. Ultra-class" },
  { id: "windows", label: "Windows", sub: "Platform-specific path" },
  { id: "linux", label: "Linux", sub: "Platform-specific path" },
];

function Cmd({ text, label }: { text: string; label: string }) {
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
      <p className="text-sm font-medium text-slate-300">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
        <code className="min-w-0 flex-1 break-all font-mono text-sm leading-relaxed text-emerald-300 select-all">{text}</code>
        <button type="button" aria-label={`Copy command: ${text}`}
          onClick={copy}
          className="min-h-10 shrink-0 rounded px-3 text-sm text-slate-300 hover:bg-white/10 hover:text-slate-100">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {copyError && <p role="alert" className="text-sm text-amber-200">Clipboard unavailable. Select the command and copy it manually.</p>}
    </div>
  );
}

const RUN_NOTE = "Copy only. Run in Terminal from a complete, approved source checkout; this page does not install anything.";

function MacGuide() {
  return (
    <div className="space-y-4" data-testid="install-mac-guide">
      <p className="text-base leading-relaxed text-slate-300">
        MacBook Pro and Mac mini / Mac Studio use the same maintained Mac installer. There is no separate stack for desktop hardware.
        Approve native macOS prompts when asked. Target installation and acceptance are still required.
      </p>
      <p className="rounded-lg border border-amber-800/50 bg-amber-950/20 p-3 text-base leading-relaxed text-amber-200">{RUN_NOTE}</p>
      <p className="break-words text-base leading-relaxed text-slate-300" data-testid="install-live-source">
        Source: <code>{hubSourceRepository}</code>, protected <code>master</code>.
        Review GitHub checks and approve an exact commit, then download into the new,
        unoccupied <code>$HOME/GuardianPosseHub-fresh</code> folder using the numbered guide below.
        Set GP_SOURCE_ROOT and GP_APPROVED_COMMIT through that procedure before copying installation commands.
        A new folder on a working Mac is not a fresh-machine installation.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-800 p-4" data-testid="install-online">
          <h4 className="text-xl font-semibold text-slate-100">Online installation</h4>
          <ol className="list-decimal space-y-4 pl-5 text-base leading-relaxed text-slate-300">
            <li>Stage the approved complete source and confirm the target, approval and recovery evidence. These commands perform installation; they are not previews.</li>
            <li>Fresh Mac only:
              <div className="mt-1"><Cmd label="Fresh online full Hub" text={hubInstallCommands.freshOnline} /></div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">The exact clean commit and all Hub platforms are required. Do not uninstall to repair missing telemetry.</p>
            </li>
            <li>Existing Hub only, after a tested backup/isolated restore, approved downtime and scoped stop:
              <div className="mt-1"><Cmd label="Approved existing-Hub migration" text={hubInstallCommands.migrateOnline} /></div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">Set GP_OLD_ROOT to the confirmed runtime. The restore flag is an attestation, not a backup operation. Preserve nginx, data, keys and existing Pi roles.</p>
            </li>
            <li>After launch, run the read-only link check:
              <div className="mt-1"><Cmd label="Link check with commissioned ports" text={hubInstallCommands.checkLinks} /></div>
            </li>
          </ol>
        </section>
        <section className="space-y-3 rounded-xl border border-slate-800 p-4" data-testid="install-offline">
          <h4 className="text-xl font-semibold text-slate-100">Offline installation</h4>
          <ol className="list-decimal space-y-4 pl-5 text-base leading-relaxed text-slate-300">
            <li>While connected, on the same Mac:
              <div className="mt-1"><Cmd label="Connected preparation" text={hubInstallCommands.prepareOffline} /></div>
            </li>
            <li>For a fresh Mac, disconnect, then use the same verified checkout:
              <div className="mt-1"><Cmd label="Fresh strict offline" text={hubInstallCommands.freshOffline} /></div>
            </li>
            <li>For an existing Hub, use the migration procedure and add --strict-offline only after its recovery and stop gates.</li>
            <li>Missing offline prerequisites are blockers; the installer does not fetch them.</li>
          </ol>
        </section>
      </div>
      <p className="text-sm leading-relaxed text-slate-300">
        The maintained installer is scripts/offline/install-mac-hub.sh. It attempts native service startup.
        Do not also run start.sh when the automatic service is loaded. Preparation and installation are not production acceptance;
        verify all products, stored records, Nucleus, SpiderClaw, Pi continuity and reboot/recovery on the target.
      </p>
    </div>
  );
}

function WindowsGuide() {
  return (
    <div className="space-y-3" data-testid="install-windows-guide">
      <p className="text-base leading-relaxed text-amber-200">
        Windows is a separate, platform-specific path. It is not an equivalent qualified Mac full-platform release.
        install-windows-hub.ps1 only layers Hub settings onto an existing install-windows.ps1 setup and needs an elevated PowerShell.
      </p>
      <p className="text-base leading-relaxed text-amber-200">{RUN_NOTE.replace("Terminal", "PowerShell")}</p>
      <ol className="list-decimal space-y-4 pl-5 text-base leading-relaxed text-slate-300">
        <li>Base setup first: <Cmd label="Base install" text="powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1" /></li>
        <li>Then promote to Hub role: <Cmd label="Hub role" text="powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1" /></li>
        <li>Start: <Cmd label="Start" text="powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1" /></li>
      </ol>
    </div>
  );
}

function LinuxGuide() {
  return (
    <div className="space-y-3" data-testid="install-linux-guide">
      <p className="text-base leading-relaxed text-amber-200">
        Linux uses the generic offline setup script. It is a platform-specific path, not an equivalent qualified Mac full-platform release.
      </p>
      <p className="text-base leading-relaxed text-amber-200">{RUN_NOTE}</p>
      <ol className="list-decimal space-y-4 pl-5 text-base leading-relaxed text-slate-300">
        <li>From the source root: <Cmd label="Generic setup" text="bash scripts/offline/install.sh" /></li>
        <li>Start the configured runtime: <Cmd label="Start" text="bash scripts/offline/start.sh" /></li>
      </ol>
    </div>
  );
}

function PiCard({ title, role, target, script, command }: {
  title: string; role: string; target: "pi1" | "pi2"; script: string; command: string;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-800 p-4" data-testid={`install-${target}`}>
      <h4 className="text-sm font-bold text-slate-100">{title}</h4>
      <p className="text-xs text-slate-400">{role}</p>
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

export function InstallationStart({ onOpenAdvanced, macFlow }: {
  onOpenAdvanced: () => void;
  macFlow?: ReactNode;
}) {
  const [platform, setPlatform] = useState<Platform>("macbook");
  const isMac = platform === "macbook" || platform === "desktop";
  return (
    <div className="space-y-6" data-testid="installation-start">
      <header>
        <h2 className="text-2xl font-semibold text-slate-100">Install Kojie Hub</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-300">Choose the computer that will run the Hub. Then follow the steps for that platform. Pi 1 and Pi 2 are enrolled and authorized separately.</p>
      </header>
      <div role="radiogroup" aria-label="Hub platform" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PLATFORMS.map(p => (
          <button key={p.id} type="button" role="radio" aria-checked={platform === p.id} onClick={() => setPlatform(p.id)}
            className={`rounded-xl border p-3 text-left ${platform === p.id ? "border-cyan-500 bg-cyan-950/30" : "border-slate-800 hover:border-slate-600"}`}>
            <span className="block text-base font-semibold text-slate-100">{p.label}</span>
            <span className="mt-1 block text-sm text-slate-300">{p.sub}</span>
          </button>
        ))}
      </div>
      {isMac && <MacGuide />}
      {platform === "windows" && <WindowsGuide />}
      {platform === "linux" && <LinuxGuide />}
      <section aria-label="Pi installers" className="space-y-3">
        <h3 className="text-sm font-bold text-slate-100">Raspberry Pi installers</h3>
        <div className="grid gap-3 md:grid-cols-2">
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
        {isMac && macFlow}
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
