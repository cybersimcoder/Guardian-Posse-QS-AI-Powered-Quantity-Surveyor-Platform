# Signed Google VM — installation and remaining acceptance

## Installed correction

The operator-authorized browser session installed the signed application-authorization
transport correction on the existing `gp-cloud-pilot-1` VM in
`creatorvault-467515`, `us-central1-a`.

- New web release:
  `ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072`.
- Preserved API:
  `a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4`.
- Retained web rollback target:
  `ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c`.

The launcher ran once and returned exit code zero. VM verification reported the
publisher signature, 17 archive files, 11 components, and the extracted runtime
verified. Unchanged archives were reused on the VM. The web-only switch reported
the API process, accounts, database, and older installed controls unchanged.
No rollback was triggered.

The publisher authorizes the signed release and gateway template. The staging
and installation controllers are independently pinned, operator-admitted controls;
they must not be described as separately publisher-signed.

## Live browser observations

The actual Cloud Shell port-8080 preview returned HTTP 200 from `__gp_health`
with the new web manifest. Its JavaScript and stylesheet returned HTTP 200 with
the correct MIME types. The VM-local sign-in form rendered.

An early empty viewport resolved without changing any files or services. Do not
diagnose an early screenshot alone as a broken application: corroborate with
mount state, module status, and console evidence.

After a browser-session reset, Google transport authentication was restored.
Guardian QS then remained blank after bounded loading checks. The smaller
installed Customer Workspaces app rendered the same VM-local sign-in gate.
The operator signed in there, and after a normal reload the app's own
`/api/platform/me` request reported HTTP 200 and the verified account gate
remained visible. That result establishes the Customer Workspaces VM-local
gate/session reload only; it does not establish complete QS or workspace
functionality. The status was observed through browser resource timing and the
rendered verified gate; no credentials, bearer values, or response bodies were
extracted.

A separate cookie-only diagnostic request returned HTTP 401, as expected.
That was not an authenticated application request and was not evidence of a
UI/server identity disagreement.

The Customer Workspaces main panel still rejects workspace creation through
its unavailable hosted-identity path. That restriction was not weakened.

### Unresolved Guardian QS browser delivery

The signed main module `/assets/main-DaYGjuDn.js` contains 18,064,730 bytes and
has SHA-256
`ea049d35a4c2461d4419b6e5ef24413a95907c436efcda2a6d04e1778c689dc5`.
Read-only HTTP checks on both the VM loopback and existing Cloud Shell tunnel
returned that exact digest.

Browser-side probes reported different lengths and digests, while the QS root
remained empty. A final unique-query/no-store request was aborted at its
45-second bound without a verified body result. No cause was established:
proxy, cache, encoding, or browser-instrumentation effects remain unresolved.
Do not label this tampering, change signed files speculatively, or substitute
server-only checks for browser acceptance.

Further probe retries stopped. The authenticated Customer Workspaces session,
existing tunnel, services, and signed release were preserved. No live project
data was copied, and host boot remains disabled.

### Subsequent execution checkpoint

The operator approved proceeding through correction and full qualification.
A new independent local check served the exact pinned QS archive through the
signed Python gateway over real loopback HTTP, rather than fulfilling JavaScript
requests through a browser mock. Chromium rendered the VM-local login form in
2,751 ms, fetched all 18,064,730 module bytes with the expected SHA-256, and
reported no page errors. External requests were blocked by the local harness.
This establishes a local startup/delivery baseline, not Google-path or
authenticated API acceptance.

Reproduce that local check with:

```sh
node scripts/cloud/qualify-cloudshell-http-delivery.mjs \
  generated-artifacts/gp-cloud-application-auth-candidate \
  ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072
```

The remote browser notebook subsequently reported that its session had expired.
The prior Google, Cloud Shell, and VM-local browser sessions are no longer
available to the automation; this does not establish any change to the VM.
The planned independent browser-file download was **not performed**.
One freshly prepared Google sign-in handoff timed out. A read-only follow-up
still showed Google's empty identifier page, not an authenticated Console.
No additional handoff was opened automatically and no remote commands or
mutations followed. Google authentication must be restored before remote
qualification, signing, installation, or data transfer can continue.

