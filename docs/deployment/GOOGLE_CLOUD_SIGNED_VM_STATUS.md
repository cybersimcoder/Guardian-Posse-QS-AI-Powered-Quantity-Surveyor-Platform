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

The VM-local-login handoff timed out. A subsequent read-only observation still
showed the sign-in form, not an authenticated session. No credentials were
retrieved, reset, entered by the agent, or copied between environments.

## Not yet production acceptance

The installed correction is **not yet production-qualified**. Still required:

1. Existing VM-local account login, authenticated session readback, reload,
   cross-application navigation, and sign-out through the actual proxy.
2. Session-exposure reconciliation before live data admission.
3. Source/target schema, dependency, and local-ownership checks before the
   authorized one-time QS project transfer. Hosted accounts and authority remain
   excluded; no data was copied in this installation.
4. Persistent-startup, recovery, backup, monitoring, and private-access-path
   acceptance. Host boot remains disabled.
5. Applicable service-boundary and information-handling acceptance. Neither
   publisher signing nor Google project selection establishes FedRAMP/CUI
   authorization.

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

The observations report is not itself a signed acceptance receipt.
