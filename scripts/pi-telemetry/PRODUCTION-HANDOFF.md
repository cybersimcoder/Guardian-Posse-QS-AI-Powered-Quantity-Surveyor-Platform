# Pi installation and connection qualification

## Status: source-hardened, NOT_READY for production activation

Scope is the existing ARM64 Sovereign Pi 1 and separate pentesting Pi 2.
Keep their credentials, journals, receipt queues, runtime directories, services,
network configuration and authorized Hub bindings intact. Required SpiderClaw
supervision must be qualified in its approved placement; an absent unit named
`spiderclaw.service` does not authorize installing it over Pi 1 or Pi 2.

## Observe before changing

Use the existing, operator-confirmed Pi terminal. A role argument does not open
an SSH connection or establish physical identity. Do not bypass host-key warnings.
Transfer a reviewed standalone diagnostic through an already trusted connection
only when separately approved; do not pull or clean the working installation
because a helper is missing. No credential or operational-state copying is needed.

From the reviewed source location **on the intended Pi**:

```sh
node scripts/pi-telemetry/observe-pi-runtime.mjs --role pi1
# On the separate pentesting Pi, not the same terminal:
node scripts/pi-telemetry/observe-pi-runtime.mjs --role pi2
```

Exit 2 intentionally means unsigned `NOT_READY`; exit 1 means the invocation or
target is unavailable. The collector reads only selected system-service properties,
main-process directory/executable links, and fixed product file markers. It never
reads service command arguments, environment files, logs, keys or agent configs,
executes installed application code, or probes network targets. Home usernames
are masked. Custom/user-level services and unreadable paths remain gaps.

An extracted API layout can contain `api-server/package.json` and
`api-server/dist/index.mjs` without Git. Neither those markers, a Git commit,
an enabled unit nor an active service proves qualified installed/running bytes.

## Qualify release media independently

Use the existing [core release contract](../offline/core-release/README.md):
actual ARM64 fleet kit, externally controlled release signature, and independently
pinned trust. Authenticate the complete delivery before executing any installer.
An authenticated enrollment-kit download is **not** a signed customer release.
Do not create replacement keys just to clear missing evidence.

The full Pi 2 tools/C2 installer is not the fleet-agent installer and currently
reports its governed-agent/journal/admission gaps as `NOT_READY`. Installing tools
does not authorize captures, scans, exploitation, uploads or remediation.

## Installer safeguards

The shared fleet installer:

- Requires Linux ARM64 and an existing Node 20+ runtime before installation.
- Serializes installer entry using a private host lock and existing `flock`.
- Requires an explicit role for new identities; existing role/node/API conflicts
  are rejected rather than migrated implicitly.
- Preserves shared system-directory permissions, rejects symlinked path ancestors
  and refuses shared directories as private configuration/state roots.
- Stages the payload regardless of the destination executable name. Missing
  payloads cannot trigger a direct write to the live executable.
- Preserves existing enrollment/key/receipt continuity; does not restart an
  already-running fleet agent. An updated file is not proof that the new code runs.
- Keeps tickets at the hidden prompt, out of arguments and operator output.
- Installs the local evidence browser on loopback only.

Pi 2 refuses unknown options and inline API keys. Use its protected key-file
option or existing hidden prompt. This intentionally retires `--api-key=...`.
Reinstallation requires a separately approved maintenance/recovery window.

## Telemetry live-feed acceptance

The `/pi-telemetry` page keeps connected and local identity scopes separate.
The connected view uses an authenticated SSE feed with a 20-second startup
deadline, a 45-second idle deadline, reconnect attempts, and owner-scoped packet
history reloads after reconnect. Snapshot polling continues every 30 seconds.
An open transport does not prove that a Pi is reporting or its receipts verify.

On the installed Mac Hub, the platform-authenticated view reads only
`/api/telemetry/hub-local/signed-fleet/mine`; it needs no cloud or Clerk
connection. Reads run every 10 seconds, time out after 15 seconds and do not
overlap. The session feed retains at most 50 distinct receipt observations,
separated by owner and Hub identity. It samples the latest receipt per node:
intermediate receipts may be absent, so it is not the complete audit journal.
An outage marks current reporting unknown; retained observations are historical.

