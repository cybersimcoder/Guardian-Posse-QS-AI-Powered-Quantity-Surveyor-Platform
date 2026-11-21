import { useEffect, useState } from "react";
import { getApiBase } from "@/lib/api";
import { FullHubOperationsGuide } from "./FullHubOperationsGuide";
import { InstallationStart } from "./InstallationStart";
import { useLocation } from "wouter";
import { hubInstallCommands, hubSourceRepository } from "@/lib/hubInstallationCopy";

type Delivery = {
  schema: string;
  kind: string;
  status: string;
  completeSourceCheckoutRequired: boolean;
  nativeReleaseIncluded: boolean;
  independentReleaseSignatureVerified: boolean;
  files: { name: string; bytes: number; sha256: string }[];
};

export function FullHubInstallFlow({ apiBase }: { apiBase: string }) {
  const endpoint = `${apiBase}/api/kojie/full-hub`;
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setDelivery(null);
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw Error("Delivery unavailable");
        const value = await response.json() as Delivery;
        if (value.schema !== "gp.full-hub.delivery.v1" || value.kind !== "SOURCE_INSTALLER_TOOLS" ||
            !value.completeSourceCheckoutRequired || value.nativeReleaseIncluded ||
            value.independentReleaseSignatureVerified || value.status !== "TARGET_ACCEPTANCE_REQUIRED" ||
            !Array.isArray(value.files) || value.files.length !== 3 ||
            !["install-mac-hub.sh", "check-full-hub-links.mjs", "FULL_HUB_INSTALL.md"].every(name =>
              value.files.some(file => file?.name === name && /^[a-f0-9]{64}$/.test(file.sha256) &&
                Number.isSafeInteger(file.bytes) && file.bytes > 0))) {
          throw Error("Unexpected delivery contract");
        }
        if (!controller.signal.aborted) setDelivery(value);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [endpoint, attempt]);
  const downloadUrl = (name: string) =>
    `${endpoint}/${name}?sha256=${delivery?.files.find(file => file.name === name)?.sha256}`;

  return <section data-testid="full-hub-install-flow" className="min-w-0 space-y-5 text-base leading-relaxed text-slate-300">
    <h3 className="text-xl font-semibold text-emerald-300">Mac Hub: prepare, install, and verify</h3>
    <p>Use the maintained installer from a reviewed, complete source checkout. It selects local
      authentication and full-platform startup. No Clerk key or cloud sign-in is required for
      supported local workflows. This replaces the older Node 20/nginx bootstrap for this path.</p>
    <div data-testid="full-hub-live-branch-process" className="rounded-lg border border-slate-700 p-3 space-y-2">
      <h4 className="text-lg font-semibold text-emerald-300">Start with an approved source checkout</h4>
      <p>Canonical source: <code>{hubSourceRepository}</code>, protected <code>master</code>—not the separate production repository’s main.
        Read the numbered installation guide before copying commands. Verify GitHub checks, approve the full commit
        and stage it in a new, unoccupied Home folder; stop if the branch advances.</p>
      <pre className="overflow-x-auto rounded bg-slate-950 p-3 text-sm">{hubInstallCommands.liveBranch}</pre>
      <p>This read-only branch query does not download or approve source. Use the guide’s complete pinned-download procedure.
        Set GP_SOURCE_ROOT and GP_APPROVED_COMMIT there; never paste credentials into a clone URL.</p>
      <p>Choose fresh installation or existing-Hub migration. Existing Hub: retain a tested database recovery point,
        approve downtime and stop only the owned runtime before migration. Keep nginx, keys and Pi identities unchanged.</p>
      <p>The installer attempts service startup. Do not start a second supervisor.
        Verify all applications and retained records, Nucleus/SpiderClaw, Pi continuity, reboot and recovery before acceptance.</p>
    </div>
    <div data-testid="full-hub-prerequisite-automation" className="rounded-lg border border-slate-700 p-3 space-y-2">
      <h4 className="font-semibold text-emerald-300">Prerequisites are scripted</h4>
      <p>Online Mac installation provisions missing Homebrew, Apple build tools, Node.js 22+,
        pinned user-scoped pnpm 10.26.1, PostgreSQL and Ollama. Compatible existing tools
        are reused; global Node links and shell profiles are not replaced.
        Approve native macOS or administrator prompts when requested.</p>
      <p>For a disconnected installation, prepare this same Mac and checkout while connected:</p>
      <pre className="overflow-x-auto rounded bg-slate-950 p-3 text-sm">{hubInstallCommands.prepareOffline}</pre>
      <p>Then use the pinned strict-offline installation command for the applicable fresh/migration path. Missing offline prerequisites
        remain explicit blockers, never permission for a network fallback. Preparation is not installation
        or production acceptance. The downloadable guide contains the numbered SOP and configuration-management checklist.</p>
    </div>
    <div data-testid="full-hub-script-selection" className="rounded-lg border border-slate-700 p-3 space-y-2">
      <h4 className="font-semibold text-emerald-300">Which script should I use?</h4>
      <p>The maintained full Mac installer is <code>scripts/offline/install-mac-hub.sh</code>.
        From an approved fresh Mac source root, <code>bash scripts/offline/install.sh</code>
        now delegates to that installer with <code>--full-platforms</code>.
        Configured/legacy checkouts retain their existing generic setup behavior;
        <code> start.sh</code> starts an already configured runtime and is not an upgrade command.</p>
      <p className="text-amber-200">If install-mac-hub.sh is absent on your Mac, its checkout is
        missing the maintained source. Downloading one script does not update that checkout.
        Do not run a full install or start a second stack over the working Hub.
        Preserve the existing source, database, gateway and keys; use the approved migration/cutover process.</p>
      <pre className="overflow-x-auto rounded bg-slate-950 p-3 text-sm">{`# Read-only checks from your complete repository root:
test -f scripts/offline/install-mac-hub.sh && echo "Mac Hub installer present"
bash scripts/offline/install-mac-hub.sh --help
bash scripts/offline/install.sh --full-hub --help`}</pre>
    </div>
    <div className="rounded-lg border border-amber-800/50 bg-amber-950/20 p-3 text-amber-200">
      Source installer tools—not a signed, self-contained Mac release. Preserve the working Hub,
      database, keys and existing Pi identities. Target installation and workflow acceptance remain required.
    </div>
    {error ? <div role="alert">
      Installation downloads are unavailable. No stale or partial package is offered.
      <button className="ml-2 underline" onClick={() => setAttempt(x => x + 1)}>Retry</button>
    </div> : !delivery ? <p role="status">Checking installation downloads…</p> : <>
      <div className="flex flex-wrap gap-3">
        <a className="text-emerald-300 underline" href={downloadUrl("install-mac-hub.sh")} download>Native installer source</a>
        <a className="text-emerald-300 underline" href={downloadUrl("check-full-hub-links.mjs")} download>Read-only link checker</a>
        <a className="text-emerald-300 underline" href={downloadUrl("FULL_HUB_INSTALL.md")} download>Installation and Pi acceptance guide</a>
        <a className="text-emerald-300 underline" href={`${endpoint}/SHA256SUMS`} download>SHA-256 checksums</a>
      </div>
      <ol className="list-decimal space-y-3 pl-5">
        <li>Stage the approved source separately. Confirm the target, source identity,
          recovery approval and online/offline mode. The online installer provisions missing prerequisites;
          disconnected targets use the connected preparation step first.</li>
        <li>Compare the installer bytes in that source checkout with the download metadata:
          <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2">shasum -a 256 scripts/offline/install-mac-hub.sh</pre>
          <p className="mt-1 break-all font-mono text-[10px]">
            Expected SHA-256: {delivery.files.find(file => file.name === "install-mac-hub.sh")?.sha256}
          </p>
          <p>A matching checksum is not an independent release signature or whole-source verification.</p>
        </li>
        <li>After source/recovery approval, choose the applicable command in the starting section.
          For a fresh online Mac only:
          <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2">{hubInstallCommands.freshOnline}</pre>
          <p>An existing Hub must instead use the separately approved migration path. Use the approved port/network/model options.
            Do not overwrite an occupied gateway or runtime. A successful installer is not physical acceptance.</p>
        </li>
        <li>After launch, check every full-platform listener:
          <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2">{hubInstallCommands.checkLinks}</pre>
          <p>Set GP_API_PORT and GP_GUARDIAN_PORT from the commissioned configuration. A page responding
            does not verify login, save/reload, governance or Pi presence.</p>
        </li>
      </ol>
    </>}
    <p>Integrated SpiderClaw and Nucleus require their own target evidence. Existing Sovereign Pi 1
      and pentesting/HAK5 Pi 2 retain separate credentials, roles and signed heartbeat checks.
      Cloud-owned records and unsupported offline integrations remain restricted.</p>
    <FullHubOperationsGuide />
  </section>;
}

