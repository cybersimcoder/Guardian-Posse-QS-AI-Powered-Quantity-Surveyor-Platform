# Linux native admission with printed-checklist authority

## Status and scope

**Built candidate; synthetic-fixture verification, not a witnessed live mission.**
This adds the separately versioned `gp.pcm.native-checklist.nc2-posix.v1`
profile after inspection of the pinned PR 45 host-only candidate. The old
`gp.verigate.nc2-host.v1` profile and its literal `nativeRtosDispatch: false`
contracts are not relabeled or weakened.

The user's signed **printed authority checklist** is the human authorization
record for the Statement of Work. It does not require a second electronic human
signature or a new approval service. An authorized local operator must actually
inspect the signed form and scope. A service seal then binds the reviewed scan,
exact job, existing source/node/workspace pins, input and bounded operation.
An administrator designation, unsigned template, uploaded file, chat statement or
`--yes` flag is not a signed checklist.

The tests use explicitly marked **synthetic PDF fixtures and disposable keys**.
They do not prove that a real person signed anything, that an existing installed
agent emitted an observation, or that a physical Mac/Pi is qualified. No actual
signed operational checklist was provided during implementation.

## Implemented execution boundary

1. `requestJob` verifies separately pinned signed observation and bounded-request
   envelopes. The request must bind the exact observation, node and workspace.
   Input is 1–4,096 bytes; no arbitrary shell/operation/executor field exists.
   These are explicit new adapter contracts, not a claim that existing field
   agents already emit these schemas.
2. `prepare` retains a REQUESTED PCM job and prints its full scope and job digest.
   It does not approve or execute anything.
3. `approve` requires an interactive local terminal, comparison of the job digest
   on the **actually signed** paper form and an explicit signature-review
   statement. It privately retains the exact PDF/PNG/JPEG bytes, document hash
   and sealed review. The software does not recognize handwriting.
4. `run` revalidates the retained scan, machine seal, runtime/binary/input/policy
   bindings and unrevoked/unexpired authority. An atomic SQLite transaction
   commits SPENT **before** any native process receives its payload.
5. The separately built admitted executable verifies the Ed25519 permit itself.
   Its public authority key, policy and private admission directory are compiled
   in. It checks input, job ID, five-minute maximum grant, expiry and revocation,
   then exclusively creates and fsyncs the native spend before scheduling.
   The FreeRTOS POSIX worker rechecks expiry/revocation immediately before NC2.
6. Actual native NC2 encode/decode runs in the existing vendored FreeRTOS POSIX
   scheduler. The result exports the exact encoded artifact and permit digest;
   the supervisor independently decodes it before retaining a source-sealed result.
7. `deliver` launches the fixed receiver entry point in a **separate process**.
   It has a distinct signing key and store. It independently reads retained
   canonical approval/result evidence, verifies the paper hash and machine seals,
   checks the native spend, and re-decodes the artifact.
8. The receiver durably commits its acknowledgement before returning it.
   The source closes only after verifying both the pinned receiver signature and
   matching receiver-retained readback. Exact retries recover the original
   acknowledgement, never execute NC2 again. `verify` is readback-only.

### Important distinctions

- The existing diagnostic `gp_rtos_service` is deliberately preserved. It
  remains **ineligible for governed dispatch**. Only the new, exact pinned
  `gp_rtos_admitted_service` has this admission contract. That new build rejects
  `--roundtrip`, `--once`, `--service`, missing/forged permits and reused permits.
- This native artifact is the C `NC2`-header/flag-token format. It is not the
  older host-component SDK's headerless packed/raw envelope. The receiver uses
  an independently implemented strict decoder for the C format; it never
  presents one format as the other.
- Same-host process and store separation is not independently operated
  production custody. Trusted local OS account, supervisor, key custody,
  OpenSSL library and private files remain inside the boundary.
- This does not protect against a hostile root/same-UID administrator, signer
  compromise, filesystem rollback/truncation or dependency replacement.
  Existing diagnostic programs and arbitrary trusted-account code are not
  globally disabled by this candidate.
