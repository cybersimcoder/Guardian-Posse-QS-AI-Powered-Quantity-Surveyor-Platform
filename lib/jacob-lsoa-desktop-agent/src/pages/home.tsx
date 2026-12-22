import { useState, type FormEvent } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { SpiderClawNetworkingDownload } from '@/components/spiderclaw-networking-download';
import { JacobCharacter } from '../../../../lib/brand-tokens/src/JacobCharacter';
import { workspaceHref } from '../lib/workspace-href';
import releaseCatalogue from '../../../../config/gpjacob-release-catalogue.json';

const panel = 'rounded-xl border border-white/10 bg-white/[0.03] p-5';
const section = 'mx-auto max-w-5xl px-6 py-14 md:px-10';
const eyebrow = 'mb-3 font-mono text-xs tracking-widest text-emerald-300';

const capabilities = [
  { name: 'Bring Your Own Model', status: 'Implemented in native source',
    detail: 'Select an installed loopback Ollama model, review its exact tag and reported SHA-256, and ask a local question. Jacob blocks missing or changed identities and does not fall back to cloud inference.' },
  { name: 'Local Machine Governor', status: 'Implemented in native source',
    detail: 'Model selection is a native, one-time approval. The app records the exact scope, policy, installation-operator role, time and outcome in its keyed local ledger. Verify a receipt without repeating the action. Advice never grants permission. This is not operating-system-wide enforcement.' },
  { name: 'Guardian Hub', status: 'Optional native connection',
    detail: 'From the installed app, opt in to session registration and completed-chat receipt metadata sync. A registration does not attest the machine or prove the desktop GUI is running. Local model selection receipts stay local.' },
  { name: 'CMMC assessment preparation', status: 'Advisory references only',
    detail: 'Jacob can use bounded local excerpts to help identify published requirements and prepare for human review. A model answer or local receipt does not establish control satisfaction, assessor credentials or certification.' },
  { name: 'SpiderClaw', status: 'Separate evidence source',
    detail: 'SpiderClaw collects network evidence separately. Jacob does not install it, use network observations as authority, or claim comprehensive Pi or LAN visibility.' },
  { name: 'Passive Pi Inventory', status: 'Tested with fixtures · hardware not witnessed',
    detail: 'With approval, SpiderClaw reads signed Pi telemetry already retained by the local Hub. Jacob reviews the approved snapshot and distinguishes enrolled identity from fresh or stale observations. The Hub records the approved snapshot and Jacob’s acknowledgment separately. This workflow does not scan, capture packets, send commands, or sync to the cloud.' },
  { name: 'Other AI providers and Microsoft 365', status: 'Unavailable in Jacob',
    detail: 'LM Studio, GPT4All, OpenAI-compatible endpoints, OpenAI, Anthropic, Gemini and Microsoft 365 are not supported by the native flow on this page. There is no cloud key setup or Microsoft Graph activation.' },
  { name: 'Zapier and MCP', status: 'Operator-run tests recorded · bounded native support',
    detail: 'An operator-run native Catch Hook test returned HTTP 200, and an approved loopback MCP read returned the expected synthetic result. Downstream Zap completion is operator-reported, not independently inspected. The web console remains planning-only. No automatic server discovery, general MCP support, production workflow qualification, or released connector build is claimed.' },
  { name: 'White-label handoff', status: 'Unavailable through Composer',
    detail: 'Composer does not provide a branded Jacob installer or a first-launch key wizard.' },
];

const bootstrap = [
  { label: 'macOS · Linux · Raspberry Pi', file: 'lsoa-install.sh', url: 'install.sh', command: 'bash ./lsoa-install.sh' },
  { label: 'Windows PowerShell', file: 'lsoa-install.ps1', url: 'install.ps1', command: '.\\lsoa-install.ps1' },
];

const targets = [
  { name: 'Apple Silicon macOS', detail: 'Target for native acceptance. Require a signed and notarized release, then witness GUI, model, approval and restart checks on that exact build.' },
  { name: 'Windows and Linux', detail: 'Platform-specific packaging paths exist, but this workflow has not been qualified on those targets. Bootstrap availability is not desktop support.' },
  { name: 'Other targets', detail: 'No verified Jacob desktop build is offered here for Intel macOS, Raspberry Pi or other targets.' },
];