/** Public, read-only installation information; never a private Kojie identity bypass. */
export function FullHubInstallPage() {
  const [, setLocation] = useLocation();
  return <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
    <header className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">Guardian Posse · Setup</p>
      <h1 className="text-4xl font-semibold sm:text-5xl">What are you setting up?</h1>
      <p className="max-w-2xl text-lg leading-relaxed text-slate-300">Jacob runs on your desktop. Kojie Hub is a separate installation for the Hub and its linked applications.</p>
      <nav aria-label="Installation paths" className="grid gap-3 sm:grid-cols-2">
        <a href="/lsoa-desktop-agent/#install" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 hover:bg-emerald-500/15">
          <span className="block text-xl font-semibold text-emerald-200">Install Jacob</span>
          <span className="mt-1 block text-base text-slate-300">Desktop setup for Windows, macOS, or Linux.</span>
        </a>
        <a href="#hub-setup" className="rounded-xl border border-slate-700 p-4 hover:bg-slate-800/70">
          <span className="block text-xl font-semibold text-slate-100">Set up Kojie Hub</span>
          <span className="mt-1 block text-base text-slate-300">Choose Hub hardware and follow the platform guide.</span>
        </a>
      </nav>
    </header>
    <section id="hub-setup" className="scroll-mt-24">
      <InstallationStart
        onOpenAdvanced={() => setLocation("/kojie?workspace=pi-scripts")}
        macFlow={<FullHubInstallFlow apiBase={getApiBase()} />}
      />
    </section>
  </main>;
}
