import { useEffect, useState } from "react";
import {
  Download, Shield, WifiOff, HardDrive, FileCheck, Lock,
  Cpu, Layers, ChevronRight, ExternalLink, CheckCircle2,
  Sparkles, Terminal, Server, Laptop,
} from "lucide-react";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

/**
 * Downloads — the procurement-grade landing page for the Kojie Field
 * Toolkit installers. Two audiences:
 *   1. Field workers / managers who need to actually get the installer.
 *   2. DOE / enterprise IT teams who need to vet it before whitelisting.
 *
 * The page is built to be sharable as a URL to a procurement officer
 * and to be printable as a one-pager.
 */

const RELEASE_VERSION = "0.1.0";
// These are placeholders — the real values are emitted by the GitHub Actions
// release workflow and pasted in here on each release (or fetched at runtime
// from a static JSON file alongside the installer).
const RELEASE = {
  version: RELEASE_VERSION,
  date: "Pending first release",
  installer: {
    name: `KojieFieldToolkit-Setup-${RELEASE_VERSION}.exe`,
    url: `#download-${RELEASE_VERSION}`,
    sizeMb: "~180",
    sha256: "pending — published with first signed build",
  },
  portable: {
    name: `KojieFieldToolkit-Portable-${RELEASE_VERSION}.exe`,
    url: `#download-portable-${RELEASE_VERSION}`,
    sizeMb: "~175",
    sha256: "pending — published with first signed build",
  },
  // Linux build is produced by `pnpm --filter @workspace/field-toolkit
  // run dist:linux` (electron-builder, target: AppImage). Same offline
  // guarantees as the Windows installer — the Spark / Ollama detection
  // lights up automatically if Ollama is running on the same Ubuntu host.
  linux: {
    name: `KojieFieldToolkit-${RELEASE_VERSION}-linux-x86_64.AppImage`,
    url: `#download-linux-${RELEASE_VERSION}`,
    sizeMb: "~185",
    sha256: "pending — published with first release",
  },
  macArm64: {
    name: `KojieFieldToolkit-${RELEASE_VERSION}-mac-arm64.dmg`,
    url: `#download-mac-arm64-${RELEASE_VERSION}`,
    sizeMb: "~190",
    sha256: "pending — published with first release",
  },
  macX64: {
    name: `KojieFieldToolkit-${RELEASE_VERSION}-mac-x64.dmg`,
    url: `#download-mac-x64-${RELEASE_VERSION}`,
    sizeMb: "~195",
    sha256: "pending — published with first release",
  },
};

// Bring-your-own offline AI. The toolkit auto-detects Ollama on the
// same host (127.0.0.1:11434) or any `KOJIE_AI_ENDPOINT` URL. Full doc
// lives at desktop/field-toolkit/docs/SPARK-INSTRUCTIONS-FOR-OFFLINE-MODELS.md.
const SPARK_STEPS = [
  {
    title: "Install Ollama on the AI host",
    body: "On NVIDIA DGX Spark (DGX OS) it's preinstalled. On Ubuntu / any Linux: curl -fsSL https://ollama.com/install.sh | sh — then `ollama serve`.",
  },
  {
    title: "Pull at least one model",
    body: "Fast: `ollama pull llama3.1:8b` (~8 GB VRAM). Narrative-grade on Spark GB10: `ollama pull llama3.1:70b`. Vision: `ollama pull llama3.2-vision:11b`.",
  },
  {
    title: "Point the toolkit at the host (skip if same machine)",
    body: "Launch with KOJIE_AI_ENDPOINT=http://spark.local:11434 (or the host IP). The bottom-right Spark badge flips green and the AI Console, Settings picker, and embedded <SparkAssist> panels all use the chosen model.",
  },
];

const WHATS_INSIDE = [
  {
    icon: Shield,
    title: "Guardian-QS Field Mode",
    desc: "48 curated, fully-offline calculators: radiation protection (dose, smear, ALARA), MARSSIM survey statistics, carpentry, electrical, mechanical, safety, and site estimating. The whole catalog field crews actually reach for.",
  },
  {
    icon: Cpu,
    title: "Kojie-Tools — full suite",
    desc: "100+ engineering calculators built around nuclear decommissioning workflows. Everything from voltage drop and conduit fill to spent-fuel pool decay heat and ALARA dose budgeting.",
  },
  {
    icon: Layers,
    title: "AutoSpec — automation engineering",
    desc: "20+ industrial calculators: PSV (pressure-relief) sizing, VFD sizing, SIL/PFD analysis, loop datasheet math, and process-control reference tables.",
  },
];