- Native revocation/expiry checks cover the pre-effect boundary. Supervisor
  cancellation is bounded best-effort in flight; completed computation is not
  undone. It is not a hardware preemption or WCET claim.
- Machine signatures and OpenSSL are not human handwriting verification,
  release signatures, FIPS validation, Isabelle checks or certification.

## Private configuration and keys

Use Node 22+ on Linux and already-approved toolchain/dependencies. No automatic
installation, enrollment, production key creation or service activation occurs.
The builder uses a selected installed OpenSSL development header/library pair;
it never downloads packages.

Create separately reviewed, **new**, mode-0700 source PCM, native-admission and
receiver directories. Do not reuse an installed Hub's keys/state without a
separate custody review. Retain existing working Mac/Pi identities and services.
All referenced private files/configurations must be absolute, nonsymlinked,
owned by the local operator and mode 0600. Existing operational credentials
must stay on their host and never be pasted into chat or source control.

The source config is a private JSON document with exactly these fields:

```text
root, nativeRoot, binary, binaryDigest, policyDigest,
authorityPublicPem, authorityPrivateKeyFile,
sourcePublicPem, sourcePrivateKeyFile, reviewerId,
observationPublicPem, requestPublicPem,
receiverPublicPem, receiverConfigFile,
opensslInclude, opensslLib, workspace, node
```

Public PEM fields contain independently selected public keys; private-key fields
are local file paths. The printed-checklist service authority, source and receiver
must be distinct Ed25519 identities. `reviewerId` is the reviewed local operator,
not an email-to-admin role lookup. The local OS account/configuration is the
authority for performing the interactive review; this does not join platform
JWT or Clerk ownership.

The separate receiver's private config has exactly:

```text
root, authorityRoot, nativeRoot, authorityPublicPem, sourcePublicPem,
receiverPublicPem, receiverPrivateKeyFile, workspace, node,
binaryDigest, policyDigest
```

`authorityRoot` points to the source's retained PCM store for read-only historical
lookup. The source never receives the receiver's private key. The new binary is
bound to its native state directory at build time; moving the directory or
rebuilding the binary requires new source/binary review and appropriately bound
paper authority, not a silent fallback.

## Numbered operator procedure

These are commands with operator-supplied real paths, not ready-to-run credentials
or fabricated release IDs. Run each command with the repository's reviewed
Node 22+ executable; do not start the ordinary API, app or installer.

1. Verify the selected complete source and toolchain. Record the Linux sandbox,
   existing services and recovery boundary. Obtain public trust pins and the
   local operator assignment through your existing authority process.
2. Prepare the private source/native/receiver configurations and key references.
   With an unused absolute output path, run:

   ```text
   node scripts/offline/native-admission/cli.mjs build --config SOURCE_CONFIG --output NEW_BUILD_DIRECTORY
   ```

   Retain the returned binary path/digest; review and bind them in both configs.
   The builder does not edit configs or install the executable.
3. Obtain actual producer-signed records matching the adapter contracts below.
   Do not turn the synthetic test records into live observations.
4. Create a new exact job and job-bound printable checklist:

   ```text
   node scripts/offline/native-admission/cli.mjs prepare --config SOURCE_CONFIG --observation OBSERVATION_JSON --request REQUEST_JSON --output NEW_PRIVATE_JOB_DIRECTORY
   ```

   Print its `authority-checklist.html`, review the values, and obtain the
   actual human signature. The one-hour job window is on the form. A changed or
   expired job needs fresh appropriately bound authority; never copy a signature.
5. Scan the signed form privately as PDF/PNG/JPEG. In a local interactive
   terminal, compare the signed job digest and register the review:

   ```text
   node scripts/offline/native-admission/cli.mjs approve --config SOURCE_CONFIG --job JOB_ID --scan SIGNED_SCAN
   ```

