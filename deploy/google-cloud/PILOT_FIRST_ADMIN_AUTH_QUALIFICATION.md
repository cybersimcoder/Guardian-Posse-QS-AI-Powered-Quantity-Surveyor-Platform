# Pilot first-admin and authentication coverage qualification

**Status: NOT QUALIFIED; no enrollment, credential handling or API start.**

A cloud-only deny guard is now [prepared in source](PILOT_FIRST_ADMIN_GUARD_PREPARATION.md)
for a future newly signed candidate. The observations below still describe
the retained older signed release, not a promoted or modified installation.

This is an admission checklist for the exact signed candidate with manifest
`2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`,
not an instruction to turn on local mode or open a sign-in endpoint on the
Google VM. Continue to preserve the disabled, activation-blocked service,
loopback-only PostgreSQL and existing outbound isolation. The installed release
was not modified.

## Reproducible signed-source evidence

Run the **local** static assessor, not on the VM:

```bash
node scripts/cloud/assess-pilot-first-admin.mjs \
  generated-artifacts/gp-cloud-signing-candidate-20261114 \
  generated-artifacts/pilot-readiness-review/auth-inventory.json
```

Choose a *new* output filename if the inventory already exists. The assessor
reruns the pinned publisher-signature and release-inventory check, checks the
API payload hash before and after extraction, checks the signed application
chunk against the signed static inventory, then inspects text only. No app
module is imported. The report is ignored by Git, is not an authentication
receipt, and must say `FIRST_ADMIN_AND_AUTH_COVERAGE_NOT_QUALIFIED`.

The signed application chunk SHA-256 is
`9cc872520d82d8501a645c72cc00a38e94e568aacc61488c7b224825e282744b`.
The assessment found the following *route shapes*, not runtime authorization
verdicts. All paths are relative to the API router:

| Method and path | Route-level middleware slots observed | What remains unproved |
|---|---:|---|
| GET `/platform/setup-status` | 0 | Exposure and information policy |
| POST `/platform/setup` | 0 | **Owner-authorized first-admin admission** |
| POST `/platform/login` | 0 | Identity binding, revocation, brute-force handling |
| POST `/platform/accept-invite` | 0 | Invitation custody and replay handling on target |
| GET `/platform/me` | 1 | Verified session and ownership |
| POST `/platform/change-password` | 1 | Verified session and safe password rotation |
| GET `/platform/users` | 2 | Admin role and tenant scoping |
| POST `/platform/invite` | 2 | Admin role and invitation scope |
| PATCH `/platform/users/:id` | 2 | Role escalation/disable rules |
| DELETE `/platform/invites/:id` | 2 | Admin role and revocation history |

The signed app lists setup in the Clerk-bypass public-path expression, and
its setup route has no route-level middleware slot. Its handler checks an
empty users table, takes a transaction advisory lock, inserts a `superAdmin`,
and rejects subsequent setup once any user exists. The lock prevents two
parallel first accounts, **not** an unapproved caller claiming the first one.
The bypass appears in both Clerk middleware passes regardless of local-mode
selection. Hosted mode alone does not make the existing local setup route
safe; [the signed-path comparison](PILOT_IDENTITY_PATH_COMPARISON.md) treats
closing that route as a shared prerequisite.
Middleware slots on other routes are only syntax observations: their minified
implementations, parent-router guards, browser callers and server-side role
decisions must be traced/tested separately. `GP_AUTH_MODE=local` skips Clerk
decoration; it does not prove every other route accepts a platform session.

## Required first-admin admission control

There is currently no approved cloud first-admin enrollment path. Before an
empty database is ever exposed to a reachable application:

1. Select the cloud identity topology explicitly. The workspace's managed
   Clerk instance and its development keys are not automatically admitted to
   this VM. The local Hub account system is not automatically cloud-ready.
2. For any local-account path, change and re-sign a **new** candidate so a
   public setup POST cannot create a privileged account solely because the
   table is empty. Prefer an operator-controlled installation channel bound
   to this instance, exact candidate and target database. The existing release
   cannot be patched in place while retaining its signature.
3. Bind the first-admin grant to an independently verified, owner-authorized
   human and installation receipt. Use a one-use, short-lived target-side
   admission capability or equivalent root-controlled handoff with audit and
   replay rejection. Merely knowing the public route or having a platform
   signing key is not first-admin authority. No passwords, bearer tokens or
   private keys belong in chat, logs, the signed bundle, or this report.
4. Deny setup **before** a database insert when authority is absent. After
   completion, seal the enrollment state so a dropped/deactivated user cannot
   re-open the first-user window; preserve the already-created account and
   receipt on retry. Independently inspect any existing roles/users before
   migration or enrollment; do not silently overwrite them.
5. If a hosted identity topology is selected instead, keep the local bootstrap
   route unreachable or explicitly denied. Qualify real hosted verification,
   key provenance and server-side roles without copying workspace development
   credentials or weakening outbound policy.

No such control was built into or activated on the currently signed release
by this review. **Do not run the existing setup route on the VM.**

## Required negative and positive qualification matrix

All tests below need a **separate, disposable synthetic database and
separately approved test environment**, not the stopped VM service. Never
use a passing port or bootstrap health response as a substitute for these
results. Record the exact signed candidate, test identity scope and receipts.

| Scenario | Required result |
|---|---|
| Anonymous first setup with empty users | Denied; zero users inserted |
| Unapproved operator or wrong instance/database/manifest | Denied before insertion |
| Explicitly approved operator, one-time admission | Exactly one correctly scoped first administrator |
| Two concurrent valid/invalid setup attempts | One authorized grant at most; invalid attempt never wins |
| Replay, expiry, lost response and retry | No second grant; recover the original sealed outcome |
| Existing, disabled or deleted admin / altered users table | No implicit reopening of setup |
| Anonymous, expired, forged, wrong-source or cross-tenant JWT on protected paths | 401/403, not a read or mutation |
| Viewer/operator on admin-only paths | 403; admin authority server-verified |
| Hosted identity on local route, or platform token on hosted route | No cross-mode authority unless explicitly designed and tested |
| Browser sign-in to API and sign-out/session revocation | Matching verified identity, denial after revocation |
| Machine/device routes | Their own enrolled-key/ticket gate; never inherit first-admin or browser authority |

To qualify **coverage** rather than just bootstrap, trace the *parent mount,
both Clerk bypass passes, route middleware and handler guard* for representative
paths across products, then exercise each under anonymous, viewer/operator,
admin, cross-tenant and machine identities as appropriate. Start with the
signed paths `/platform/me`, `/platform/users`, `/telemetry/nodes`,
`/telemetry/pi2/bootstrap-tokens`, `/crm/candidates` and
`/admin/sessions`, plus any product proposed for pilot use. Those paths
were observed in the signed API inventory; their authorization has **not**
been qualified by the static scan. Frontend setup/login pages and session
transport must be checked against the signed frontend bundles, not assumed
from the present workspace source.

## Acceptance boundary

The local assessor passed its signed-source checks and three automated
tests, including changed-byte, missing-route and middleware-shape rejection.
That establishes a reproducible **finding**, not an authorized enrollment,
protected-route matrix, login demonstration or permission to start the API.
Remaining gates include the database/startup-effect review, target-local
credential delivery, an approved auth design and a new signed candidate if
the public first-admin behavior is changed. Live-data admission is separate.
