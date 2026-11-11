# Real sandbox broker integration — incomplete production chain

This change implements a durable sandbox admission broker and a **fixed Linux
boundary probe**, not an Isabelle evaluator, native GP_RTOS dispatch, codebook,
CRTA attestation, or production supervisor. Existing NC2/profile/permit schema
packets are unchanged. No proofs, installations, Mac services or deployments
are performed by these tests.

## Baseline source qualification — 2026-11-11

The candidate was reconciled with master
`55bda55400da886738268eef07f1d31c23454c6c` using a normal merge. Only the
generated unsigned source inventory conflicted. No deployment profile,
dependency version, authentication policy or feature opt-in was changed.

Fresh local checks on that integration passed:

- Frozen offline dependency installation across 37 workspaces, hooks disabled.
- Shared-library and Nucleus SDK builds, full API TypeScript check and API
  production build. The older PR description's baseline typecheck failure is
  historical and does not describe this reconciled source.
- All 30 broker/authentication/governance tests with
  `GP_ISABELLE_ISOLATION_TESTS=1`, including all five actual Linux namespace,
  read-only filesystem, network-denial, durable-spend and independent-process
  cases. These use disposable identities and private SQLite fixtures, not a
  human production approval or a real Isabelle evaluator.
- 24 standalone harness process-contract regressions and five download
  fixtures. Their fake toolchains and component checks are not kernel evidence.
- Shell/JavaScript syntax, integration-relative whitespace and regenerated
  unsigned source-inventory verification.

The source remains default-off; the public evaluator still returns BLOCKED
without launching a substitute probe. Required hosted checks must qualify the
exact pushed head separately. Draft promotion and any protected merge are
separate from production activation and the end-to-end acceptance gates below.

## Implemented boundary

- Authenticated admin routes reuse `requireAuth`, `requireAdmin` and canonical
  governance approval records; a client `approved` flag or serialized permit
  cannot authorize execution.
- `/api/isabelle-sandbox/jobs` accepts only one of the four fixed sessions.
  Its action appears in the existing Governance Operations review stream.
- Use existing `/api/governance-actions/approve` to review the exact job digest.
  Then `/api/isabelle-sandbox/jobs/:id/authorize` accepts only that committed
  approval reference. Expiry is five minutes from the original approval time,
  not from a retry. `/run` and `/revoke` accept empty bodies only.
- SQLite `BEGIN IMMEDIATE` serializes revocation, irreversible consumption and
  the broker-store-wide sandbox slot. All instances must share that private
  directory; changing directories is not a failover/recovery mechanism.
  `synchronous=FULL` commits spend before launch.
  No promise of exactly-once execution, power-loss testing, or a hard kernel
  start deadline is made. Consume-first revocation returns `TOO_LATE`.
- A crash-left SPENT/unknown entry is never refunded or automatically retried.
  An uncertain worker retains the slot. There is intentionally no public
  reconciliation, force-release, resume, or bulk process-kill endpoint.
- A fresh namespace/chroot runs only the reviewed probe, with no inherited
  credentials, no host home/work/tmp/proc, no external network interface,
  read-only runtime/source binds, dropped capabilities and no-new-privileges.
  A live controller bounds wall time and output bytes; OS limits bound CPU,
  address space, file size and descriptors. An independent orphan watchdog
  is not implemented. This is **not qualified containment for hostile Isabelle/ML**;
  UID/thread accounting, cgroups, toolchain closure and Mac supervision remain
  unqualified. Do not load arbitrary programs or treat the helper as a general
  sandbox. Run its wrapper only through the broker tests.
- Logs form an unkeyed local hash chain, checked before state transitions.
  This catches retained corruption, not malicious rewriting/truncation by the
  host owner. There is no independent signature, external anchor or certification.

## Default-off API / no deployment

The route does not initialize SQLite or launch a process on import. It requires
both `GP_ISABELLE_SANDBOX=1` and an absolute, private (0700)
`GP_ISABELLE_SANDBOX_DIRECTORY`; neither is set by this change. It refuses
`NODE_ENV=production` and any `REPLIT_DEPLOYMENT` marker, even with the opt-in.
Authentication behavior and the original standalone/manual Isabelle harness
are not changed.

The public route always constructs an **unqualified Isabelle plan**, not the
test probe plan: even a genuine approval returns `BLOCKED`, with zero starts,
until a qualified evaluator is actually implemented. No request can select
the probe or supply a command, executable, source path, permit or environment.
The existing manual harness is not evidence of this governed entry boundary.

## Repeatable checks

From `artifacts/api-server`:

```sh
GP_ISABELLE_ISOLATION_TESTS=1 node_modules/.bin/vitest run src/services/isabelleSandbox.test.ts \
  src/routes/isabelle-sandbox.test.ts \
  src/routes/agents-governance-approval.test.ts \
  src/lib/governance-action.test.ts --maxWorkers=1
```

Requires Node 22 with `node:sqlite` and Linux namespace/mount/chroot support for
positive probe cases. The flag opts into actual worker processes. Without it,
five positive isolation cases are NOT RUN, never counted as acceptance.
Missing isolation capabilities are a blocker, not a
reason to remove the boundary or claim acceptance. CI runs only the portable
admission/authentication subset; local positive probe results are separate.

The worker tests use real SQLite transactions and actual isolated processes,
including two independent competing Node brokers. HTTP tests use the actual
session signing/verification and admin middleware with ephemeral test-only
signing material; no customer credentials are needed or printed. They do not
exercise a real human login or live Postgres approval issuance. The crash-left
SPENT test injects retained state; it is not an observed OS-crash acceptance.

## Remaining end-to-end acceptance blockers

1. Existing Isabelle executable/toolchain accessible on its actual host; no
   executable is visible in this Linux sandbox. Never silently install one.
2. Immutable complete theory/toolchain/session snapshots and a qualified worker
   and resource supervisor for that host (Apple Silicon requires a Mac adapter).
3. Native RTOS dispatch and the complete separately specified private entry
   contracts (this broker is not a conformance implementation),
   including real kill/crash/acknowledgment fault injection.
4. Actual kernel evaluations, source/toolchain/job-bound verification, retained
   independently authenticated receipts, and profile readiness transitions.
5. Human sign-in/review through the UI and production-equivalent configuration.

Every current result has `selectedProfileComplete: false` and
`productionReady: false`. `COMPONENT_PASS` means only that the fixed reviewed
probe passed; never count it as an Isabelle or full-chain acceptance result.