6. Execute once, using the retained `input.bin` from the job directory:

   ```text
   node scripts/offline/native-admission/cli.mjs run --config SOURCE_CONFIG --job JOB_ID --input PRIVATE_INPUT
   ```

   Local success is acknowledgement-pending, not receiver completion.
7. Deliver and verify the exact retained evidence:

   ```text
   node scripts/offline/native-admission/cli.mjs deliver --config SOURCE_CONFIG --job JOB_ID
   node scripts/offline/native-admission/cli.mjs verify --config SOURCE_CONFIG --job JOB_ID
   ```

   `NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE` requires authenticated retained
   readback. `productionReady` remains false. Verification uses local retained
   files and a public-key-only, read-only receiver-store check; it requires no
   signing private keys or network access and does not assert live availability.
8. For revocation, use `revoke --config SOURCE_CONFIG --job JOB_ID`.
   For an interrupted SPENT record, `reconcile` records UNKNOWN only when
   recorded worker/supervisor PIDs are absent; a live or reused PID blocks it.
   No process is killed merely from a stale PID record. UNKNOWN is never
   automatically retried. SIGINT/SIGTERM during dispatch requests bounded
   process-group termination and retains a non-retryable uncertain outcome.
9. Preserve private signed scans, PCM DB, native spends, source evidence and
   receiver DB together. Do not publish reconstructible input, private keys or
   signed forms. Never replace these files to clear a failed gate.

### Signed producer adapter bodies

Both envelopes are `{body, signature}`. Signatures are Ed25519 over the SHA-256
of recursively sorted-key canonical JSON, as maintained in `common.mjs`.
Public identity pins come from the local configuration, not the envelope.

```text
observation body:
  schema = gp.lsoa.native-observation.v1
  node, workspace, observedAt (Unix seconds), inputBase64 (canonical, 1–4096 bytes)

bounded request body:
  schema = gp.spiderclaw.bounded-nc2-request.v1
  node, workspace, requestedAt (Unix seconds)
  observationDigest = hash of complete signed observation envelope
  operation = nucleus.nc2.admitted-roundtrip
  maxInputBytes = 4096
```

Observation/request order, age, exact fields and identity bindings are checked
when preparing the job. The bounded request is not approval. A valid signed
printed checklist and runtime permit are still required.

## Verification

Measured in this Linux sandbox using Node v22.23.4 and an already-installed
matching OpenSSL 3.4.1 development/runtime pair:

- **17 new admission/authority/receiver tests passed.**
- **24 existing native bridge/handoff regressions passed.**
- JavaScript syntax and whitespace checks passed.
- New tests include the actual admitted C executable, a separate receiver
  process, and public-key-only offline verification with unchanged DB hashes.
- Cancellation testing covers committed PCM spend before payload release;
  existing process-group regressions cover deadline termination. No hardware
  timing or instantaneous mid-codec revocation guarantee is claimed.
- Ordinary application services, production credentials and installed devices
  were not activated or modified.

```text
node --test scripts/offline/native-admission/native-admission.test.mjs
node --test scripts/offline/test-gp-rtos-mac-hub-bridge.mjs scripts/offline/test-gp-rtos-bridge-handoff.mjs
```

On Nix, set `GP_TEST_OPENSSL_INCLUDE` and `GP_TEST_OPENSSL_LIB` to the already
installed matching development include/library directories for fixture builds.
The tests use disposable directories, service/agent keys and plainly synthetic
scan bytes. They exercise actual native admission/dispatch, separate receiver
processes, signature/readback failure, exact replay, expiry/revocation,
interruption and spent-state recovery. They are not actual handwriting review
or an installed-agent acceptance run.

## Remaining blocked gates

Actual signed operational checklist, actual LSOA/SpiderClaw producer readback and
witnessed full Linux mission remain unqualified until supplied and run. Remote
receiver custody, key rotation/history, signed release authenticity, Windows/Mac
adapters, on-target timing, generated-codebook CRTA, Isabelle and installation
READY require their own real evidence. None is inferred from fixture success.
