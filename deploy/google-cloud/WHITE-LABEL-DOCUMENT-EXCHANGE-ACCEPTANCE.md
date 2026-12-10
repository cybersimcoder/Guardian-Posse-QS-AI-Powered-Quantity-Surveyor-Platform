# Protected document exchange — evidence scope

## Current result

Source candidate prepared and checked. **The reported Google journey is not
accepted and the task is not complete.** No live Google installation, account,
database, document, bucket, ingress, IAM or signed release was modified.
No real email was sent. The built candidate is unsigned and not installed.

The retained document operations material describes a separately deployed
Clerk-only candidate, not proof of the VM's installed product. Historical
VM-local pilot account observations are not evidence that the dedicated
document repository uses those accounts.

## Checks performed

- Six dedicated document test files: **28 passing tests**, including disposable
  PostgreSQL persistence/reconnect/backup restore, outbox preservation and
  downgrade-write rejection.
- Three public White Label render tests passed, including rejection of unsafe
  or shared fallback destinations.
- Source types passed for workspace libraries, API server, Composer and QS.
- Public Products → White Label checks passed on both public entry surfaces
  at 1440px and 390px, with a visible missing-dedicated-destination blocker.
- Browser workflow passed at 1440px and 390px using the **real product entry**
  with explicitly fake identity SDK, object storage, scanner and email adapters.
  Covered upload, invitation claim, grant, exact-byte attachment download,
  revocation, rename/reload, pending/retried deletion, notice deduplication,
  received filter, synthetic account switching/session expiry/sign-out and
  fixed post-sign-in destination. Desktop additionally covered a contributor
  return upload and exact-byte owner download of the returned original.
- Document-only packaging/input inventory passed. Package build does not sign,
  install, change a database, configure mail or qualify a Google runtime.
- Public preview screenshot showed the configured readiness blocker. It did
  not show or qualify a signed-in Google repository.

Repeatable source checks:

```
pnpm --filter @workspace/api-server exec vitest run src/white-label-pilot/documents --maxWorkers=2
pnpm --filter @workspace/guardian-qs exec vitest run src/pages/__tests__/white-label-products.render.test.tsx
pnpm run typecheck:libs
pnpm --filter @workspace/api-server exec tsc -p tsconfig.json --noEmit
pnpm --filter @workspace/sovereign-wl-composer run typecheck
pnpm --filter @workspace/guardian-qs run typecheck
node scripts/cloud/white-label-staging/test-document-browser.mjs
node scripts/cloud/white-label-staging/test-document-public.mjs
bash scripts/cloud/white-label-staging/build-document-package.sh
```

The public browser check requires the existing QS and tools preview workflows.
The private workflow script starts and stops only its disposable local fixture.
Neither script qualifies real Clerk, Google proxy access, GCS, ClamAV or Resend.

## Live evidence still required

### Product identity and changed CUI goal — 2026-11-26

The operator clarified two distinct products:

| Product | Existing entry and intended scope |
| --- | --- |
| **CMMC White Label** | Products → White Label (`/white-label`): dedicated Google Cloud product, limited to approved testers. |
| **Governance WhiteLabel** | Former Sovereign WL Composer (`/sovereign-wl-composer/`): governance workspace console, not the CMMC document product. |

Existing route, package, storage and API identifiers remain unchanged. Shared
source packaging does not merge installed product identity or authorize using
the shared console/API as the CMMC repository.

The operator now intends the CMMC product to store, process and transmit CUI.
This expands the original ordinary-business-document acceptance scope. The
current candidate and its synthetic tests remain **non-CUI only**. A name,
cloud provider, tester invitation or successful file transfer is not CUI
admission. Before CUI handling can be enabled, the exact cloud system boundary,
services and data flows, access and cryptographic controls, operational
responsibilities and applicable assessment/authorization evidence must be
qualified. No CUI gate, tester restriction or deployment authority was relaxed
by the source naming change.

### Recovered existing deployment baseline — 2026-11-26

CMMC White Label remains the only product in this Google deployment scope.
No new Google Cloud project,
replacement repository, VPN enrollment or rollout of the other platform apps
is required by this work.

The retained [Cloud Shell execution result](WHITE-LABEL-DOCUMENTS-CLOUDSHELL-RESULTS.md)
records direct provider observations from **2026-11-25**:

- Existing project `white-label-platform-515500`, number `696794685590`, was
  ACTIVE, with billing enabled.
