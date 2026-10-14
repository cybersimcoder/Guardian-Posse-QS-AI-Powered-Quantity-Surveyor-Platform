const commands = {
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
  load: `# Fresh approved startup only; not a restart command for a working Hub.
# Set this to the digest from the separately approved artifact/receipt.
printf 'Independently approved codebook digest: '
IFS= read -r NUCLEUS_CODEBOOK_APPROVED_DIGEST
export NUCLEUS_CODEBOOK_APPROVED_DIGEST
node -e 'const c=require("./.nucleus/codebook.json"); if(!/^[a-f0-9]{64}$/i.test(process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST||"") || c.artifactDigest !== process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST) process.exit(1)' &&
bash scripts/offline/start.sh`,
};

function Command({ text }: { text: string }) {
  return <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">{text}</pre>;
}

/** Instructions only: no local requests, startup, approval or relay mutations. */
export function FullHubOperationsGuide() {
  return <section data-testid="full-hub-operations-guide" className="space-y-6 text-sm text-slate-300">
    <h2 className="text-xl font-semibold text-emerald-300">After installation: operate and verify the full Hub</h2>
    <div className="rounded-lg border border-amber-800/50 bg-amber-950/20 p-4 text-amber-200">
      These are operator instructions, not live acceptance results. Run repository commands on the
      physical Mac from the reviewed complete repository root—not from your home folder or this
      cloud workspace. Ports below are defaults; use the installed configuration. The existing Mac
      may use API port 18080 behind nginx on 8080. Do not replace that gateway, launch duplicate
      services, rerun the installer, or restart the shared Hub to diagnose a missing codec.
    </div>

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
