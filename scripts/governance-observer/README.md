# GP governance observer — isolated core and offline Pi verification

**Status:** implemented and tested against synthetic evidence only. This is not
an installed LSOA service, production collector, Zo connection, remediation
engine, compliance determination, or 24/7 deployment.

Design baseline: `docs/governance-observer-pilot.html`.

## Zo authenticated synthetic pairing (separate from source admission)

The cloud UI in **GP Grid → Pi Fleet → Zo synthetic connection check** now
supports an explicit cloud-owner approval, an authenticated synthetic read,
status reload, expiry, and revocation. This is not the legacy worksheet client,
not verified Zo provider identity, and not approval to read real evidence.
Publish the API and UI changes before using the production runner.

1. Download the Python runner from that panel and place it in the existing Zo
   environment. Run `python3 zo-cloud-connect.py --start`.
2. The runner creates its own random secret on Zo, saves it in an owner-only
   private file, and sends **only a hash** to GP. Do not print, upload, paste into
   prompts, or attach that private file. The public request ID and verification
   URL are safe to use for this approval.
3. Open the verification URL yourself, sign into GP, look up the request, compare
   the public request ID with the Zo output, and acknowledge synthetic-only
   scope. No Pi ID, binding ceremony, or independent live-evidence review is
   needed for this synthetic response.
4. On Zo run `python3 zo-cloud-connect.py --check PRIVATE_STATE_FILE`, substituting
   the exact `privateStateFile` path returned by start. Never display its contents.
5. Refresh the GP panel to see the observed read count and time. Revoke there
   when finished. Pending requests expire after 10 minutes; approval grants
   15 minutes and retrying approval does not extend that time.

The production runner is fixed to `https://kojieai.com`, uses verified TLS, does
not follow redirects or load ambient proxies/cookies, bounds response bodies,
and never prints bearer credentials or raw remote responses. Requires Python 3
on Zo; it installs nothing. GP retains only the capability hash and bounded
connection metadata. Neither side receives Hub/Pi keys or raw evidence.
`AUTHENTICATED_SYNTHETIC_READ` means a bearer holder read a fixed synthetic
response, not that GP independently authenticated the Zo provider or that a
continuous connection is online. Local Hub mode refuses this cloud workflow.

Validation:

```sh
pnpm --filter @workspace/api-server exec vitest run src/routes/zo-connections.integration.test.ts
pnpm --filter @workspace/guardianposse-grid exec vitest run src/pages/ZoConnectionPanel.test.tsx
python3 scripts/governance-observer/test_zo_cloud_connect.py
```

API integration tests use a freshly created, randomly named disposable schema
and remove only that schema. They never create or delete real source receipts.

## Zo worksheet and cloud preflight (separate from the fixture engine)

The worksheet separates CMMC manual packet exchange from Pi-source cloud
admission. It saves/reopens **non-secret references only**, never approvals or
credentials. An incomplete worksheet can be saved; reference completeness is
not an authorization verdict.

Build a self-contained downloadable document and allowlisted client ZIP into a
new output directory:

```sh
python3 scripts/governance-observer/package-zo-connection-kit.py \
  --output-dir generated-artifacts/zo-cloud-connection-kit
node --test scripts/governance-observer/zo-connection.test.mjs
```

The document source is `docs/zo-cloud-connection-worksheet.html`. Open the
**generated** HTML locally, collect only known public references, and download
its worksheet JSON before closing. It has no autosave or network calls.
Package tests use the workspace's existing jsdom test dependency.

The separate standard-library client requires existing Node.js 22+:

```sh
node scripts/governance-observer/zo-cloud-preflight.mjs --help
node scripts/governance-observer/zo-cloud-preflight.mjs --plan \
  generated-artifacts/zo-cloud-connection-kit/zo-connection-worksheet.json
node scripts/governance-observer/zo-cloud-preflight.mjs --preflight
```

`--plan` is offline. `--preflight` makes exactly one real, credential-free HTTPS
request to the fixed production endpoint; never run it on an air-gapped Hub.
The expected 401 establishes only that this process observed the authentication
gate. It does not establish Zo identity or an authenticated data connection.
Redirects, cookies, tokens, authenticated reads, scheduling and source admission
are not supported. Timeout, response-size and TLS checks fail closed.

The cloud source-qualification and disclosure gates remain unfinished. Do not
extend this client with an authenticated mode by treating worksheet entries as
authority. The existing authenticated metadata feed may append retained export
snapshots: a future "read-only" integration must disclose that server-side
persistence, distinct from device actions and separate capture authorization.

