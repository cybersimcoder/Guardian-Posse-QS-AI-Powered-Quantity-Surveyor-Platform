import { useEffect, useState } from "react";
import {
  Download, Shield, WifiOff, HardDrive, FileCheck, Lock,
  Cpu, Layers, ChevronRight, ExternalLink, CheckCircle2,
} from "lucide-react";

/**
 * Downloads — the procurement-grade landing page for the Kojie Field
 * Toolkit Windows installer. Two audiences:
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
};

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
    title: "Code-signed by Brown Federal Services",
    desc: "Release installer is signed with an Authenticode certificate. Verify with `signtool verify /pa /v` before deployment.",
  },
  {
    icon: HardDrive,
    title: "User-profile install, no admin required",
    desc: "Installs to %LOCALAPPDATA% by default. No registry writes outside HKCU. No services. Can be removed cleanly via Add/Remove Programs.",
  },
];

export default function Downloads() {
  const [sha256Copied, setSha256Copied] = useState(false);

  useEffect(() => {
    document.title = "Downloads — Kojie Field Toolkit for Windows";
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
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="border-b border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-700/50 bg-emerald-900/30 px-3 py-1 text-xs font-medium text-emerald-300">
                <WifiOff className="h-3.5 w-3.5" />
                Designed for air-gapped & firewalled networks
              </div>
              <h1 className="text-4xl font-bold leading-tight lg:text-5xl">
                Kojie Field Toolkit
                <span className="block text-2xl font-normal text-slate-400 lg:text-3xl">
                  for Windows — 100% offline, procurement-ready
                </span>
              </h1>
              <p className="mt-6 text-lg text-slate-300">
                When your workers can't reach the web app — DOE laptops,
                NRC sites, secure facilities, classified networks — install
                the whole calculator suite locally. Same tools, same
                formulas, zero internet required.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <a
                  href={RELEASE.installer.url}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400"
                  data-testid="link-download-installer"
                >
                  <Download className="h-5 w-5" />
                  Download installer ({RELEASE.installer.sizeMb} MB)
                </a>
                <a
                  href={RELEASE.portable.url}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 font-semibold text-slate-100 transition hover:border-slate-500"
                  data-testid="link-download-portable"
                >
                  <HardDrive className="h-5 w-5" />
                  Portable .exe (no install)
                </a>
              </div>

              <div className="mt-4 text-xs text-slate-500">
                Version {RELEASE.version} · Released {RELEASE.date} ·
                Windows 10/11 x64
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
                  <dt className="text-slate-500">Authenticode publisher</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-300">
                    Brown Federal Services
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Verify command</dt>
                  <dd className="mt-1 rounded bg-slate-950 p-2 font-mono text-xs text-slate-300">
                    signtool verify /pa /v "{RELEASE.installer.name}"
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
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <DeployCard
            title="Per-user install"
            steps={[
              "Worker downloads the installer over any unblocked network (home, hotspot, hotel).",
              "Runs the installer — installs to %LOCALAPPDATA%, no admin prompt.",
              "Launches from Start Menu or desktop. Never needs internet again.",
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
        </div>
      </section>

      <footer className="border-t border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-6xl px-6 py-8 text-xs text-slate-500">
          Kojie Field Toolkit is a product of Brown Federal Services /
          Kojie. © 2026. macOS and Linux builds available on request.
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
