import { useState } from "react";
import contract from "../../../../config/hub-installation-contract.json";

type Profile = { label: string; description: string; platform?: string; arch?: string; requiredComponents?: string[]; requiredEvidence?: string[]; installer?: string | null };
const phases = contract.phases as { id: string; title: string; description: string }[];
const profiles = contract.profiles as Record<string, Profile>;
const downloads = [
  ["/guardianposse-grid/field-toolkit/hub-workflow.mjs", "hub-workflow.mjs", true],
  ["/guardianposse-grid/field-toolkit/hub-installation-contract.json", "hub-installation-contract.json", true],
  ["/guardianposse-grid/field-toolkit/HUB-INSTALLATION-RUNBOOK.md", "HUB-INSTALLATION-RUNBOOK.md", true],
  ["/guardianposse-grid/field-toolkit/DATA-CENTER-PCM-PATHS.md", "DATA-CENTER-PCM-PATHS.md", true],
] as const;
const wf = {
  verify: (p: string) => `node "\${GP_SOURCE_ROOT:?Set the verified root}/scripts/offline/hub-workflow.mjs" verify --root "$GP_SOURCE_ROOT" --profile ${p} --json`,
  plan: (p: string) => `node "\${GP_SOURCE_ROOT:?Set the verified root}/scripts/offline/hub-workflow.mjs" plan --action install --root "$GP_SOURCE_ROOT" --profile ${p} --api-url "\${GP_API_URL:?Use the commissioned API URL ending in /api}" --json`,
};

const commands = {
  agentCheck: `node "\${GP_SOURCE_ROOT:?Set the installed root}/scripts/offline/hub-agent-check.mjs" --root "$GP_SOURCE_ROOT" --api-url "\${GP_API_URL:?Use the commissioned API URL ending in /api}" --json`,
  agentCheckNoUrl: `node "\${GP_SOURCE_ROOT:?Set the installed root}/scripts/offline/hub-agent-check.mjs" --root "$GP_SOURCE_ROOT" --json`,
  open: `/usr/bin/open "http://localhost:5173/spiderclaw-agent-hub?tab=status"
/usr/bin/open "http://localhost:5173/hub-governance"
/usr/bin/open "http://localhost:5173/pcm4-stack"
/usr/bin/open "http://localhost:5173/gp-rtos-ai"`,
  lsoa: "pnpm --filter @workspace/lsoa-agent run dev",
  status: `curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/status
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/status`,
  observe: `curl --fail --silent --show-error --max-time 30 \\
  -H 'Content-Type: application/json' \\
  -d '{"source":"native-host-telemetry","verifyRoundtrip":true}' \\
  http://127.0.0.1:7340/encode`,
  prepare: "bash scripts/offline/build-codebook.sh",
  load: `# Approved manual profile only; automatic Hub service must not be loaded.
(cd "\${GP_SOURCE_ROOT:?Set the verified installed root}" &&
# Set this to the digest from the separately approved artifact/receipt.
printf 'Independently approved codebook digest: '
IFS= read -r NUCLEUS_CODEBOOK_APPROVED_DIGEST
export NUCLEUS_CODEBOOK_APPROVED_DIGEST
node -e 'const c=require("./.nucleus/codebook.json"); if(!/^[a-f0-9]{64}$/i.test(process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST||"") || c.artifactDigest !== process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST) process.exit(1)' &&
bash scripts/offline/start.sh)`,
};

function Command({ text }: { text: string }) {
  return <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-sm leading-relaxed text-slate-200">{text}</pre>;
}

