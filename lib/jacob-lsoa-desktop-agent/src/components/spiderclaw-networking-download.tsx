import { Apple, ChevronRight, Download, Monitor, Network, Terminal } from 'lucide-react';

const GRID = '/guardianposse-grid';
const KIT = 'spiderclaw-install-kit-1.0.0';
const KIT_URL = `${GRID}/downloads/spiderclaw/${KIT}.kit`;
const platforms = [
  {
    name: 'Linux',
    icon: Terminal,
    status: 'Evaluation kit available',
    target: 'Dedicated x86_64 or ARM64 host · systemd',
    text: 'Download the kit and checksum together. Verify the archive, extract it, then run the media check without sudo. This starts nothing.',
    command: `sha256sum -c ${KIT}.tar.gz.sha256\ntar -xzf ${KIT}.tar.gz\ncd ${KIT}\nbash install-spiderclaw.sh --verify-media`,
  },
  {
    name: 'Windows',
    icon: Monitor,
    status: 'Approved native runtime required',
    target: 'Windows x86_64 · PowerShell 5.1+',
    text: 'From the approved Sovereign Package source, preview the installation first. Activation needs separately approved Windows-native SpiderClaw media. The Jacob ZIP is not that runtime.',
    command: '& .\\scripts\\offline\\install-sovereign-package.ps1 -Mode offline -Component spiderclaw -PlanOnly',
  },
  {
    name: 'macOS',
    icon: Apple,
    status: 'Integrated with the Mac Hub',
    target: 'Apple Silicon · existing Hub installation',
    text: 'Use SpiderClaw through the existing Guardian Posse Hub. Check against its confirmed local HTTP API port; do not install a second service.',
    command: 'node scripts/offline/collect-mac-hub-live-preflight.mjs --port "${GP_CONFIRMED_HUB_HTTP_PORT:?Set the confirmed local HTTP Hub port}"',
  },
];

export function SpiderClawNetworkingDownload() {
  return (
    <article aria-labelledby="spiderclaw-networking-title" className="min-w-0 rounded-lg border border-sky-400/20 bg-sky-400/[0.04] p-5 sm:p-6">
      <div className="mb-2 flex items-center gap-2 font-mono text-xs tracking-widest text-sky-300">
        <Network aria-hidden="true" className="h-4 w-4" /> LAYER 3 · COMPLIANCE EVIDENCE
      </div>
      <h3 id="spiderclaw-networking-title" className="text-2xl font-bold">SpiderClaw Networking Agent</h3>
      <p className="mt-2 text-sm leading-relaxed text-white/65">
        Review approved IP routing evidence, explain what is missing, and prepare a traceable handoff for a human reviewer.
      </p>
      <div className="my-4 flex flex-wrap gap-2">
        <a href={KIT_URL} download={`${KIT}.tar.gz`} className="inline-flex items-center gap-2 rounded border border-sky-400/35 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-400/15">
          <Download aria-hidden="true" className="h-4 w-4" /> Download Linux kit
        </a>
        <a href={`${KIT_URL}.sha256`} download={`${KIT}.tar.gz.sha256`} className="rounded border border-white/20 px-3 py-2 text-xs text-white/75 hover:bg-white/10">
          Download SHA-256
        </a>
      </div>
      <div className="divide-y divide-white/10 rounded border border-white/10">
        {platforms.map(({ name, icon: Icon, status, target, text, command }) => (
          <details key={name} className="p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              <Icon aria-hidden="true" className="mr-1 inline h-4 w-4 text-sky-300" /> {name}
              <span className="ml-2 text-xs font-normal text-sky-200">{status}</span>
            </summary>
            <p className="mt-2 text-xs text-white/65">{target}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{text}</p>
            <pre className="mt-2 whitespace-pre-wrap break-all rounded bg-black/35 p-2 font-mono text-xs text-sky-100">{command}</pre>
          </details>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-white/65">
        <strong className="text-white/90">First skills in development:</strong> routing evidence inventory, approved-baseline comparison, and evidence custody review. The kit does not ship these skills as qualified capabilities. No network changes or assessment findings.
      </p>
      <a href={`${GRID}/spiderclaw-standalone`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-300 hover:text-sky-100">
        Full SpiderClaw setup and verification <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </a>
    </article>
  );
}
