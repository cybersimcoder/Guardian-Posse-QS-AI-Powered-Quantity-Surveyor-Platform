# Full native Mac Hub — KojieHub-linked applications and existing Pis

## Delivery boundary

Use the maintained `scripts/offline/install-mac-hub.sh` from an independently
reviewed, complete source checkout. A script download is **not** the source
checkout, a signed native release, or permission to overwrite a working Hub.
The older generated `mac-hub` bootstrap and the desktop monitoring-agent script
are not the full-platform installation path.

Before installing, stage the approved exact source separately from the working
runtime. Preserve its database, local accounts, session key, Nucleus credentials,
Pi enrollment keys, receipts, models and existing gateway ownership. Do not
reclone into an occupied directory or stop the working Hub to inspect a candidate.
Database migration/cutover requires the existing reviewed backup/recovery gates.

## Mac preparation and installation

### Which install script should I use?

The maintained full native Mac Hub installer is
`scripts/offline/install-mac-hub.sh`, inside the complete repository.
It is not a new root-level `install.sh` or a standalone installation package.

| Script / command | Purpose |
|---|---|
| `bash scripts/offline/install-mac-hub.sh --full-platforms` | Maintained full native Mac installer; only for an approved target/source transition. |
| `bash scripts/offline/install.sh --full-hub` | Explicit convenience entry point delegating to the same Mac installer with `--full-platforms`; forwards Mac installer options. |
| `bash scripts/offline/install.sh` | Existing generic offline setup; unchanged, not the full-Mac selector. |
| `bash scripts/offline/start.sh` | Starts the configured runtime; not a source update or safe command to launch over an existing supervised Hub. |

If the Mac file tree lacks `scripts/offline/install-mac-hub.sh`, that checkout
does not contain the maintained installer. The web download contains installer
source only; saving it does not update the complete checkout, SDK or application
builds. Stage a reviewed complete source separately, preserving the working
source and state. Do not move a downloaded script to the repository root or
execute it from Downloads. The installer rejects an incomplete source checkout.

Read-only checks from the complete repository root:

```sh
test -f scripts/offline/install-mac-hub.sh && echo "Mac Hub installer present"
bash scripts/offline/install-mac-hub.sh --help
bash scripts/offline/install.sh --full-hub --help
```

**Existing working Mac: do not run a second full install now.** Preserve the
existing gateway, source, state and keys. Use the separately approved migration,
recovery and exact-service cutover procedure in
`scripts/offline/mac-nucleus-controlled-update.md`.

The maintained installer requires macOS, existing Node.js 22+ and pnpm 10.26.1.
PostgreSQL and Ollama use the existing native Homebrew path. For strict offline
installation, prerequisites, the pnpm store, qualified native dependency binaries
and the selected model must already be staged; `--strict-offline` must fail rather
than fetch them. Do not blanket-enable dependency installation hooks.

In the approved source root, first compare the installer's SHA-256 with the
download metadata:

```sh
shasum -a 256 scripts/offline/install-mac-hub.sh
```

That comparison checks installer bytes only. It does not verify the whole source
tree, independently anchored signing authority or native architecture acceptance.
Complete the existing exact-source production-baseline review before host changes.

Once source and target changes are approved:

```sh
bash scripts/offline/install-mac-hub.sh --full-platforms
```

Use the installer's existing `--port`, network-interface/subnet/advertise-host and
model options when the approved target configuration differs. Never assume port
8080 is free; an existing nginx gateway may own it. Do not replace that gateway.
Strict offline mode adds `--strict-offline --skip-model` after verifying the model.
Existing-installation migration requires the explicit migration, exact-source and
backup/recovery arguments documented by the maintained installer.

The launcher forces local identity. No Clerk key, Clerk cookie or cloud login is
required for local supported workflows. Cloud authentication remains unchanged.
Local accounts never acquire ownership of cloud records.

## Full-platform link check

After the approved install and launch, run:

```sh
node scripts/offline/check-full-hub-links.mjs
```

If the target uses non-default ports, supply its literal approved values using
`--api-port` and `--guardian-port`. The check reads only loopback HTTP endpoints,
does not send credentials, does not follow redirects and retains no response bodies.
It covers Guardian QS, Forward Plan Engine, PCM, CRM, Verified Legal AI, AI
Governance Evidence, Kojie Tools, Talent Scout, WL Composer, LSOA and AutoSpec.
AUTH_REQUIRED, redirects, missing listeners and wrong content types remain visible.

A transport PASS means pages/API respond, **not** that protected workflows work.
The report remains NOT_READY until independent target acceptance is complete.
Talent Scout cloud-owned recruiting records, external vendor integrations and other
cloud-only workflows remain separately unavailable; use the supported local
recruiting path without joining local and cloud ownership.

## Existing Pis

Preserve Sovereign Pi 1 and pentesting/HAK5 Pi 2 as independent installations.
Do not add a standalone SpiderClaw Pi or rotate device keys to clear a UI warning.
Use each existing role's authenticated, architecture-qualified installer and
pairing path. An x64 archive cannot be accepted as ARM64 Pi release media.