### Google access restored and QS authenticated

Following an explicit request to reopen sign-in, a fresh browser completed
Google authentication. The Console showed the existing project and running VM;
the actual preview health route again returned the expected web manifest.
QS subsequently rendered its own VM-local sign-in form. Existing resource timing
reported approximately 38.7 seconds for the main module transfer and 18,065,680
encoded/decoded bytes. This is timing evidence, not verification of the
browser-delivered module against the signed archive.

The operator signed in on **QS itself**, not the Composer fallback. The app's own
`/api/platform/me` returned HTTP 200 before and after one normal reload.
The verified account and local role rendered. The initially pending inner
local-account check subsequently completed without code or account changes.
Nucleus also returned a later HTTP 200 and showed its account/API session as
connected. Neither result establishes hardware telemetry or codec qualification.

**Projects has not passed acceptance.** The dashboard's zero counter was not a
successful inventory. A bounded reload observed the app's own `GET /api/projects`
returning HTTP 401, with the project-list error remaining visible.

The corresponding signed API archive contains a protected-route verifier that
requires a Boolean `isAdmin` and rejects a `sub` claim. Platform account tokens
instead use their separate platform verifier and subject identity. The archived
verifier policy was found in `dist/chunk-FOWS7ABS.mjs` without executing the
module. This confirms an API authentication-contract incompatibility consistent
with the live rejection; request credential values were not extracted.

A corrective release therefore cannot assume the API archive remains frozen:
protected application access needs explicitly scoped VM-local identity and
ownership handling. Do not forge a legacy session in the gateway, join hosted
ownership by email, relax Clerk-only customer admission, or edit the installed
release. Keep the original API and database as the preserved rollback baseline.

The isolated cold-API qualification now requires an authenticated project-list
readback for both synthetic roles on both boot cycles and rejects anonymous
project access. A passing login/users test alone can no longer qualify a future
candidate. The complete disposable-database qualification was **not rerun**
against the installed VM or a new candidate in this checkpoint.

## Not yet production acceptance

The installed correction is **not yet production-qualified**. Still required:

1. Resolve QS browser startup/delivery, then verify authenticated QS navigation,
   cross-application use, and sign-out. Customer Workspaces VM-local session
   readback/reload has passed; the complete product paths have not.
2. Session-exposure reconciliation before live data admission.
3. Source/target schema, dependency, and local-ownership checks before the
   authorized one-time QS project transfer. Hosted accounts and authority remain
   excluded; no data was copied in this installation.
4. Persistent-startup, recovery, backup, monitoring, and private-access-path
   acceptance. Host boot remains disabled.
5. Applicable service-boundary and information-handling acceptance. Neither
   publisher signing nor Google project selection establishes FedRAMP/CUI
   authorization.
6. Resolve or explicitly scope hosted-only workspace creation without treating
   VM-local account authentication as hosted customer-identity admission.

Preserve the existing VM, database, credentials, IAM, receiver isolation, and
immutable older releases. Do not rerun first-install account/database provisioning.
Do not rerun the successful launcher to resolve a browser sign-in problem.

## Retained evidence

- Sanitized live observations:
  `generated-artifacts/cloudshell-browser-qa/application-auth-live-installation.json`.
- Independent publisher verification:
  `generated-artifacts/cloudshell-browser-qa/application-auth-publisher-verification.json`.
- Exact handoff:
  `generated-artifacts/gp-cloud-application-auth-update.zip`.
- Local tests:
  `python3 scripts/cloud/test-stage-web-successor.py` and
  `python3 scripts/cloud/test-web-only-update.py` — 21 passing tests.
- Independent real-HTTP local startup evidence:
  `generated-artifacts/cloudshell-browser-qa/http-delivery/ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072/report.json`.
- HTTP-delivery harness rejection tests:
  `node --test scripts/cloud/test-cloudshell-http-delivery.mjs`.

The observations report is not itself a signed acceptance receipt.