function ConsolidatedWorkflow() {
  const keys = Object.keys(profiles);
  const [sel, setSel] = useState(keys[0]);
  const prof = profiles[sel];
  return <section className="space-y-3 rounded-lg border border-emerald-800/50 p-4" data-testid="hub-consolidated-workflow" aria-labelledby="hub-workflow-heading">
    <h3 id="hub-workflow-heading" className="font-semibold text-emerald-300">Consolidated installation workflow</h3>
    <p>One explicit, evidence-bound workflow for Hub operators and their agents, replacing days of manual repair commands. The contract is machine-readable; it is not a signature or compliance certificate.</p>
    <div role="group" aria-label="Profile" className="flex flex-wrap gap-2" data-testid="hub-profile-choices">
      {keys.map(k => <button key={k} type="button" aria-pressed={sel === k} onClick={() => setSel(k)}
        className={"rounded border px-3 py-1 " + (sel === k ? "border-emerald-400 text-emerald-200" : "border-slate-600")}>{profiles[k].label}</button>)}
    </div>
    <div data-testid="hub-profile-detail" className="rounded border border-slate-700 p-3">
      <p>{prof.description}</p>
      <p className="mt-1 text-xs">Selection is local to this page and changes nothing. {prof.platform ? "Platform: " + prof.platform + ". " : ""}{prof.arch ? "Arch: " + prof.arch + "." : ""}</p>
      {prof.requiredComponents?.length ? <p className="mt-1 text-xs">Components: {prof.requiredComponents.join(", ")}</p> : null}
      {prof.requiredEvidence?.length ? <p className="mt-1 text-xs">Required evidence: {prof.requiredEvidence.join(", ")}</p> : null}
    </div>
    <ol className="list-decimal space-y-1 pl-5" data-testid="hub-workflow-phases">
      {phases.map(ph => <li key={ph.id}><strong>{ph.title}.</strong> {ph.description}</li>)}
    </ol>
    <h4 className="font-semibold">Read-only verify</h4>
    <Command text={wf.verify(sel)} />
    <p>Fleet: <code>--profile hub-and-pis</code></p>
    <Command text={wf.verify("hub-and-pis")} />
    <p>verify is READ-ONLY: it does not install, restart, enroll, scan or certify. Missing release, native or governance evidence blocks production acceptance; required native evidence that was not witnessed is reported NOT_RUN. Verification is not production certification, and it does not mean every acceptance adapter is automated. No active pentesting runs from verification.</p>
    <h4 className="font-semibold">Mutations are plan-first</h4>
    {prof.installer ? <Command text={wf.plan(sel)} /> : <p>This is a read-only qualification profile; it does not offer an installation action.</p>}
    <p>Use the source coordinates from the pinned master procedure and the actual commissioned API URL; do not guess ports.
      Planning writes nothing. A change needs a reviewed plan plus exact hash approval by the owner; no execute command is offered here.</p>
    <ul className="list-disc space-y-1 pl-5">
      <li>Existing installations are not fresh installs. Automatic Mac profile: use the registered service.
        Use start.sh only for an approved manual profile with that service not loaded, from the established root.</li>
      <li>Update uses a separately staged candidate and the existing native --migrate-from with accepted recovery; never overwrite the current working tree.</li>
      <li>Pi1 and pentest Pi2 identities and keys are preserved; there is no standalone SpiderClaw Pi assignment.</li>
      <li>The Desktop 500 remains a blocker.</li>
    </ul>
    <ul className="list-disc pl-5" data-testid="hub-workflow-downloads">
      {downloads.map(([href, name]) => <li key={name}><a className="text-emerald-300 underline" href={href} download={name}>Download {name}</a></li>)}
    </ul>
    <p>Review downloads before running; do not pipe them into a shell.</p>
  </section>;
}