Check the actual LAN address, Hub URL, role, enrollment ticket, credential and fresh
owner-bound signed heartbeat. Treat 401/403 as authentication/authorization evidence
to diagnose, not permission to disable the gate. Fleet presence, command authority,
GP_RTOS native acceptance and complete action-chain evidence are separate facts.

## Required acceptance before “everything working”

- Local login, protected success and anonymous/invalid/viewer denial.
- Each linked application's supported local create/save/reload workflow, including
  ownership checks; page loads alone do not qualify it.
- Nucleus encode/decode equality and preserved governance/receipt continuity.
- Integrated SpiderClaw supervised startup, health and actual scoped evidence;
  monitoring does not authorize scanning, remediation or network changes.
- Fresh separately verified Pi 1 and Pi 2 receipts and truthful offline/stale states.
- Model availability and explicitly identified deterministic/degraded output.
- Existing-state recovery, restart/reboot and source-to-running-byte binding.
- Independently anchored release signatures and native Mac/ARM64 package acceptance.

Missing evidence is a blocker. No physical installation, mission, active scan,
database restore, default-branch update or publication is performed by these notes.

## Open Local SpiderClaw full Hub and governance

On the Mac, these commands only open existing pages. Port 5173 is the default
Guardian UI port; replace it with the actual installed value.

```sh
/usr/bin/open "http://localhost:5173/spiderclaw-agent-hub?tab=status"
/usr/bin/open "http://localhost:5173/hub-governance"
/usr/bin/open "http://localhost:5173/pcm4-stack"
/usr/bin/open "http://localhost:5173/gp-rtos-ai"
```

Check fresh local SpiderClaw status, model availability, actual process ownership
and degraded states. Deterministic local output is not an AI Governor decision.
Opening a page does not start a mission or establish native RTOS acceptance.

## LSOA development command — not installed-release acceptance

From the reviewed complete repository root, only if the intended instance is
not already running:

```sh
pnpm --filter @workspace/lsoa-agent run dev
```

This builds and launches Electron and writes build outputs. Use the qualified
native app for installed operation; do not launch a duplicate, replace an active
runtime, or call a development build a signed release.

## Nucleus: listeners are not data acceptance

Use the actual field ports; defaults are encoder 7340 and decoder 7341:

```sh
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/status
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/status
```

Inspect locally: correct modes, distinct preserved node identities, session and
sequence, exact codebook metadata, primary receiver and independent mirror state.
Where field API authentication is configured, status needs the approved Bearer
token through the local secure client; never paste it into chat. The SDK appends
`/api/nucleus/field/*` to the receiver base. The maintained launcher now supplies
the origin without an extra `/api`; verify the actual installed version before
assuming this correction is present. Preserve actual API port 18080 and nginx
ownership on an existing target when applicable.
The maintained launcher now forwards encoder roundtrip requests to
`http://127.0.0.1:${NUCLEUS_DECODER_PORT}/decode` by default. It preserves an
explicitly configured `DECODER_ENDPOINT_URL`. Verify the actual installed
runtime supports this behavior; a source update is not an installed repair.
Full-Mac refreshes preserve nonempty configured encoder/decoder URLs rather
than overwriting them with defaults. Actual startup ports and API proxy
destinations must still agree; preserve approved custom settings.

Require two advancing owner-bound signed observations from both roles in the
Hub Nucleus view, receiver acknowledgement and retained receipt re-verification.
Enrollment, a queue entry, listener, HTTP 200 and loaded JSON do not prove this.

After explicit approval for a local native OS-telemetry observation, and only
with a compatible Apple Silicon SDK and configured decoder forwarding:

```sh
curl --fail --silent --show-error --max-time 30 \
  -H 'Content-Type: application/json' \
  -d '{"source":"native-host-telemetry","verifyRoundtrip":true}' \
  http://127.0.0.1:7340/encode
```

This produces evidence, not merely a read-only probe. Require `ok=true`,
`source=native-host-telemetry`, `roundtrip.verified=true`, exact restored-byte/hash
agreement, verified blocks, matching session/head, and retained encoder/decoder
receipts. Repeat only in the approved observation scope. `data field required`
means the installed runtime does not support this request: stop, do not fabricate
data, reset sessions, rotate keys or rerun retained builds. Never share raw output
payloads, private configuration, queue files or logs.

## GCQ codebooks: prepare, approve, then load

Generate a new candidate in a separate reviewed source stage with an unused
output—not over the working Hub's active codebook:

```sh
bash scripts/offline/build-codebook.sh
```

This writes `.nucleus/codebook.json`. A private corpus needs separately recorded
training/use approval. Review provenance, signed publication, applicable PCM4
approval and representative workload qualification. Computing a candidate's
digest does not independently approve that same candidate.

For a **fresh approved startup only**, bind to the independently approved digest:

