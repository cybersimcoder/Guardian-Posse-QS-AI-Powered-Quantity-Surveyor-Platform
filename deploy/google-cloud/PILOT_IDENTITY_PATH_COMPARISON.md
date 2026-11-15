# Pilot identity paths: signed-release comparison

**Decision: neither path is admitted; API remains disabled and
activation-blocked.** This compares the retained publisher-signed candidate
(`2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`)
without selecting an authentication mode, moving keys, contacting an identity
provider, running the API, or changing Google Cloud resources.

The shared [deny-only cloud guard](PILOT_FIRST_ADMIN_GUARD_PREPARATION.md)
has subsequently been prepared in source. It has not been built into a new
complete release, signed or installed; the comparison below remains about
the retained signed candidate.

## Evidence and limits

`scripts/cloud/compare-pilot-auth-frontends.py` rechecks the publisher signature
with the independently pinned archive verifier, checks the hashes of all ten
web payloads before and after scanning, and records only whether selected
identity strings appear in their JavaScript/HTML. It does not print any
publishable key, secret or bundled source. Reproduce locally using a **new**
ignored output path:

```bash
python3 scripts/cloud/compare-pilot-auth-frontends.py \
  generated-artifacts/pilot-readiness-review/frontend-identity-markers-next.json
```

The separate `scripts/cloud/assess-pilot-first-admin.mjs` rechecks the signed
API, ten platform-route shapes and the public setup path. Four frontend
scanner fixtures and three first-admin assessor fixtures passed locally.
These static flags and tests are **not** live sign-in, token-verification,
frontend-routing, role-enforcement or VM evidence. A missing marker does not
prove an unsupported capability; a present marker does not prove a working one.

| Evidence from the signed bundle | Local accounts | Hosted Clerk |
|---|---|---|
| Server identity entry | `GP_AUTH_MODE=local` skips Clerk decoration; platform routes issue/verify their own session | Clerk middleware and backend user lookups appear in the signed API |
| First-admin setup | Public setup POST can create `superAdmin` on an empty user table | **Same public setup POST is still bypassed from Clerk**; choosing hosted mode alone does not close it |
| Frontend static hints | Setup, login and local API path markers found in Guardian Posse Grid; **not** in the other nine web bundles | Clerk and proxy-reference markers found in nine of ten bundles; the public desktop-agent product page is the exception |
| Existing network boundary | Local platform login need not call an external identity provider; broader product routes and background work remain unqualified | Signed API performs Clerk user lookups, but outbound isolation denies non-loopback traffic; offline/approved verification for all required routes is unproved |
| Initial ownership | A new operator-bound enrollment mechanism, re-signed release and target-side denial tests are required | Hosted owner/admin identity and route mapping must be verified in the target environment, without copying workspace development users or keys |
| Database dependency | Needs platform-user schema and safe first-admin/role lifecycle | Still needs application schema; public platform setup must be closed independently |
| Product coverage | No proof that every product's browser and API paths accept platform sessions | Static browser hints are broader, but no live Clerk verification or server-side role coverage on this VM |

The hosted frontend hints were present in AI Governance Evidence, Forward Plan
Engine, Guardian CRM, Guardian QS, Guardian Posse Grid, Kojie Talent Scout,
Kojie Tools, Sovereign WL Composer and Verified Legal AI. The public
LSOA desktop-agent product-page bundle had none of these selected markers.
No claim about actual product sign-in follows. Only Grid had the selected
local setup/login/API path strings. In both modes, the signed API's
`/platform/setup` route has no route-level middleware and appears in the
unconditional public bypass in **both** Clerk middleware passes. The handler's
advisory lock prevents duplicate first-user inserts; it is not operator
authorization.

The workspace Clerk instance was reported as Replit-managed during this
review, but that fact does not authorize transferring development credentials
or users to a private Google VM. The VM's qualified sandbox is restricted to
loopback/Unix sockets. A browser's possible ability to reach an identity
provider says nothing about the API's ability to perform backend lookups.
No change to the current egress policy is approved.

## Recommendation and required sequence

1. **Fix the common setup exposure first**, regardless of identity selection.
   Prepare a source change so an empty table is insufficient to create a
   privileged account and hosted mode explicitly denies the local bootstrap
   route. Bind any local first-admin ceremony to an operator-approved target,
   release and database with one-use authority and audit. Build, re-sign and
   independently qualify a **new** candidate; do not edit the installed
   signed bytes. Until then, keep the installed service stopped and blocked.
2. For a **strict-isolation pilot with a small, explicitly bounded Grid
   feature set**, local accounts are the more practical *path to evaluate*
   because their sign-in need not depend on cloud-provider egress. This is not
   approval to select `GP_AUTH_MODE=local`: first-admin custody, session
   revocation, server-side roles, all chosen routes and signed Grid browser
   behavior must pass the matrix in
   [PILOT_FIRST_ADMIN_AUTH_QUALIFICATION.md](PILOT_FIRST_ADMIN_AUTH_QUALIFICATION.md).
3. If **all signed products and existing hosted identity behavior** are
   required, assess a separate hosted design. Demonstrate target-side
   verification, key ownership, product roles and provider connectivity
   without weakening the existing outbound boundary; if it cannot meet that
   boundary, do not activate. Development and target identity stores must
   remain distinct.
4. Independently close the schema and scheduler gates from
   [PILOT_SIGNED_RELEASE_READINESS_REVIEW.md](PILOT_SIGNED_RELEASE_READINESS_REVIEW.md).
   Only then seek a separate synthetic application-start authorization.

This is a sequencing recommendation, **not** a selection or deployment of
either path. No account, password, secret, migration, network exception or
application process was created by the comparison.
