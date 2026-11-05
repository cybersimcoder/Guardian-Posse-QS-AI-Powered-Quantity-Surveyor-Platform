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
```

The suite uses temporary directories and short-lived synthetic Node helpers.
It never starts the API, frontends, PostgreSQL, a browser or a native sandbox.
It covers exact approval bytes, dates, endpoints, effect refusal, environment
exclusion, lookalike policy rejection, exclusive competing claims, uncertain
persistence, symlink refusal, cleanup classification, source-overlay provenance,
and actual ESM refusal before a disposable imported side effect.

Source tests, source overlays, policy intent and generated hashes are not a new
qualified release, signed native evidence, a replacement installation, hardware
acceptance or production readiness. Applying and compiling a separately reviewed
candidate, native probes and eventual activation each need their own scope.
