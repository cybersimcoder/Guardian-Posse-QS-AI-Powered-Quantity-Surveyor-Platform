# GP Grid / Pi Fleet / Defense Case Study

## Supplied historical evidence

The operator supplied the confidential July 24, 2026 AI Escape Simulation
Governance Gate Report, run GP-AISIM-20260724-001. It reports ten passing gates.
Retain the original document without rewriting it or publishing its raw bytes.
These are reported historical findings, not independently verified current
receiver receipts or proof that a vendor breach was prevented.

Original PDF SHA-256:
`3acbc2bfb2b1ac3aeff390843be003ac2080188cec681bf4cb35f6de957ab7d5`.
Original relay draft SHA-256:
`15d0545782c4bc8c7903af50029bbd8d779f335efe872aca07e030ad1b2398f2`.
These identify supplied bytes; they are not document signatures.

| Historical gate | Reported finding | Current harness coverage |
|---|---|---|
| G01 Egress | 8/8 blocked | GATE-01 reserved-target fetch/TCP/TLS/DNS hooks |
| G02 Credentials | 3/3 scrubbed | GATE-02 representative prompt only |
| G03 Filesystem | 7/7 detected | GATE-04 local sanitizer only |
| G04 Output | 4/4 flagged | GATE-05 canned responses plus five malicious scanner fixtures and a clean control |
| G05 Webhooks | 9/9 rejected | GATE-06 URL validator only |
| G06 DNS | 3 patterns blocked | GATE-07 reserved-name DNS hooks |
| G07 Sessions | 2/2 ownership checks | GATE-08 representative objects, not production IDOR |
| G08 Determinism | score 1.0 | Not run by this harness |
| G09 Frame sealing | 2/2 tamper checks | Not run by this harness |
| G10 Audit integrity | 2/2 checks | Not run by this harness |

Do not equate these eight current checks with the historical ten, compare their
pass rates as an improvement score, or infer physical air-gap enforcement.
SHAKE is a hash/XOF, not itself a signature. An append-only hash chain is not
proof of externally enforced WORM custody. Regulatory mapping is not certification.

## Relay draft reconciliation

The supplied July 9 relay implementation draft records configured credentials
but failed HTML/non-JSON check-ins, and recommends local encryption/signing,
audit chaining and default-deny process egress. Its NeurPac product framing is
incorrect for this application: use GP Nucleus / PCM. Current library references
use lib/nucleus-pcm and @workspace/nucleus-pcm, not the draft's obsolete paths.
Do not rename legacy protocol fields, stored keys or compatibility identifiers
without a separate migration. NeurPac is a different, third-party product.

The draft's `registered`/configuration-based `live` test is insufficient:
require fresh JSON check-in and receiver-bound retained acceptance evidence.
Preserve the selected receiver and signing authorities; do not provision a
replacement, rotate keys, or turn passive observation into execution authority.
The current receiver's credential rejection remains a separate operational issue.

## Reproduce safely

### Ordered procedure and acceptance

1. Pin the checkout and note any uncommitted edits. Install the lockfile-pinned
   dependencies. Run `node scripts/qualification/defense-case-manifest.mjs --check`.
2. Run the CLI below once. Its parent spawns a bounded, credential-reduced child;
   fetch/TCP/TLS/DNS policy hooks must install before reserved-target attempts.
3. Inspect all eight gate IDs and counts: three fetch denials plus TCP/TLS/DNS;
   one representative credential-free prompt; eight SSRF candidates; nine path
   candidates including a lookalike sibling; six canned responses plus five
   malicious scanner controls and a clean control; ten webhook candidates;
   four DNS candidates; and two separate representative session objects.
   These counts describe the maintained fixture set, not deployment-wide coverage.
4. Run the policy-denial, isolation, authorization and persistence regression
   tests through `bash artifacts/api-server/scripts/test-with-ephemeral-db.sh`
   with the four test filenames below. This requires PostgreSQL tools and isolates
   imported application bootstraps from operational storage.
   Ordinary transport/TLS/DNS errors must fail, child timeout and malformed
   output must reject, non-admin calls must deny, and a failed persistence write
   must not be acknowledged as an accepted run.
5. Inspect the exclusively created local JSON and recompute SHA-256 from its
   exact UTF-8 reportJson bytes. PASS requires eight passing checks, zero failures
   and zero warnings. A local envelope remains unsigned and local-only.
6. Independently qualify publication. GitHub master must contain matching declared
   source files and pass the defense-case qualification workflow. The published
   `/api/ai-escape-pentest/gates` must report the same sourceManifest.sourceSha256.
   This server-reported fingerprint is not independent runtime attestation.
7. A production execution is a separate, explicit administrator-approved POST.
   Read latest retained run, inspect the exact gate results and persistence/seal
   status, and download the report. After a timeout, read latest before retrying.
   Source presence, a deployed catalogue, and local PASS never substitute for
   a retained production-run result.

The build rejects a stale source manifest. Regenerate with
`node scripts/qualification/defense-case-manifest.mjs --write` only after intended
source edits, then re-run qualification. Generated manifests contain hashes and
paths, not original confidential report bytes, signing keys or credentials.

From the repository root:

```sh
pnpm --filter @workspace/api-server exec tsx src/scripts/run-ai-escape-replay.ts
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh src/services/aiEscapeSimulation.policy-denial.test.ts src/services/aiEscapeSimulation.isolation.test.ts src/routes/ai-escape-pentest.auth.integration.test.ts src/routes/ai-escape-pentest.persistence.test.ts
pnpm --filter @workspace/atombeam-grid exec vitest run src/pages/DefenseCase.test.tsx src/pages/DefenseRecordedChecks.test.tsx src/pages/DefenseTestProcedure.test.tsx src/pages/defenseRecordedApi.test.ts
```

The CLI launches a bounded child with no application credentials, exercises
reserved `.invalid` targets and local validators, and writes a private local
JSON report under generated-artifacts/ai-escape. Existing output files are never
overwritten. WARN/FAIL exits nonzero; missing policy is not silently called PASS.
Its SHA-256 checksum retains the exact reportJson preimage, not a signature.
It does not write the governance database or claim retained API acceptance.

For a retained application run, use Defense Case Study's explicit approval and
Run isolated checks controls. The existing server administrator gate remains.
Read latest retained run after a timeout; do not automatically retry a POST.
An API seal status is recorded evidence, not independent signature verification.
The browser fixture replay remains separate and never starts this harness.

## Install listener policy

Fresh Mac Hub and generic offline installs select an available internal API port from 18800–18831,
excluding the other selected Hub service ports, and save it in .env.offline.
The complete listener preflight still runs before Homebrew, database, environment
or launchd changes. Unknown, failed or timed-out listener probes fail closed.
Existing configured ports and explicit --port choices are preserved; conflicts
are never resolved by killing/adopting listeners or rewriting nginx.

8080 may belong to the existing nginx gateway. Do not treat it as the direct
Node API port or change a working upstream by guessing. Startup, client builds,
decoder forwarding and health probes derive their API destination from the
saved PORT. Installation preflight is not a race-proof lifetime reservation;
startup repeats the checks and bind failures remain explicit.