Acceptance must be performed on the existing Hub and both existing Pis:

1. Preserve their configured Hub address, role, keys and receipt journals.
   Use the read-only runtime observers already listed in this handoff; do not
   reinstall, re-enroll or issue a new identity simply to make a dashboard green.
2. On the local Hub, sign in with the existing local identity and open
   `/pi-telemetry`. Confirm the displayed Hub identity and intended owner scope.
3. Observe separate fresh, Hub-accepted receipts for Sovereign Pi 1 and
   pentesting Pi 2. Record the actual node/key IDs, receipt hashes, issue/receive/
   verify times and signed roles. A label, ticket or shared-bearer heartbeat
   alone cannot satisfy signed-receipt acceptance.
4. With the local LAN retained and cloud access disconnected, observe new
   receipt hashes from both Pis and refresh the page. The feed must continue
   using the local database and identity. Do not infer strict-air-gap acceptance
   merely from a disconnected cloud connection.
5. In an approved observation window, stop or disconnect one sender. Its
   previously retained entries must remain historical; reporting must age out
   within the disclosed 150-second freshness window. Restore the existing
   sender and confirm a new accepted receipt without duplicating its identity.
6. For the connected view, interrupt only the browser transport and restore it.
   Confirm history reloads and no receipt is counted twice in the visible feed.
   An empty or inaccessible owner scope is unknown, never evidence of a healthy
   fleet or permission to adopt another owner's records.

Source tests and simulated streams qualify the implementation only. They do
not establish live Mac/Pi reporting, network placement or installed enforcement.

## Connection contract

For the **fleet agent**, supply the issuing Hub's reachable upstream base:
origin plus any artifact prefix, **without a terminal `/api`**. The agent appends
`/api/telemetry/...` itself. The Pi 2 tools/C2 `--from-hub` interface has a different
contract: its validated API base includes `/api`; do not interchange the two.

No guessed hostnames or IPs are supplied here. A Mac's loopback address is not
reachable as the Mac Hub from another Pi; use the independently identified
LAN-reachable issuing Hub endpoint. DHCP/Bonjour discovery is a hint, not identity.

Fleet URLs reject embedded credentials, query strings, fragments, ambiguous path
separators and disabled TLS verification. Cloud transport requires HTTPS.
Existing explicit private/loopback HTTP remains supported with a warning; it is
unauthenticated cleartext and cannot establish production Hub authenticity.
Use reviewed HTTPS/certificate trust without disabling verification for production.

POSTs never follow redirects. A changed endpoint or certificate failure must not
silently migrate identity. Remote error text is not echoed into operator errors.
Keep the browser behind an existing trusted SSH tunnel; do not expose port 8765.

## Physical acceptance — still required

1. Exact media/installed/runtime byte binding, independent signature and signer trust.
2. Owner-bound enrollment on the intended Hub and fresh, directly verified receipts.
3. Separate Pi roles, explicit operator/device binding and preserved chain/spool state.
4. Required SpiderClaw supervision, action/terminal receipts and measured enforcement.
5. Offline/reconnect replay, interrupted-install recovery and rollback acceptance.
6. Approved restart/cold-boot testing, endpoint/TLS verification and service-path parity.
7. Seven independent reviewers and a separately scoped pilot admission.

Source/fixture tests do not satisfy these physical gates. Do not run either
installer or active Pi 2 testing until its separate scope is approved.

## Focused source checks

```sh
node --test scripts/pi-telemetry/test-pi-install-production.mjs \
  scripts/pi-telemetry/test-pi-connection-security.mjs \
  scripts/pi-telemetry/test-pi-runtime-observation.mjs
bash scripts/pi-telemetry/test-install-pi-fleet-agent.sh
bash scripts/spiderclaw-pi/test-install-pentest-pi.sh
pnpm --filter @workspace/api-server exec vitest run src/routes/pi-enrollment-kit.smoke.test.ts
```

These commands test temporary fixtures and local-only test listeners. They do not
access the physical Pis, generate customer media, sign a release or activate a pilot.