```sh
printf 'Independently approved codebook digest: '
IFS= read -r NUCLEUS_CODEBOOK_APPROVED_DIGEST
export NUCLEUS_CODEBOOK_APPROVED_DIGEST
node -e 'const c=require("./.nucleus/codebook.json"); if(!/^[a-f0-9]{64}$/i.test(process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST||"") || c.artifactDigest !== process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST) process.exit(1)' &&
bash scripts/offline/start.sh
```

Do not run `start.sh` over the existing supervised Hub. Its recovery and exact
service interruption/cutover need separate approval. Both field services must
report the same exact approved artifact digest and intended mode; null or
default-uniform metadata is not an approved active GCQ book.
Loaded GCQ metadata does not prove production NC2-LZ77 uses that book.
NC2 remains the lossless production path; Codebook Full stays evaluation-only
until its independent gates pass. See
`scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md` and
`scripts/offline/mac-nucleus-controlled-update.md` in the reviewed source.

## VeriGate receipts and deterministic PCM/RTOS recall

For each explicitly approved supported workflow, retain the action/correlation
ID, verified actor/node scope, policy and approval references, input/output
digests, actual execution steps/tool results and terminal outcome. Distinguish
completed, denied, failed, expired and interrupted from missing evidence.

In Hub Governance, locate the relevant project receipt and CRTA history.
For VeriGate require the actual verdict/receipt, issuer authority, signature,
source/freshness binding and linked predecessor. Recall the record after reload
and re-verify it. Nucleus codec receipts are not automatically VeriGate verdicts;
a sender's relayed label is not receiver-bound acknowledgement.

Recall the same correlation ID across PCM decision, execution evidence, terminal
receipt and applicable GP_RTOS evidence. Check deterministic ordering,
sequence/predecessor continuity and tamper rejection. Missing or unsupported
adapters remain explicit gaps: menus and a hosted POSIX harness cannot prove
native appliance enforcement or that every action is tracked.
Full coverage requires qualified adapters at every relevant execution boundary.

## Preserve the existing GP relay

Selected approved receiver: `https://ai-comic-art.replit.app`.
Local relay inspection uses GET `/api/relay/status` with a verified app-session
Bearer token; GP read inspection additionally needs administrator permission.
`KOJIE_API_KEY` is not accepted by those relay inspection routes.
Presence of `GP_RELAY_ID`, `GP_RELAY_JWT_SECRET`, `GP_RELAY_READ_SIGNING_KEY` and
`CROSS_PLATFORM_SSO_SECRET` is not proof of receiver match.

No generic same-relay configuration PATCH endpoint is established. Admin
provision and signed activation are mutations, not routine diagnostics; activation
does not itself enforce the selected identity. Do not invoke either to solve
an unknown match, provision a replacement, rotate keys or enable actions.
The deployed control app is Autoscale, so in-process heartbeats are not an
always-running guarantee. See the complete sanitized source contract in
`docs/offline-edition/GUARDIAN_RELAY_API_CONTRACT.md`.

## Automatic application data flow, dashboard and calculator alignment

The required scope is **all Hub application data**: operational inputs/outputs,
service handoffs, stored business payloads and import/export paths. A cable from
the existing switch gives the Hub network access; it neither intercepts other
devices' traffic nor creates the application's Nucleus adapters. Preserve the
existing gateway and Pi identities; do not alter network routing to clear a
telemetry warning.

Open `/hub-governance` on the actual local Guardian UI for the Nucleus
operational dashboard. Under an approved standing policy, supported compression,
receipt emission and telemetry refresh should run without a manual click for
each record. This does not authorize self-approval of a generated codebook,
automatic production promotion, new agent actions or new source capture.

Each participating application needs a qualified adapter, an approved input
scope, exact-byte restoration, retained receipts and fresh dashboard readback.
Codebook preparation, independent approval, activation and revocation stay
separate. A loaded digest alone does not prove the book affects compressed bytes.

Calculator comparisons must use the same application/workload, input-byte
basis, measurement interval, codec/version and exact codebook/mode as the live
data path. Include encoded payload, attributable transport bytes, headers,
framing/corrections and codebook delivery. Keep expansion negative. Do not feed
a codeword-only ratio into a calculator as if it were measured bandwidth savings.
Missing measurements remain unmeasured; estimates stay explicitly labeled.

The PCM Nucleus bandwidth calculator and Hub Governance now consume the same
owner-scoped native-roundtrip byte observation feed, refreshed every 15 seconds.
Use the same authorized owner session for both; installation-local identity
does not adopt a different human account's observations. This read-only feed
does not start captures, change books or authorize actions. Its observations
expire after 60 seconds and are process memory, not the retained evidence ledger.
Live mode uses full serialized application-payload bytes, preserves expansion,
and shows modeled cost only for the measured sample. Annual fleet forecasts stay
in a separate modeled scenario. Missing transport overhead remains unmeasured.

**Current boundary:** the universal application pipeline, measured wire savings
and physical-Mac qualification remain NOT_READY. Installing or starting the Hub
does not prove or enable them. See
`docs/reviews/HUB_APPLICATION_DATA_DEMO_READINESS.md` for coverage and acceptance.
