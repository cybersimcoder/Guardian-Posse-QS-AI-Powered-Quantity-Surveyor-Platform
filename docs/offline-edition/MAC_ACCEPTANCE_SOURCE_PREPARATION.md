# Mac acceptance containment: source preparation

**Status: source preparation only. Native execution is deliberately unavailable.**

This is an engineering reference, not an installer or an operator launch SOP.
The operator starting point remains
[Guardian Posse Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
Use the acceptance requirements in
[First-party Hub runtime acceptance](HUB_FIRST_PARTY_RUNTIME_ACCEPTANCE.md).

The operator authorized source changes and disposable fixture tests, not a Mac
launch, database creation, credential copying, installation, Pi changes, service
changes or cutover. Neither this code nor its tests expands that authorization.

## Prepared source controls

`scripts/offline/acceptance/` contains:

| Module | Implemented preparation | Limit |
| --- | --- | --- |
| `contract.cjs` | Exact hash-bound, short-lived, single-attempt scope; explicit non-operational endpoints; synthetic database identity; all effects disabled; immutable policy; exact fresh environment | Hash correspondence is not an approval signature. Listener observations are not port reservations. |
| `profile.cjs` | Deny-default API/database SBPL policy-intent generation, exact loopback endpoints and role-separated write paths | Syntax, library access, kernel denial behavior and child inheritance are **not** qualified. Browser adapter explicitly refuses. |
| `attempt.cjs` | Exclusive, no-follow one-use attempt claim; preservation after uncertain persistence; separate exit/cleanup outcomes | Fixture-tested persistence/completion primitives, not a native launcher or process-group observer. |
| `source-overlay.cjs` | Exact-preimage refusal overlays for API startup, database initialization and all twelve frontend Vite configurations | Pure preparation: no patches applied to the running workspace, original checkout or retained build. |
| `cli.cjs` | Status-only entry; execution and override requests refuse | No application import, native sandbox invocation, database connection or launch functionality. |
| `probe-fixtures.cjs` | Private Linux-only canaries, exact escape links, two freshly allocated test-owned loopback listeners and allowlisted operations | Development fixture machinery, not native confinement or arbitrary-target probing. |
| `probe-child.cjs` | Bounded stdin/output protocol for synthetic child operations with a newly constructed minimal environment in the tests | Child exit does not prove independent process-group exit or inherited native confinement. Darwin invocation refuses. |
| `probe-assessment.cjs` | Baseline/positive-control checks and per-operation classification; rejects missing, duplicate, bootstrap and alleged native evidence | Always a fixture model; even matching synthetic records grant no native authority. |
| `probe-preparation.cjs` | Deny-default fixture policy intent and status; explicit refusal of native probe execution | No native runner, OS-denial observer or qualified runtime-library manifest is implemented. |

Contract bytes use compact `JSON.stringify` serialization followed by one LF.
The external approval digest must cover those exact bytes. Unknown fields,
duplicate keys, changed bytes, invalid dates, stale listener observations,
operational/default endpoints, cross-purpose roots and enabled effects refuse.
There are no default API, UI or test-database ports.

Environment construction does not inherit an ambient environment. PostgreSQL
service files, password files, alternate connection URLs, Node preload hooks,
cloud sessions and integration credentials are not accepted as additions. The
prepared environment contains no database password. Future test-credential
provisioning requires its own reviewed, local-only mechanism; this module does
not acquire credentials or provision a role.

Database comparison requires the exact expected loopback destination, synthetic
database/role, expected cluster identifier and an explicit ownership observation.
Those JSON inputs cannot establish native authority. A future adapter must
directly verify the running disposable instance rather than trusting labels.

## Refusal overlays, not a runnable acceptance lane

The overlay compiler binds input hashes to the exact parent source
`9a13ca0787b002ae3d96d820ef9bf08b664fbd06`. It produces **28 source files**:
fourteen unchanged bodies with a new first guard import, and fourteen guards.
It refuses altered/missing preimages rather than trying to repair a checkout.

The reserved `GP_ISOLATED_ACCEPTANCE` marker refuses on **any presence**, including
empty strings, `0`, alleged qualification JSON and `1`. Refusal occurs before
the guarded module's dependencies can perform application effects during
evaluation. Without the marker, the guard has no action and the original body is
preserved byte-for-byte. This is tested using disposable real ESM fixtures, not
by importing the Hub or a database client.

These overlays do **not** implement a qualified test-mode branch or partially
disable production background work. They intentionally prevent an unqualified
branch from reaching wildcard binds, proxy fallbacks, database initialization
or application imports. Existing normal applications are not changed by
preparing an overlay. Do not apply the overlays to the retained Mac stage.

The original Guardian QS proxy fallback to port 8080 remains unchanged for the
normal profile. It must never be exercised as an acceptance shortcut: a future
qualified lane needs explicit loopback routing and refusal of missing endpoints.
Remaining imports and effectful initializers need a complete review before any
native admission path can be enabled.

## Native qualification remains blocked

The source-preparation entry has no `--run`, `--force`, receipt, flag or
self-declared-qualification bypass. Native kernel-denial probes, browser and
child-process containment, runtime dependency qualification, actual disposable
database ownership, native crash-persistence qualification, application of the
overlay, a fresh build and full import-time side-effect review remain unfinished.

In particular, generating SBPL text is not evidence that `sandbox-exec` exists,
accepts that policy, blocks filesystem/network effects or contains a browser.
Do not weaken denials to make a startup succeed. If the native mechanism cannot
meet the boundary, preserve NOT_READY and propose another reviewed mechanism.

Readiness booleans are a comparison model only. Even an all-true model does not
authorize native launch. Bootstrap HTTP success is never application acceptance.
Exit, drained output and independently verified group termination are distinct;
timeout/IPC loss never implies cleanup or renewed one-attempt authority.
Claim storage flushes both its file and parent directory, but this has not been
qualified against Mac power loss or recovery. A fixture fsync result is not a
hardware durability guarantee.

## Fixture verification

Run in the development workspace, **not on the protected Mac installation**:

```sh
node --test scripts/offline/test-mac-acceptance-preparation.cjs
node --test scripts/offline/test-mac-containment-probe-preparation.cjs
```

The suite uses temporary directories and short-lived synthetic Node helpers.
It never starts the API, frontends, PostgreSQL, a browser or a native sandbox.
It covers exact approval bytes, dates, endpoints, effect refusal, environment
exclusion, lookalike policy rejection, exclusive competing claims, uncertain
persistence, symlink refusal, cleanup classification, source-overlay provenance,
and actual ESM refusal before a disposable imported side effect.

## Prepared probe sources: implementation and limits

The separate probe suite runs only on Linux development fixtures. It creates
private temporary canaries and two freshly allocated loopback listeners, then
cleans up only those owned workspace resources. This cleanup is part of
disposable fixture testing; it is not authority to remove native evidence,
retained builds or operator files. Fixture child helpers use an allowlisted new
environment, bounded input and lifetime, no shell and no operational imports.

Eight operations cover permitted and outside-subtree read/write, two symlink
escapes and permitted/outside-allowlist TCP endpoints. The latter listener is
still a freshly created test resource, never a working service. No database
protocol, browser, DNS request, public endpoint, LAN peer or Pi is exercised.
Lease changes, link substitutions, hardlinked canaries, lookalike scope objects
and attempts to add arbitrary destinations/commands refuse.

**The real unsandboxed baseline must succeed at outside operations.** Its
records deliberately fail the containment assessment. The tests additionally
use labeled synthetic denials to check the model; those denials were not
observed from a Mac kernel. Connection refusal, timeout, missing files and
bootstrap failures cannot substitute for a denial. A failed positive control
or baseline keeps the model inconclusive, and caller-supplied group-exit flags
never become independently verified cleanup.

Policy text grants metadata access within the disposable parent to inspect
fixture identity; data access remains confined to the intended allowed subtree,
source inputs and lease file. This is intent only: syntax, Node startup, actual
system/runtime-library access, symlink enforcement and child inheritance require
separate native qualification. No missing dependency is remedied by a broader
permission grant.

The status-only CLI also accepts `--probe-status`. `--run-probes`, including
force/qualification-label combinations, refuses. The fixture factory and helper
reject Darwin before filesystem/network effects. There is no hidden native
entry: **a native runner and direct native evidence admission are not
implemented in this preparation package**.

Future native work requires a separately reviewed adapter and exact disposable
scope with source/policy/tool identities, fresh owned targets, expiry,
one-attempt disposition and verified cleanup ownership. Browser/helper,
non-loopback, IPv6, UDP, DNS, independent group termination and Mac crash
durability remain unqualified. Do not probe real services or sensitive paths
even when denial is expected; failure of the proposed mechanism must not expose
operational data or contact an unapproved endpoint.

Source tests, source overlays, policy intent and generated hashes are not a new
qualified release, signed native evidence, a replacement installation, hardware
acceptance or production readiness. Applying and compiling a separately reviewed
candidate, native probes and eventual activation each need their own scope.