/** Instructions only: no local requests, startup, approval or relay mutations. */
export function FullHubOperationsGuide() {
  return <section data-testid="full-hub-operations-guide" className="min-w-0 space-y-6 text-base leading-relaxed text-slate-300">
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">Guardian Posse · Operations</p>
      <h2 className="text-2xl font-semibold text-slate-100">After installation: operate and verify the full Hub</h2>
      <p>Start with the read-only check. Use the detailed procedures below only for the work you’ve approved.</p>
      <a href="#hub-read-only-check" className="inline-block text-emerald-300 underline underline-offset-4">Go to the read-only check</a>
    </header>
    <div className="rounded-lg border border-amber-800/50 bg-amber-950/20 p-4 text-amber-200">
      These are operator instructions, not live acceptance results. Run repository commands on the
      physical Mac from the reviewed complete repository root—not from your home folder or this
      cloud workspace. Ports below are defaults; use the installed configuration. The existing Mac
      may use API port 18080 behind nginx on 8080. Do not replace that gateway, launch duplicate
      services, rerun the installer, or restart the shared Hub to diagnose a missing codec.
    </div>

    <ConsolidatedWorkflow />

    <section className="space-y-3" data-testid="full-hub-agent-sequence" aria-labelledby="agent-sequence-heading">
      <h3 id="agent-sequence-heading" className="font-semibold text-emerald-300">Agent-readable sequence: prerequisites, check, approved change, verify, recover</h3>
      <p>Follow in order. Stop at the first missing prerequisite. Never rerun the installer blindly and never move to a different port because one is occupied.</p>
      <ol className="list-decimal space-y-3 pl-5">
        <li><strong>Prerequisites.</strong> A reviewed complete checkout at an absolute path, Node.js 22+, pnpm 10.26.1, and a recorded owner/profile approval. Decide which case applies:
          <ul className="list-disc pl-5 mt-1">
            <li><strong>Existing working installation:</strong> preserve it. Use the read-only check, then only an approved update or recovery procedure.</li>
            <li><strong>Fresh installation:</strong> only when no working Hub exists on this machine. Use the existing installer entry points shown above in this flow.</li>
          </ul>
        </li>
        <li id="hub-read-only-check" className="scroll-mt-24"><strong>Read-only check.</strong> Installs nothing and changes nothing:
          <Command text={commands.agentCheck} />
          <p><a className="text-emerald-300 underline" href="/guardianposse-grid/field-toolkit/hub-agent-check.mjs" download="hub-agent-check.mjs">Download hub-agent-check.mjs</a> — byte-identical to scripts/offline/hub-agent-check.mjs. It is read-only, inspectable JavaScript: review it before running. It is not a signed release or an installer.</p>
          <p>18080 is a local Mac example, not a universal default. Without <code>--api-url</code> the tool reads the literal PORT from <code>--root/.env.offline</code>; if absent it reports unconfigured and never guesses:</p>
          <Command text={commands.agentCheckNoUrl} />
          <p>It checks API health, local-account setup status and the read-only LSOA connection check. Output always carries <code>governanceAcceptance: NOT_VERIFIED</code> and <code>ready:false</code>. Exit codes: 0 operational checks passed, 2 missing or unavailable checks, 1 invalid invocation. Passing does not prove full governance: this tool never establishes acceptance, so overall acceptance stays NOT_READY even on exit 0 (exit 0 means only the scoped operational checks passed).</p>
          <p>It also checks the selected Desktop agent config. Default is ~/.lsoa/config.env (or under LSOA_HOME); use <code>--agent-config /actual/path/config.env</code> to target the running app's config explicitly. It never writes that file, registers sessions or issues credentials. On older Hub builds the read-only LSOA connection-check GET may be unavailable: report that result; do not reinstall or change ports to work around it.</p>
        </li>
        <li><strong>Approved install or update.</strong> Only after the check and explicit approval. Existing install: follow the approved update/cutover, not a fresh install. Fresh install: the installer commands in the flow above. An occupied port means stop and diagnose.</li>
        <li><strong>Verification.</strong> Re-run the read-only check, then gather: signed release verification, explicit profile/owner approval, existing current install instructions, retained receipt/chain verification, supported action execution, and recovery/reboot evidence. Any missing item stays NOT_READY.</li>
        <li><strong>Recovery.</strong> If a check fails, keep state, database, keys and gateway unchanged; collect the exit code and JSON; use the approved recovery procedure. Do not reinstall, change ports, or disable authentication.</li>
      </ol>
      <div className="rounded-lg border border-slate-700 p-3" data-testid="full-hub-desktop-url-note">
        <h4 className="font-semibold">Desktop Hub URL</h4>
        <p>The Desktop Agent Hub URL must be the API listener ending in <code>/api</code>, for example <code>http://127.0.0.1:18080/api</code> — not the 5173 or 5176 UI. Plain HTTP is for localhost only; a remote Hub requires HTTPS. The model loopback on 11434 is separate. Configuration never proves authority.</p>
      </div>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">1. Open Local SpiderClaw full Hub and governance</h3>
      <Command text={commands.open} />
      <p>Replace 5173 if the installed Guardian UI uses another port. In SpiderClaw Status,
        inspect actual local runtime/model availability, freshness and degraded states.
        Deterministic local output is not an AI Governor decision. Opening these pages
        does not start a mission, enable actions or prove native GP_RTOS acceptance.</p>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">2. Run LSOA only when its intended instance is not already running</h3>
      <Command text={commands.lsoa} />
      <p>This is the source-development command: it builds and launches Electron and writes build
        outputs. Use the qualified native application for installed operation. Check current
        process/supervisor ownership first; do not start a competing agent or substitute a dev
        build for signed release acceptance. Local observation does not authorize corrective action.</p>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">3. Check Nucleus listeners, identity and actual data admission</h3>
      <Command text={commands.status} />
      <p>Expect encoder and decoder modes respectively and distinct preserved node identities.
        Inspect status locally: session/sequence, codebook metadata, primary API URL and independent
        mirror state. If a field API token is configured, status requires its approved Bearer
        authentication; use your local secure client, never paste the token into this page.</p>
      <p>The SDK appends /api/nucleus/field paths to its receiver base. Verify the selected installed
        launcher and actual destination do not produce /api/api/nucleus/field. A refused default
        port, 401/403, unsupported request or missing heartbeat is a stop for diagnosis—not permission
        to disable authentication, replace keys or change destinations blindly.</p>
      <p>In the Hub Nucleus telemetry view, require fresh owner-bound signed heartbeats from both roles,
        two advancing admitted events, receiver acknowledgements, and retained receipt verification.
        A listening port, enrollment file, queued event or HTTP 200 alone is not accepted data.</p>
      <h4 className="font-semibold">Optional approved native roundtrip check — produces evidence</h4>
      <p>Only after approving this local OS-telemetry observation and confirming the installed SDK
        supports it on an Apple Silicon Mac with decoder forwarding configured, run:</p>
      <Command text={commands.observe} />
      <p>Repeat only within the approved observation scope. Require source=native-host-telemetry,
        ok=true, roundtrip.verified=true, exact restored-byte/hash agreement, verified blocks and
        matching session/chain head. Track encoder and decoder receipts separately in retained
        Hub readback. A data-field-required response means this installed runtime does not support
        the request; do not substitute fabricated telemetry or reset its session. Inspect output
        locally; do not share payload bytes, raw logs, journals or configuration files.</p>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">4. Prepare, approve and verify codebooks — separate steps</h3>
      <p>For a new candidate only, use a separately reviewed source stage with an unused output;
        this command writes .nucleus/codebook.json. Do not run it over the working Hub’s codebook.
        An approved private corpus requires its own recorded training/use approval.</p>
      <Command text={commands.prepare} />
      <p>Review the artifact, provenance, signed publication and applicable PCM4 approval before
        activation. Computing artifactDigest from a newly generated file is not independent
        approval. The following is for a fresh approved launch only; an existing supervised Hub
        needs its separately approved recovery and exact-service cutover procedure instead.</p>
      <Command text={commands.load} />
      <p>Require both field services to report the exact approved artifactDigest and intended
        codebook mode, and verify representative encode/decode behavior. Null/default-uniform
        metadata is not an active approved GCQ book. Loaded GCQ metadata does not establish that
        production NC2-LZ77 uses it: NC2 remains the lossless production path, while Codebook Full
        mode stays evaluation-only until its separate gates pass. Do not call either qualified
        just because a JSON file exists.</p>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">5. Track VeriGate receipts and recall PCM/RTOS action history</h3>
      <p>Choose an explicitly approved supported workflow; do not enable an agent action merely to
        obtain a green status. Retain its action/correlation ID, actor and node scope, policy and
        approval references, input/output digests, actual tool results and terminal outcome.
        Distinguish completed, denied, failed, expired and interrupted from missing evidence.</p>
      <p>Open Hub Governance and inspect the relevant project’s receipts and CRTA history. For
        VeriGate, require an actual retained verdict/receipt, its issuer and signature authority,
        linked predecessor, source binding and freshness. Locate it again after reload and
        re-verify the retained record. Nucleus codec receipts are not automatically VeriGate
        acceptance; a sender’s “relayed” marker is not a receiver-bound acknowledgement.</p>
      <p>For each integrated action, recall the same correlation ID across the applicable PCM
        governance decision, execution steps, tool result, terminal receipt and GP_RTOS evidence.
        Verify deterministic ordering, predecessor/sequence continuity and tamper rejection;
        retain gaps and unsupported adapters explicitly. Reopening a menu or passing a hosted
        POSIX harness does not prove native appliance enforcement or that every action is tracked.
        Full action coverage requires a qualified adapter at every relevant execution boundary.</p>
      <p className="text-amber-200">Acceptance remains NOT_READY wherever release signatures,
        preserved-state recovery, native startup/restart/reboot, retained receipt verification
        or workflow coverage is missing. No current Mac or Pi acceptance is asserted here.</p>
    </section>

    <section className="space-y-2">
      <h3 className="font-semibold text-emerald-300">6. Keep the existing Guardian relay separate</h3>
      <p>Approved selected receiver: https://ai-comic-art.replit.app. Read local relay status
        through GET /api/relay/status with a verified app-session Bearer token; GP service
        inspection additionally requires administrator permission. KOJIE_API_KEY does not
        authenticate these routes. Keep read-signing, Fleet, check-in and evidence credentials
        separate. Presence is not receiver match or a successful heartbeat.</p>
      <p>No generic same-relay configuration PATCH endpoint is established. Do not call
        /api/relay/admin/provision or /api/relay/zapier/activate as routine diagnostics:
        they can persist credentials and start heartbeats. The signed activation route does
        not itself enforce the selected relay ID. Preserve the pin and obtain a separately
        reviewed, owner-approved maintenance scope before any configuration change.</p>
      <p>The deployed app uses Autoscale; its in-process worker is not an always-running service.
        The maintained worker schedules a 30-second post-completion heartbeat, a 12-second fetch
        timeout, and exponential backoff only for repeated non-JSON success responses, capped
        at 16 minutes. Idle scaling, cold starts and restarts can interrupt timers. Source
        behavior is not proof of the exact running worker version.</p>
    </section>
    <section className="space-y-2" data-testid="full-hub-automation-boundary">
      <h3 className="font-semibold text-emerald-300">7. Automatic application data flow and measured calculator inputs</h3>
      <p>The acceptance scope is all Hub application data: workflow inputs/outputs, service handoffs,
        stored business payloads and import/export paths. Connecting an Ethernet cable to the
        existing switch supplies network access; it does not intercept other switch traffic or
        install the missing application adapters. Do not change the working gateway or enable scans.</p>
      <p>Open Hub Governance for the Nucleus operational dashboard. Approved runtime compression,
        receipt emission and telemetry refresh should not need a click per record. This is not
        automatic codebook approval: candidate preparation, independent approval, activation
        and revocation retain their separate authority. Missing adapters remain coverage gaps.</p>
      <p>Align calculator comparisons to the same application/workload, input-byte basis, time
        window, codec/version and exact book/mode. Use measured encoded/restored byte counts,
        delivery/framing overhead and verified roundtrips; leave missing values unmeasured.
        Codeword ratios, runtime counters and estimates are not measured wire savings.
        The PCM Nucleus bandwidth calculator now reads the same owner-scoped native-roundtrip
        byte feed as Hub Governance, refreshing every 15 seconds. It expires after 60 seconds
        and is process memory, not the evidence ledger. No capture is started by the calculator.
        All-application routing, actual wire savings and physical-Mac qualification remain
        NOT_READY, not features enabled by running the installer.</p>
    </section>
  </section>;
}