- Existing VM `gp-wl-staging-vm`, instance ID `7284363432981161994`, in
  `us-central1-a` was RUNNING.
- Google CLI authentication and an existing OS Login POSIX account were
  established in the operator's Cloud Shell session.
- The latest existing-key, strict-host-checking SSH attempt over IAP exited
  **255**, before installed-service readback. That attempt's retained result
  does not identify the cause. An earlier attempt rejected a different
  default login; do not apply that diagnosis to the later attempt.
- No document candidate was transferred or installed.

These are recovered historical observations, not a fresh live VM check. Resume
at the existing authorized VM connection and retained host-observation result,
not project provisioning or another full provider inventory. Recover the actual
installed White Label service, release, identity mode and gateway before deciding
which source repair or admitted release applies. The separately prepared document
candidate must not be described as the installed service.

The new domain's DNS/TLS and login return mapping are subsequent checks, not
evidence that a new project, new VPN or broader IAM is necessary. If the existing
authorized session cannot be recovered, state that access blocker explicitly;
do not register SSH keys, replace host trust, open public ports or grant roles
to bypass it.

### Supplied address check — 2026-11-26

The operator supplied `https://guardianposse.io`. A read-only web fetch could
not resolve that hostname. The workspace resolver also failed, and Google's
public DNS resolver returned `NXDOMAIN` for its A, AAAA and NS lookups.
This establishes failure through those public resolution paths, not the
absence of a private/split-DNS address.

The project's deployment metadata separately lists `https://guardianposse.com`
as a configured domain. A read-only fetch of its `/white-label` page succeeded
and showed the older public link to
`/sovereign-wl-composer/documents.html`, with invitations described as recorded
but not emailed. This is public-entry evidence only: it does not identify the
Google repository, prove its installed release, or establish successful
authentication. The operator subsequently explicitly confirmed **Private
guardianposse.io**; `.com` is not a substitute and the public DNS failure is
not a diagnosis of its private sign-in path.

A bounded read-only check of the existing Tailscale connection succeeded.
Its returned device list had no exact `gp-wl-staging-vm` hostname match, and its
global nameserver list was empty. These observations do not rule out another
private access method, split-DNS configuration or a differently named device.
This workspace has no active Tailscale daemon socket. The connected management
API does not itself supply a data-plane tunnel to the repository. No node,
key, route, DNS record or access policy was created or changed.
The operator selected **VPN or Tailscale** when asked about access, but then
clarified: **“No I bought the domain on Google cloud recently.”** Treat `.io`
as the intended newly purchased domain, not evidence of an already-working
private site. No screenshot was supplied, and further screenshots of an
assumed working endpoint are not a prerequisite. The next read-only discovery
must establish the domain/DNS mapping and the existing installed repository
using authorized Google access. No VPN client, connection, TLS mapping,
application callback or current repository read has been qualified.

1. Recover the exact reviewed repository browser origin/path and the reported
   browser/proxy environment. The current public source link was a shared
   Composer path whose API intentionally refuses document operations.
2. Use authorized read-only Google access to confirm the exact installed
   release, identity mode, service/ingress mapping, dedicated storage/database
   binding and backup state. The existing project and VM were provider-observed
   on 2026-11-25 as recorded above; their current installed application state
   remains unverified. This workspace had no active gcloud account; the authenticated
   browser and testing worker routes were unavailable. No credentials were
   extracted or copied.
3. If the installed service differs, diagnose it before admitting this candidate.
   Do not provision another vault or convert identity to make the candidate fit.
4. Review the exact document-product sender, synthetic recipient, dedicated
   target credential binding and narrowly permitted egress. Mail remains
   disabled without them. Provider acceptance never establishes delivery/read.
5. Obtain independent exact-release signing/installation authority and a
   separately versioned exchange-aware rollback. An existing confirmed
   document database requires the explicit additive writer guard; runtime
   startup never applies it or seeds accounts.
6. Through the actual authorized Google browser/proxy, qualify fresh/existing
   sessions, direct links, reload, expiry, sign-out, account switching and denied
   identities, followed by a **successful protected document-list read**.
   Then qualify GCS upload limits/scanning, receive/return, exact downloads,
   expired/revoked access, notice failure/retry and recovery on synthetic files.

These are remaining acceptance conditions within this work, not a replacement
queue of provisioning tasks or permission to publish.