export default function Home() {
  const API_PATH = workspaceHref('/api');
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState('');
  const selectedPlatform = typeof window !== 'undefined'
    ? (new URLSearchParams(window.location.search).get('platform')?.toLowerCase() ?? '')
    : '';
  const desktopPlatforms = releaseCatalogue.roles['jacob-desktop'].platforms;

  async function requestInfo(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch(`${API_PATH}/lsoa/early-access`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ launchEmail: email.trim() }),
      });
      if (!response.ok) throw new Error('Contact request failed');
      setEmail('');
      toast({ title: 'Contact request recorded', description: 'This does not enroll, connect, or install Jacob.' });
    } catch {
      toast({ title: 'Could not record the request', description: 'Contact kojie@guardianposse.com directly.', variant: 'destructive' });
    } finally { setSending(false); }
  }

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(command);
    } catch {
      toast({ title: 'Could not copy the command', description: 'Select and copy the command shown.', variant: 'destructive' });
    }
  }

  return <div className="min-h-screen bg-[#070a0d] text-white">
    <header className="border-b border-white/10 bg-[radial-gradient(ellipse_at_top,rgba(0,200,140,0.12),transparent_67%)]">
      <div className="mx-auto grid max-w-5xl items-center gap-10 px-6 py-16 md:grid-cols-[1fr_auto] md:px-10 md:py-20">
      <div>
        <p className={eyebrow}>GUARDIAN POSSE · LOCAL SOVEREIGN OPERATOR AGENT</p>
        <p className="mb-5 rounded-lg border border-amber-300/35 bg-amber-300/10 px-4 py-3 text-sm text-amber-100" data-testid="desktop-release-status">
          Release candidate · Signed full-app download is not available here. Mac preview requests are assisted; prerequisite scripts below are not the desktop app.
        </p>
        <h1 className="mb-6 text-5xl font-bold tracking-tight md:text-7xl">
          Meet Jacob.<br /><span className="text-emerald-400">Your Sovereign Desktop Agent.</span>
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-white/70">
          Turn project questions into practical checklists, understand local reference material, and review approved SpiderClaw reports with your own Ollama model.
          Jacob helps you prepare the next step; you review the model identity and approve supported actions through the native governor.
        </p>
        <nav aria-label="Jacob product links" className="mt-8 flex flex-wrap items-center gap-4">
          <Button asChild className="bg-emerald-400 font-semibold text-black hover:bg-emerald-300">
            <a href="#install">View desktop install steps <ArrowRight className="ml-2 size-4" /></a>
          </Button>
          <a href={workspaceHref('/sovereign-desktop-agent')} className="text-sm text-emerald-200 underline underline-offset-4">Product architecture</a>
          <a href={workspaceHref('/lsoa-dashboard')} className="text-sm text-emerald-200 underline underline-offset-4">Guardian Hub</a>
          <a href={workspaceHref('/lsoa-desktop-agent/console')} data-testid="link-console" className="text-sm text-emerald-200 underline underline-offset-4">Web planning console</a>
        </nav>
      </div>
      <figure className="mx-auto flex flex-col items-center md:mx-0">
        <JacobCharacter pose="introduce" size={260} loading="eager" data-testid="img-jacob-hero" />
        <figcaption className="mt-5 max-w-[16rem] rounded-xl border border-emerald-300/25 bg-emerald-300/[0.06] px-4 py-3 text-sm leading-relaxed text-white/80">
          "Hi, I'm Jacob. I'll help you work with your local model and understand the next step. You make the call."
        </figcaption>
      </figure>
      </div>
    </header>

    <section id="readiness" className={`${section} border-b border-white/10`} aria-labelledby="readiness-heading">
      <p className={eyebrow}>DEVICE READINESS</p>
      <h2 id="readiness-heading" className="text-3xl font-bold">Check readiness in the desktop app.</h2>
      <p role="status" className="my-4 font-semibold text-amber-300">Desktop check required · device status not inspected here</p>
      <p className="max-w-3xl text-white/65">Open your approved Jacob build to review the local model, connection and receipts. This public page does not inspect your device. “Implemented” describes native source; “verified” requires current evidence for your device and exact build. Older evidence or a browser handoff alone does not establish readiness.</p>
    </section>

    <section id="capabilities" className={section} aria-labelledby="capabilities-heading">
      <p className={eyebrow}>CAPABILITY STATUS</p>
      <h2 id="capabilities-heading" className="mb-6 text-3xl font-bold">What you can do with Jacob</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {capabilities.map(({ name, status, detail }) => <article className={panel} key={name}>
          <p className="text-xs font-mono uppercase text-emerald-300">{status}</p>
          <h3 className="my-2 text-xl font-semibold">{name}</h3>
          <p className="text-sm leading-relaxed text-white/70">{detail}</p>
        </article>)}
      </div>
    </section>

    <section id="install" className={`${section} border-y border-white/10`} aria-labelledby="install-heading">
      <p className={eyebrow}>DESKTOP INSTALLATION · {releaseCatalogue.releaseId.toUpperCase()}</p>
      <h2 id="install-heading" className="mb-3 text-3xl font-bold">Install and verify Jacob on your desktop</h2>
      <p className="mb-6 text-white/70">Start with your software administrator’s approved media, checksum manifest and release instructions. Jacob and Jill are agent choices inside this same unified application. This page provides platform-specific installation guidance rather than approved desktop-binary downloads. Confirm the publisher’s signing identity as well as the checksum before installing.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {desktopPlatforms.map((platform) => {
          const highlighted = selectedPlatform === platform.id;
          return <article
            key={platform.id}
            data-testid={`desktop-platform-${platform.id}`}
            className={`${panel} ${highlighted ? 'border-emerald-400/70 bg-emerald-400/[0.08]' : ''}`}
          >
            <p className="text-xs font-mono uppercase text-emerald-300">{platform.availabilityLabel}</p>
            <h3 className="my-2 text-lg font-semibold">{platform.label} ({platform.architectures.join(' / ')})</h3>
            <p className="mb-2 text-xs font-mono text-white/55">{platform.sourceIdentity}</p>
            <p className="text-sm leading-relaxed text-white/70">{platform.publisherVerification.note}</p>
            <p className="mt-2 text-xs text-white/55">Verification: {platform.publisherVerification.method} · Integrity: {platform.integrity.status}</p>
          </article>;
        })}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {targets.map(({ name, detail }) => <article className={panel} key={name}>
          <h3 className="mb-2 font-semibold">{name}</h3><p className="text-sm leading-relaxed text-white/70">{detail}</p>
        </article>)}
      </div>
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-white/70">
        <li>Verify the release before installing. Start a local Ollama runtime with cloud features disabled and an installed local model.</li>
        <li>Open Jacob, select the model, compare the full fingerprint and approve it in the native dialog. Then send a local question.</li>
        <li>Verify the selection receipt in Local Machine Governor. Relaunch and check the selection and receipt again. A successful chat is not permission to run another action.</li>
        <li>Connecting to a local GPJacob Reporting Hub? Complete the Hub’s offline first-user local administrator setup at <code>/local-account</code>, then pair from Jacob Desktop (local LAN or optional approved VPN).</li>
      </ol>
    </section>

    <section id="download" className={section} aria-labelledby="download-heading">
      <p className={eyebrow}>ENVIRONMENT PREPARATION</p>
      <h2 id="download-heading" className="mb-3 text-3xl font-bold">Optional prerequisite scripts</h2>
      <p className="mb-6 text-white/70">These scripts are not the Jacob app. Review them before running. The Jacob bootstrap prepares model and configuration prerequisites; it does not install or start the native app. No qualified signed full-app build is offered here: Apple Silicon macOS is a candidate pending exact-build runtime checks, Developer ID notarization and clean-target acceptance, and Windows remains unqualified. For an assisted Mac preview, contact <a className="underline" href="mailto:kojie@guardianposse.com">kojie@guardianposse.com</a>. Installing a full Hub? Follow the <a className="underline" href={workspaceHref('/full-hub-install')}>operator manual</a>.</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <article id="public-release" className={panel}>
          <h3 id="jacob-download-title" className="mb-3 text-xl font-semibold">Jacob · public bootstrap only</h3>
          {bootstrap.map(({ label, file, url, command }) => <div key={file} className="border-t border-white/10 py-4">
            <p className="mb-2 text-sm font-medium">{label}</p>
            <code className="block break-all text-sm text-white/70">{command}</code>
            <div className="mt-2 flex flex-wrap gap-3 text-sm text-emerald-300">
              <a className="inline-flex items-center gap-2 underline" href={`${API_PATH}/lsoa/${url}`} download={file}><Download className="size-4" /> Download {file}</a>
              <button type="button" className="underline" onClick={() => void copy(command)}>{copied === command ? 'Copied' : 'Copy command'}</button>
            </div>
          </div>)}
        </article>
        <SpiderClawNetworkingDownload />
      </div>
    </section>

    <section id="launch" className={`${section} border-t border-white/10`} aria-labelledby="launch-heading">
      <h2 id="launch-heading" className="text-3xl font-bold">Request setup information</h2>
      <p className="my-4 text-white/70">Use the native app’s Hub Connection panel to connect to a Hub you control. This contact form only records your request; it does not create a session or issue credentials.</p>
      <form onSubmit={requestInfo} className="flex max-w-xl flex-col gap-3 sm:flex-row">
        <Input type="email" required aria-label="Email address" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} className="border-white/20 bg-white/5" />
        <Button type="submit" disabled={sending} className="bg-emerald-400 text-black hover:bg-emerald-300">{sending ? 'Sending…' : 'Request information'}</Button>
      </form>
    </section>

    <footer className="border-t border-white/10 p-6 text-center text-sm text-white/65">
      Guardian Posse · Jacob <span aria-hidden="true">·</span> <a className="underline" href={workspaceHref('/products')}>Product catalogue</a> <span aria-hidden="true">·</span>{' '}
      <a className="underline" href="mailto:kojie@guardianposse.com">Contact Guardian Posse</a>
    </footer>
  </div>;
}