const SECURITY_CLAIMS = [
  {
    icon: WifiOff,
    title: "Zero network egress",
    desc: "The application makes no outbound network connections. Enforced at build time (all fetch calls stripped) and at runtime (Electron session filter blocks any non-localhost request).",
  },
  {
    icon: Lock,
    title: "Localhost-only, random port",
    desc: "Embedded HTTP server binds to 127.0.0.1 on an ephemeral port. Not reachable from the LAN. Not a service. No daemons.",
  },
  {
    icon: FileCheck,
    title: "Platform-specific verification",
    desc: "Windows uses Authenticode when the release certificate is provisioned; Linux uses SHA-256 plus detached GPG signatures; macOS publishes SHA-256 manifests and can use Apple signing/notarization when the release account is provisioned. Verify the exact platform artifact before deployment.",
  },
  {
    icon: HardDrive,
    title: "User-profile install, no admin required",
    desc: "Windows installs to %LOCALAPPDATA% by default; macOS uses the normal Applications drag-and-drop flow; Linux runs as an AppImage. No services are installed.",
  },
];

export default function Downloads() {
  const [sha256Copied, setSha256Copied] = useState(false);

  useEffect(() => {
    document.title = "Downloads — Kojie Field Toolkit · Windows, macOS, Linux & Spark-ready";
  }, []);

  const copySha = async () => {
    try {
      await navigator.clipboard.writeText(RELEASE.installer.sha256);
      setSha256Copied(true);
      setTimeout(() => setSha256Copied(false), 1800);
    } catch { /* non-fatal */ }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <ClusterAdminReport
        pageTitle="Downloads"
        getData={() => [
          { title: "Downloads Summary", rows: [
            { label: "Release Version", value: RELEASE_VERSION },
            { label: "SHA256 Copied", value: sha256Copied },
          ]},
        ]}
      />
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="border-b border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <div className="mb-8 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-100" data-testid="legacy-downloads-notice">
            <strong>Legacy Kojie Field Toolkit page (0.1.0, pending first signed release).</strong> Looking for the unified <strong>GPJacob</strong> product (Jacob &amp; Jill)? Use{' '}
            <a href="/lsoa-desktop-agent/" className="font-semibold text-emerald-300 underline">Jacob Desktop installation</a> or{' '}
            <a href="/full-hub-install" className="font-semibold text-emerald-300 underline">GPJacob Reporting Hub setup</a>.
          </div>
          <div className="grid items-center gap-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-700/50 bg-emerald-900/30 px-3 py-1 text-xs font-medium text-emerald-300">
                <WifiOff className="h-3.5 w-3.5" />
                Designed for air-gapped & firewalled networks
              </div>
              <h1 className="text-4xl font-bold leading-tight lg:text-5xl">
                Kojie Field Toolkit
                <span className="block text-2xl font-normal text-slate-400 lg:text-3xl">
                  Windows · macOS · Linux · 100% offline, procurement-ready
                </span>
              </h1>
              <p className="mt-6 text-lg text-slate-300">
                When your workers can't reach the web app — DOE laptops,
                NRC sites, secure facilities, classified networks — install
                the whole calculator suite locally. Same tools, same
                formulas, zero internet required. Plug in an on-prem AI
                host (NVIDIA DGX Spark or Ubuntu + Ollama) for narrative
                generation without ever leaving the network.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={RELEASE.installer.url}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400"
                  data-testid="link-download-installer"
                >
                  <Download className="h-5 w-5" />
                  Windows installer ({RELEASE.installer.sizeMb} MB)
                </a>
                <a
                  href={RELEASE.portable.url}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 font-semibold text-slate-100 transition hover:border-slate-500"
                  data-testid="link-download-portable"
                >
                  <HardDrive className="h-5 w-5" />
                  Portable .exe
                </a>
                <a
                  href={RELEASE.linux.url}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 font-semibold text-slate-100 transition hover:border-slate-500"
                  data-testid="link-download-linux"
                >
                  <Terminal className="h-5 w-5" />
                  Linux AppImage ({RELEASE.linux.sizeMb} MB)
                </a>
                <a
                  href={RELEASE.macArm64.url}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 font-semibold text-slate-100 transition hover:border-slate-500"
                  data-testid="link-download-mac-arm64"
                >
                  <Laptop className="h-5 w-5" />
                  macOS Apple Silicon DMG ({RELEASE.macArm64.sizeMb} MB)
                </a>
                <a
                  href={RELEASE.macX64.url}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 font-semibold text-slate-100 transition hover:border-slate-500"
                  data-testid="link-download-mac-x64"
                >
                  <Laptop className="h-5 w-5" />
                  macOS Intel DMG ({RELEASE.macX64.sizeMb} MB)
                </a>
              </div>

              <div className="mt-4 text-xs text-slate-500">
                Version {RELEASE.version} · Released {RELEASE.date} ·
                Windows 10/11 x64 · macOS arm64/x64 · Linux x86_64
                (Ubuntu 22.04+, RHEL 9+, Fedora 39+)
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
                <FileCheck className="h-4 w-4 text-emerald-400" />
                Verify before deploying
              </div>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-slate-500">Installer SHA-256</dt>
                  <dd className="mt-1 break-all rounded bg-slate-950 p-2 font-mono text-xs text-slate-300">
                     {RELEASE.installer.sha256}
                    <button
                      onClick={copySha}
                      className="ml-2 text-emerald-400 hover:text-emerald-300"
                      data-testid="button-copy-sha"
                    >
                      {sha256Copied ? "✓ copied" : "copy"}
                    </button>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Authenticode publisher (Windows)</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-300">
                    Brown Federal Services
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Verify on Windows</dt>
                  <dd className="mt-1 rounded bg-slate-950 p-2 font-mono text-xs text-slate-300">
                    signtool verify /pa /v "{RELEASE.installer.name}"
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Verify on Linux</dt>
                  <dd className="mt-1 rounded bg-slate-950 p-2 font-mono text-xs text-slate-300">
                    sha256sum -c {RELEASE.linux.name}.sha256
                    <br />
                    gpg --verify {RELEASE.linux.name}.asc
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Verify on macOS</dt>
                  <dd className="mt-1 rounded bg-slate-950 p-2 font-mono text-xs text-slate-300">
                    shasum -a 256 -c MAC-SHA256SUMS.txt
                  </dd>
                </div>
              </dl>

              <a
                href="/downloads/security-brief"
                className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-emerald-400 hover:text-emerald-300"
              >
                Full IT security brief
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── What's inside ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-3xl font-bold">What's inside</h2>
        <p className="mt-2 max-w-3xl text-slate-400">
          One installer. Three calculator suites. ~170 tools your crews
          already use on the web app, every one of them running
          client-side on the laptop with no network round-trip.
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {WHATS_INSIDE.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-6"
            >
              <Icon className="h-8 w-8 text-emerald-400" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Security & procurement ────────────────────────────────────── */}
      <section className="border-t border-slate-800 bg-slate-900/40">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-3xl font-bold">For your IT and procurement teams</h2>
          <p className="mt-2 max-w-3xl text-slate-400">
            We built this expecting a CMMC / NIST 800-171 vetting cycle.
            The hardest claims are the ones IT cares about most:
          </p>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {SECURITY_CLAIMS.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex gap-4 rounded-xl border border-slate-800 bg-slate-950/40 p-6"
              >
                <Icon className="h-8 w-8 flex-shrink-0 text-emerald-400" />
                <div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="/downloads/security-brief"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-700/60 bg-emerald-900/20 px-5 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-900/40"
            >
              <FileCheck className="h-4 w-4" />
              Read the full security brief
            </a>
            <a
              href="mailto:jason.brown@brownfederalservices.com?subject=Kojie%20Field%20Toolkit%20-%20Procurement%20inquiry"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:border-slate-500"
            >
              <ExternalLink className="h-4 w-4" />
              Contact procurement
            </a>
          </div>
        </div>
      </section>

      {/* ── Deployment options ───────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-3xl font-bold">Deployment options</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <DeployCard
            title="Per-user Windows install"
            steps={[
              "Worker downloads the installer over any unblocked network.",
              "Runs the installer — installs to %LOCALAPPDATA%, no admin prompt.",
              "Launches from Start Menu. Never needs internet again.",
            ]}
          />
          <DeployCard
            title="SCCM / Intune push"
            steps={[
              "IT submits SHA-256 + signed installer to whitelist.",
              "Packages with /S silent flag or PowerShell wrapper.",
              "Pushes to laptop fleet at next maintenance window.",
            ]}
          />
          <DeployCard
            title="Portable / USB stick"
            steps={[
              "Use the portable .exe — no installer, no admin, no registry.",
              "Drop on a USB stick or pre-stage on the laptop image.",
              "Worker double-clicks; app runs from where it sits.",
            ]}
          />
          <DeployCard
            title="Linux AppImage"
            steps={[
              "chmod +x KojieFieldToolkit-*.AppImage",
              "Run directly — no install, no root, FUSE-mounted. Works on Ubuntu 22.04+, RHEL 9+, Fedora 39+.",
              "Optional: integrate into menu with AppImageLauncher.",
            ]}
          />
          <DeployCard
            title="macOS DMG"
            steps={[
              "Choose the Apple Silicon (arm64) or Intel (x64) DMG that matches the Mac.",
              "Open the DMG, drag Kojie Field Toolkit to Applications, then eject the DMG.",
              "Verify MAC-SHA256SUMS.txt first; notarization status is shown per release.",
            ]}
          />
        </div>
      </section>

      {/* ── Raspberry Pi field agent ─────────────────────────────────── */}
      <section className="border-t border-slate-800 bg-slate-900/30">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal-700/50 bg-teal-900/30 px-3 py-1 text-xs font-medium text-teal-300">
            <Cpu className="h-3.5 w-3.5" />
            Raspberry Pi 4 · $75 hardware · air-gap ready
          </div>
          <h2 className="text-3xl font-bold">Raspberry Pi field agent</h2>
          <p className="mt-3 max-w-3xl text-slate-400">
            A SpiderClaw compliance-monitoring agent running on a Pi 4 — no cloud, no VPN, no admin rights on the workstation.
            Drop it on the facility LAN, register it from the Guardian QS dashboard, and it quietly monitors CMMC and NIST CSF posture against your chosen skill pack.
            Total hardware cost under $100.
          </p>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-teal-900/50 bg-slate-950/60 p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500/20 font-mono text-sm font-bold text-teal-300">1</span>
                <h3 className="text-base font-semibold text-slate-100">Hardware you need</h3>
              </div>
              <ul className="space-y-2 text-sm text-slate-400">
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>Raspberry Pi 4 · 4 GB RAM (8 GB for larger models)</span></li>
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>32 GB+ microSD or USB SSD (SSD preferred for write endurance)</span></li>
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>Raspberry Pi OS Lite 64-bit (bookworm) — no desktop needed</span></li>
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>Ethernet cable to the facility LAN — Wi-Fi works but wired is preferred for audit logging</span></li>
              </ul>
            </div>

            <div className="rounded-xl border border-teal-900/50 bg-slate-950/60 p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500/20 font-mono text-sm font-bold text-teal-300">2</span>
                <h3 className="text-base font-semibold text-slate-100">Generate &amp; run installer</h3>
              </div>
              <p className="text-sm text-slate-400 mb-3">
                From the Guardian QS Pi Deploy page, pick your model and skill pack, then copy the generated one-liner onto the Pi:
              </p>
              <div className="rounded bg-slate-900 border border-slate-700 px-3 py-2 font-mono text-xs text-teal-300 leading-relaxed break-all">
                curl -fsSL [generated-url] | sudo bash
              </div>
              <p className="text-xs text-slate-500 mt-2">The script installs Ollama, pulls the selected model (llama3.2:3b or phi3:mini recommended for 4 GB Pi), and starts the SpiderClaw agent service.</p>
            </div>

            <div className="rounded-xl border border-teal-900/50 bg-slate-950/60 p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500/20 font-mono text-sm font-bold text-teal-300">3</span>
                <h3 className="text-base font-semibold text-slate-100">Register &amp; activate</h3>
              </div>
              <ul className="space-y-2 text-sm text-slate-400">
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>Node appears in the Guardian QS Pi Deploy dashboard within 60 seconds</span></li>
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>Select your skill pack (CMMC L1, NIST CSF, Firewall Hardening, or L2)</span></li>
                <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" /><span>First compliance scan runs within 5 minutes — findings appear in the audit log</span></li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="/kojie-hub"
              className="inline-flex items-center gap-2 rounded-lg border border-teal-700/60 bg-teal-900/20 px-5 py-2.5 text-sm font-semibold text-teal-300 hover:bg-teal-900/40 transition-colors"
            >
              <Terminal className="h-4 w-4" />
              Open KojieHub
            </a>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-5 py-2.5 text-sm text-slate-400">
              <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
              Zero cloud egress — the agent talks only to your facility LAN and the Guardian QS dashboard on the same network
            </div>
          </div>
        </div>
      </section>

      {/* ── Bring your own offline AI · Spark / Ollama ──────────────── */}
      <section className="border-t border-slate-800 bg-gradient-to-b from-slate-950 to-slate-900/40">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-700/50 bg-cyan-900/30 px-3 py-1 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            On-prem AI · zero cloud round-trip
          </div>
          <h2 className="text-3xl font-bold">Bring your own offline AI</h2>
          <p className="mt-3 max-w-3xl text-slate-400">
            The toolkit's AI Console, calculator <code className="rounded bg-slate-800/60 px-1 py-0.5 text-xs text-slate-200">&lt;SparkAssist&gt;</code> panels,
            and floating Spark badge all auto-detect a local LLM endpoint
            at boot. Point them at <strong className="text-slate-200">NVIDIA DGX Spark</strong>,
            an <strong className="text-slate-200">Ubuntu workstation</strong> running Ollama, or
            <strong className="text-slate-200"> any Ollama-compatible server</strong> on the same
            network. One outbound endpoint, per session, max — no telemetry, no fallback to the internet.
          </p>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {SPARK_STEPS.map(({ title, body }, i) => (
              <div
                key={title}
                className="rounded-xl border border-cyan-900/40 bg-slate-950/60 p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500/20 font-mono text-sm font-bold text-cyan-300">
                    {i + 1}
                  </span>
                  <h3 className="text-base font-semibold text-slate-100">{title}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                <Server className="h-4 w-4 text-cyan-400" />
                Endpoint resolution order
              </div>
              <ol className="mt-3 space-y-1.5 text-sm text-slate-400">
                <li>1. <code className="rounded bg-slate-800/60 px-1 text-xs text-slate-200">KOJIE_AI_ENDPOINT</code> env var (if set)</li>
                <li>2. <code className="rounded bg-slate-800/60 px-1 text-xs text-slate-200">http://127.0.0.1:11434</code> — same host</li>
                <li>3. <code className="rounded bg-slate-800/60 px-1 text-xs text-slate-200">http://spark.local:11434</code> — DGX Spark via mDNS</li>
              </ol>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                <Shield className="h-4 w-4 text-emerald-400" />
                Audit guarantee
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                The browser side <em>never</em> talks to the AI endpoint. All upstream
                requests originate from the Electron main process (~150 LoC,
                <code className="rounded bg-slate-800/60 px-1 text-xs text-slate-200"> desktop/field-toolkit/src/ai.ts</code>).
                Renderer's webRequest filter stays locked to 127.0.0.1 — even an
                accidental remote fetch would be cancelled.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="https://github.com/kojie-works/kojie/blob/main/desktop/field-toolkit/docs/SPARK-INSTRUCTIONS-FOR-OFFLINE-MODELS.md"
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-700/60 bg-cyan-900/20 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-900/40"
              data-testid="link-spark-doc"
            >
              <FileCheck className="h-4 w-4" />
              Full Spark / Ollama setup guide
            </a>
            <a
              href="https://ollama.com/library"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:border-slate-500"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-4 w-4" />
              Browse Ollama models
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-6xl px-6 py-8 text-xs text-slate-500">
          Kojie Field Toolkit is a product of Brown Federal Services /
          Kojie. © 2026. Windows, macOS (arm64/x64), and Linux x86_64 packages
          are produced through the draft-release verification gate.
        </div>
      </footer>
    </main>
  );
}

function DeployCard({ title, steps }: { title: string; steps: string[] }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
      <h3 className="text-lg font-semibold">{title}</h3>
      <ol className="mt-4 space-y-3 text-sm text-slate-300">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-400" />
            <span className="leading-relaxed">{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