## Run

Requires Python 3.9+ with standard-library SQLite and Node.js 20+ with its built-in
Ed25519 support. No package installation or production credentials are required.
Run from the repository root:

```sh
python3 -m unittest discover -s scripts/governance-observer -p 'test_*.py' -v
python3 scripts/governance-observer/cli.py --fixture-only demo \
  --output "generated-artifacts/governance-observer-demo-$(date +%Y%m%d-%H%M%S)"
```

The demo refuses to overwrite an existing output directory and permits output
only under the already ignored `generated-artifacts` directory. It prints the
exact report path. It creates an ephemeral fixture key in memory; only its public
key is saved. Generated evidence, SQLite state and reports are not release inputs.

The demonstration:

1. Accepts a synthetic policy acknowledgement and action start.
2. Receives sequence 4 before sequence 3 and records a chain gap.
3. Advances the simulated observation time to expose stale evidence and an
   overdue action. No real waiting, interruption or host operation occurs.
4. Closes and reopens the observer's private SQLite database.
5. Receives the missing sequence, reconciles retained pending evidence, and
   resolves the gap and the first action's missing-terminal incident.
6. Retains a tampered receipt without admitting it to the accepted chain.
7. Reports the remaining stale source, incomplete second action and invalid
   evidence honestly. The expected final status is `ACTION_NEEDED`, not green.

For an existing fixture database:

```sh
python3 scripts/governance-observer/cli.py --fixture-only report \
  --registry /path/to/fixture/registry.json \
  --state /path/to/fixture/state.sqlite3 --owner fixture-owner
```

The `/path/to/fixture` examples refer to the actual demo directory printed above;
they are not production addresses or installation commands.

Commands also include `ingest --registry FILE --state FILE --batch FILE` and
`acknowledge --registry FILE --state FILE --owner OWNER --source SOURCE
--kind KIND --subject SUBJECT`. Both require `--fixture-only` before the command.
Acknowledgement is labeled as a local fixture operator decision, not authenticated
human approval. There is deliberately no command to dispatch, approve a corrective
operation, resolve an incident manually, install a service, or contact a target.
Cursor conflicts are retained and return CLI exit code 2; rejected input returns
nonzero without echoing its contents.

## Contracts

- Registry schema: `gp-observer-fixture-registry-v1`. Sources explicitly pin an
  owner, source ID, key ID, Ed25519 public key, policy version and evidence deadlines.
- Batch schema: `gp-observer-fixture-batch-v1`, with `owner`, `source`, `after`,
  `cursor`, and `receipts`. `cursor = after + receipt count`; each batch has 1–100
  receipts. The cursor describes retained transport positions, **not** a verified
  chain head or satisfied workflow.
- Receipt format: `gp-observer-fixture-v1`, with exactly the body fields in
  `crypto.mjs` and a canonical-base64 Ed25519 signature. The signed preimage is
  recursively sorted-key JSON of the body. The receipt digest hashes recursively
  sorted-key JSON of the whole envelope. Chain genesis is 64 zeroes.
- This format is intentionally different from all production receipt contracts.
  The fixture CLI has no real VeriGate, Pi, native HMAC or CRTA adapter.
  The separate offline Pi verifier described below does not ingest into it.
- Identity strings are bounded ASCII identifiers; numeric fields use safe
  integers. Floating-point and oversized JSON are rejected rather than allowing
  Python/JavaScript canonicalization differences. File whitespace is not part
  of this synthetic signed preimage.

## State, recovery and incident behavior

Python's standard-library SQLite supplies local transactional persistence;
Node's built-in crypto performs signature verification without a new native
dependency or a change to the workspace Node runtime.

Evidence retention, transport checkpoint, accepted chain head, workflow state and
incident changes commit in one `BEGIN IMMEDIATE` transaction with WAL and FULL
synchronous mode. Concurrent writers serialize and compare the stored cursor.
An exact replay is idempotent. A conflicting replay is quarantined and does not
advance the cursor. Missing sequences remain pending and can reconcile after
restart; forks do not replace an accepted head.

The database uses an application marker and pinned registry digest. An unrelated
or uninitialized existing SQLite file is refused before journal/schema changes.
Registry changes, including trust or policy changes, require an explicit future
migration; replacing a registry file cannot silently rebind old state.
New state files are mode 0600, and state-file symlinks are refused. Use a private
local directory. This is not encryption at rest or protection from a privileged
local attacker.

