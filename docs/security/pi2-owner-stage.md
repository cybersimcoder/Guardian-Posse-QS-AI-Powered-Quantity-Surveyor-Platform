# Pi2 owner-bound enrollment staging

This is a separately approved native staging operation, not an installer, service
cutover, signed customer release, hardware attestation or active-test authorization.
It does not repair or start the readiness-only pentest agent.

## Why a separate identity

An existing signed fleet stream can have no receiver-side owner binding. Do not
backfill historical ownership or enroll the same active legacy public key again:
multiple matching registrations can make otherwise valid receipts ambiguous.
The stage creates a distinct logical identity on the **same physical Pi**, with a
fresh Ed25519 key and unique public node/key IDs. It is not another physical device.

## Reviewed operation

Source: `scripts/pi-telemetry/stage-pi2-owner.py`.
Checks: `python3 scripts/pi-telemetry/test-pi2-owner-stage.py`.

Default invocation is read-only. Explicit `--stage` requires administrator access
on Linux ARM64, the existing pentest service stopped, both existing companion
agents active, and a real private console. No prerequisite is installed.

The operation creates a root-only candidate beneath
`/var/lib/gp-pi2-owner-staging`, using a serialized marker to prevent duplicate
key generation on accidental reruns. It never opens an existing agent's key,
config or spool, edits a unit, changes networking, or starts/stops/enables services.
The fresh staged private key stays on the Pi and is never printed or uploaded.

## Native console and authenticated ticket

The generated console block is
`generated-artifacts/pi2-owner-stage-console.sh`. Copy its complete contents into
the existing Pi2 console. It is self-contained; no SSH transfer or installer is
needed. It prints a new public node ID, then waits at a hidden ticket prompt.

In the **production** GP Grid Pi Fleet **Add a Pi** dialog, choose **Pentesting Pi**,
enter that exact new ID in **Actual Pi node ID**, and select **Issue one-time
ticket**. If several identities match, choose the different/configured-ID option.
Use the intended authenticated admin/owner account. Do not accept an auto-filled
legacy ID and do not run the generated installation command.

Paste the ticket only at the helper's hidden local prompt. It must not enter chat,
shell arguments, environment variables, files or logs. Echo fallback is forbidden.
The helper saves only the public UUID ticket ID, never its secret component.

The fixed verified receiver is `https://kojie.works`; the enrollment route is
`/api/telemetry/pi2/enroll`. The unsupported `/api-server/api` alias must not be
used. Requests require system-CA-validated HTTPS, disallow redirects and proxies,
and send only the new public key and public identity plus the one-time ticket.

## Outcomes and custody

`ENROLLED_AWAITING_READBACK` means the HTTPS response matched the staged public
identity. It is **not** independent owner-binding or signed-receipt verification.
No sender is installed or started, and no heartbeat or active command is sent.
Return only the final public JSON report for exact production receiver readback.

Any error retains the candidate and original agents unchanged. An uncertain
request may already have committed remotely; do not generate another key or issue
a replacement ticket blindly. A normal rerun returns the retained stage without
another enrollment request. Explicit `--resume` reuses that staged key and, if an
enrollment was attempted, requires the original ticket ID. It never regenerates a
missing key. A confirmed stage is read back without another prompt or POST.

Keep the current agent, key, spool and historical unscoped receipts until a
separately approved cutover. Owner-bound receipt verification, ongoing sender
operation and pentest command authority remain separate gates.

## Separately approved one-shot signature check

`check-pi2-owner-receipt.py` does not install or launch the fleet agent. With
explicit public node/fingerprint pins and `--send`, it uses only the retained
staged private key to sign sequence 1 referencing `GENESIS`. The fixed payload
contains a staging-check purpose and explicit no-scan/no-capture/no-sender limits.
It collects no host diagnostics, device inventory, network targets or packet data.
No enrollment ticket, bearer credential or private key is transmitted.

The check requires the pentest service still stopped and the two existing
companion agents active. It serializes against enrollment staging using the same
root-only lock and never changes the existing stage config or enrollment record.
Only its own `one-shot-receipt.json` journal is written.

Before the single HTTPS request to `/api/telemetry/ingest`, the journal durably
retains the exact signed wire bytes and ambiguous-outcome intent. The key is never
generated or copied. The helper requires an exact receiver acknowledgement of the
node, key, sequence, hash, verification method and timestamp. Repeating a confirmed
run makes no POST; repeating an uncertain run also makes no POST without explicit
`--retry`. Retry verifies and replays the original receipt without re-signing,
advancing the sequence, changing payload, or adopting a remote chain head.
Never delete the journal to work around an error.

The receiver will create an **additional logical staging entry on the same
physical Pi** and may show it online while this one receipt is fresh. That is not
a running sender, sustained health check, independent hardware attestation,
deployment authorization or active-test permission. The receiver also observes
normal HTTP connection metadata.

Build the self-contained console block with
`build-pi2-receipt-console.py --expected-node-id <public-staged-id>
--expected-fingerprint <independently-read-back-public-sha256>`. The output is
`generated-artifacts/pi2-owner-receipt-console.sh`, containing the exact maintained
support and one-shot source. No private key or ticket is embedded. Copy **that
entire file** into the existing Pi2 console; do not run an installer or use the
Add-a-Pi wizard again. This step has no ticket prompt.

Return only the final public JSON for independent owner-scoped receiver readback.
`ACKNOWLEDGED_AWAITING_READBACK` is TLS-confirmed acceptance, not that independent
readback. Checks: `python3 scripts/pi-telemetry/test-pi2-owner-receipt.py`; its
real-crypto fixture is also verified by the actual TypeScript receiver verifier.
Workspace fixture tests do not qualify native hardware or power-loss behavior.

### A blocked check

Do not rerun a generic `BLOCKED` result blindly or change permissions/configuration
to bypass it. Package a separate read-only diagnostic with the same public pins
and the builder's `--inspect` option. The resulting
`generated-artifacts/pi2-owner-receipt-inspect-console.sh` uses `--inspect`, not
`--send`: it reads protected stage metadata and service states, takes only a
shared read lock, and prints named prerequisite booleans or a fixed failure step.
It never reads the private key, signs, sends HTTP, creates files or changes units.
Configuration values and arbitrary error messages are not printed. Retain all
stage and receipt files and review the diagnostic before any further send.
