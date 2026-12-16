# Opt-in API-only component control

Status: source preparation and synthetic/Linux process qualification. Not
installed on the working Mac; not signed release media or native acceptance.

## 1. Current-Mac stop condition

The legacy Hub starts the API directly through pnpm/tsx. It has no API control
socket. Do not kill or adopt that process, activate an unrelated standalone
launchd job, patch files and assume hot reload, or restart the shared Hub under
API-only authorization. This implementation cannot retrofit a running legacy
parent process. Initial introduction requires a separately reviewed native
transition and explicit authorization for any shared-Hub interruption.

Keep the working Hub, existing source and generated exports, configuration,
database, accounts, keys, nginx, both field services, Pis and historical receipts.
Do not rerun installation, provisioning or migrations as a repair.

## 2. Future opt-in startup

Only after native transition approval, set `GP_API_COMPONENT_CONTROL=1` through
the existing reviewed Hub configuration procedure. The default stays legacy.
The existing Hub starts the controller in its normal tracked API child slot.
The controller stays alive during an API-only handoff, preserving Hub ancestry;
it does not create a second launchd job or take ownership of field services.

The source lane retains the existing selected pnpm command, API working directory,
and inherited configuration. It supports restarting unchanged source, not
overwriting a running checkout. Source and shared-library fingerprints must
still match. Source-to-compiled switching is explicitly refused.

For future compiled-to-compiled updates, first independently qualify the initial
compiled lane and its complete dependency/build layout. Initial compiled entry
and candidate entries must end in `artifacts/api-server/dist/index.mjs`.
Preserve the previous immutable build, dependencies and configuration for
rollback. No startup mode, Node version or configuration migration is implicit.

## 3. Read-only plan and bounded activation

Use the installed controller CLI with the exact canonical installed `--root`.
`status` and `plan` are read-only and return a `planId` bound to the manager epoch,
API identity, launch descriptor and generation. On a legacy installation they
return `API_COMPONENT_CONTROLLER_NOT_INSTALLED`; this is a stop, not a repair.

The supported command shapes are:

- `node scripts/offline/api-component-control.mjs plan --root ABSOLUTE_ROOT`
- `node scripts/offline/api-component-control.mjs restart --root ABSOLUTE_ROOT --plan-id EXACT_PLAN --confirm-api-interruption --confirm-no-active-work`
- `node scripts/offline/api-component-control.mjs activate --root ABSOLUTE_ROOT --plan-id EXACT_PLAN --entry EXACT_COMPILED_ENTRY --sha256 EXACT_ENTRY_SHA256 --confirm-api-interruption --confirm-no-active-work`

These are syntax references, not filled-in Mac activation commands. Obtain
separate approval for the exact target, candidate, pause and recovery plan.
Confirm no active work and reconcile unknown writes first. The acknowledgements
are local operator attestations, not authenticated human/governance approval.

Only the controller's isolated API process group receives SIGTERM. The complete
live group must disappear before a replacement starts. No automatic SIGKILL,
port/name kills, force-unlock, alternate API port, or duplicate API is permitted.
PID birth/owner, private socket, stale plan and operation-serialization checks
remain enforced. Initial startup also requires an actual Hub ancestor.

Health requires a listening PID in the owned API group and a JSON 200 response
from its literal-loopback `/health`, without redirects. This is availability,
not signed identity, all-route correctness, unchanged records, or governance.
Witness the authenticated native capture and preserved products separately.

## 4. Rollback and uncertain outcomes

An unhealthy replacement is stopped and its complete group verified gone
before the original launch descriptor is retried. A failed stop or unknown
spawn identity prevents another launch. Failed intent recording leaves the
old API untouched. Failed terminal recording does not trigger another
interruption of a healthy replacement or claim recorded completion.

Rollback restores the previous launch descriptor, not mutated source,
dependencies, database writes or external effects. Entry hashes do not seal
the full dependency closure. Require complete staged-build qualification and
applicable release signatures outside this controller; never mutate retained
rollback inputs. The controller is not a sandbox or protection against an
attacker already controlling the same local OS account.

Local unsigned operation records remain private. Occupied or stale control
directories are not automatically deleted or adopted. Lost CLI responses
mean outcome unconfirmed: inspect `status` and retained records before retry.
No result clears govRnd or establishes production/release readiness.