Incidents deduplicate by owner/source/condition/subject. Acknowledgement never
means resolution. Missing-evidence conditions resolve only when their relevant
evidence condition changes, retaining history. Bad signatures, forks, failed
outcomes and contradictory action evidence remain review items. Terminal receipts
are source assertions, not independently verified effects.

Audit events form a local SHA-256 checksum chain, verified when reopening state
and reporting. It has no external anchor or signature and cannot prove resistance
to a privileged rewrite or coordinated truncation of state and history.

## Qualification coverage and omissions

The automated tests cover selected fixture-level aspects of pilot A01–A06,
A08, A10 and A11: owner filtering, pinned-key verification, tampering, gaps/forks,
replay, real subprocess death before commit, concurrent writers, restart recovery,
policy mismatch, future timestamps, stale evidence, action outcomes and the
absence of an instruction-to-tool path. These are **partial** acceptance checks,
not completion of those production gates.

The fixture CLI itself has no network authentication, production read delegation, full-history
source export, native collector, receiver-acknowledgement verifier, network
timeout/backoff handling, scheduler, independent heartbeat/alert delivery, external
audit anchor, encrypted retention/backup lifecycle, storage quota enforcement,
monotonic clock-recovery policy, live rotation/revocation, or deployed failover.
Reports evaluate deadlines when invoked; nothing runs between invocations.
Report/history queries currently load local fixture history in memory and are
not qualified for sustained production volume. Deadline or key changes require
a separately designed migration. The seven-day live qualification has not run.

## Next gate

The API now has a separate owner/source-bound Pi **metadata-only** delegation
and durable export contract; see `docs/governance-observer-read-delegation.md`.
It does not expose source signing preimages or independently verify receipts,
and this fixture-only CLI deliberately does not consume it.

The separate `pi-verifier.mjs` / `pi-verify.mjs` now implement **offline**
production-format Pi verification against an independently pinned local trust
manifest. Contract, CLI instructions and custody restrictions:
`docs/governance-observer-pi-verification.md`.

The selected direction is **local verifier; cloud metadata only**. See that
document's local-pilot preflight before selecting real evidence. This cloud
workspace may run synthetic tests, but must not receive real receipt payloads,
signing preimages or full trust files. Host/source selection is not completed,
and no live acquisition, capture or host change is authorized by this direction.

The selected legacy Pi's owner-admission gap and ordered review gates are recorded
in `docs/governance-observer-pi1-ownership-review.md`. This is a read-only review,
not an enrollment procedure or permission to relabel historical receipts.

## Synthetic prospective binding model

The separate `binding_model.py` prototype models role-separated approval,
device possession, one-time challenge consumption, future fixture observations,
revocation and retained epochs in its own SQLite state. It does not modify the
fixture observer or the offline production-format Pi verifier.

```sh
python3 scripts/governance-observer/binding_demo.py --fixture-only
python3 -m unittest discover -s scripts/governance-observer -p 'test_binding.py' -v
```

The demo generates ephemeral synthetic keys only, uses a temporary database and
prints sanitized results; it accepts no real inputs and installs nothing.
Reports always remain `NOT_QUALIFIED`. Signed hash observations do not verify
underlying receipt signatures, action time, ownership or receiver acceptance.
See `docs/governance-observer-binding-prototype.md` for the exact boundaries,
clock/expiry rules, retention limitations and disposable-DB legacy-key regression.

```sh
node --test scripts/governance-observer/pi-verifier.test.mjs
```

Its 23 checks include parity with the real producer implementation, key
substitution, rotation/revocation, future/stale evidence, chain gaps/forks/replay,
atomic checkpoint proposals, payload-free output and bounded CLI input.
All signing keys and vectors used by these tests are synthetic. No real trust
manifest, receipt acquisition, network adapter or scheduled collector is installed.
The production signature needs the full original payload: metadata and redaction
cannot satisfy it. Do not widen the existing metadata capability to obtain it.

The API also implements separate, explicitly enabled transactional metadata
revision epochs; see `docs/governance-observer-revisions.md`. Existing snapshot
bytes are preserved, and no live subscription is created by this repository work.
Those unsigned source-status events do not replace receipt verification or
receiver acknowledgements.

Before real-format acquisition, approve the exact custody
and independent source trust path. Select and approve
the host, operator, privacy/retention rules and external alert channel before
deploying supervised read-only operation. Resolve and witness the Mac
runtime/authentication repair separately. Optional Zo analysis comes later;
corrective operations still require exact per-change approval and target evidence.
