# White Label document candidate — acceptance record

Date: 2026-11-24, America/Chicago.

**Outcome: source/package acceptance passed. Live customer deployment is NOT
accepted. Non-CUI only. The existing Google release was not changed.**

## Delivered

- Shared company Products menu contains White Label only. Existing catalogue
  and other products remain available at their existing routes.
- Public `/white-label` and `/kojie-tools/white-label` pages lead to the real
  protected `/sovereign-wl-composer/documents.html` entry.
- Separate document-only entry/build and loopback backend. The shared API
  explicitly returns `503 dedicated_document_deployment_not_configured` rather
  than adopt its existing database, storage or local identities.
- One dedicated organization, pinned owner, verified-identity invitations,
  owner/contributor/reader roles, named file grants and revocation.
- Direct private-object uploads; exact-byte/hash/generation verification;
  mandatory production ClamAV path; no previews or public downloads.
- Rename, access-first deletion with honest pending/retry states, branding,
  membership/account controls and actual administrative history.
- Explicit preparation, stopped-service backup and new-database restore tools.
  No live migration, cloud provisioning, IAM/DNS change or new spend.

## Passing checks

| Check | Observed result |
| --- | --- |
| Backend custody, HTTP boundaries, persistence and backup tests | **13 passed**, four files. Includes unauthorized roles/organizations, revoked old download routes, revoked membership, owner-binding mismatch, tamper/infection/type quarantine, interrupted upload, scanner/storage failure, pending deletion, and no content in metadata. |
| PostgreSQL restart | Disposable cluster/private Unix socket only. New connections and a fresh Node child process recovered the original file and recipient grant. No existing database was used. |
| Backup / restore | Real disposable PostgreSQL dump/restore plus separate file bytes; product backup/restore additionally verified generation rebinding, retained grants, wrong-bound/corrupt backup rejection. Object service was a disposable adapter, not GCS. |
| Public rendering tests | **2 passed** for menu scope, base-aware URLs, real protected entry and bounded claims. |
| Browser document workflow | **Passed at 1440×1000 and 390×844**: real product UI → real service → disposable object adapter. Upload, invite claim, grant, exact downloaded bytes, revoke, reader role, rename, reload, pending deletion and retry deletion. No page errors; sign-out remained visible; no horizontal overflow. |
| Public browser workflow | **Passed at 1440 and 390 px**, both company and Kojie Tools entries: Products dropdown contains exactly White Label, its route works, protected entry is correct, heading contrast is legible. |
| Actual preview | Public page and real Clerk signed-out screen inspected. No actual Clerk signed-in customer workflow was verified; that remains target acceptance. |
| Type checks | API server, White Label Composer, Guardian QS and Kojie Tools passed; workspace libraries built successfully. |
| Minimal release | Document-only frontend/backend inventories passed. No unrelated frontend, scheduler, AI, recruiting, payment, relay or test fixture entry in the candidate. Runtime maintenance authority is excluded from the web server. |
| Reproducibility | Two consecutive builds produced the same content-named archive, byte-compared successfully. All internal manifest checks passed. |
| Clean-room bundle smoke | Extracted outside the source tree, with an empty environment except basic process settings. Bundled entry loaded without installed application node_modules, then correctly refused missing deployment authority. This was NOT a configured listening-service test. |
| Shared-platform denial | Development proxy returned the explicit 503 above. No customer document data was written to shared storage. |
| Broader regression corrections | Updated the existing homepage expectations for the intentionally changed menu; its 18 cases plus the 2 new public cases passed. Reused the common cloud-session adapter while explicitly refusing local identity mode in the document server. Updated a pre-existing Pi test's exact URL inventory for three already-present public legal links, without changing Pi runtime behavior. All 28 targeted API cases, including the 13 document cases and both affected guard suites, passed. Other project-wide checks passed in the initial completion run; final aggregate status is recorded by task completion validation. |
| Whitespace / shell syntax | `git diff --check` and package script syntax passed. |

Browser fixtures replace identity and scanning **only in separate test
entrypoints**, excluded by package inventory. They do not bypass production
authentication or establish real GCS, live Clerk or malware-scanner acceptance.

## Exact unsigned candidate

```
generated-artifacts/white-label-documents/document-product-d168c2e73951f6b6.tar.gz
SHA-256 e952c8055081c9540bd634a1dcf980987b09f747310ec5243da1e95ad0a91ed8
```

Approximately 1.8 MiB compressed. Node, PostgreSQL, ClamAV, ingress and approved
cloud services are documented external prerequisites. This archive is **not
signed**; its hash is not a release authorization or a certification.
It remains in ignored generated output, not Git history or a live installation.

## Unperformed and blocked

The build environment's read-only gcloud identity check found **zero active
accounts**. No fresh project/VM inventory, IAP/SSH login, existing-release
inspection, resource creation or deployment was attempted.

Intended target identifiers remain unverified current context:
`white-label-platform-515500` / `gp-wl-staging-vm` / `us-central1-a`.
The older `creatorvault-467515` whole-platform deployment was not used.

Before customer promotion, separately obtain authorized target access and
release-signing authority, resolve the mandatory governance/SpiderClaw gap, and
exercise real production Clerk/MFA, private GCS bucket/IAM/location, V4
PUT/CORS/create-only/size constraints, ClamAV updates/EICAR/outages, deletion and
retention, restart and encrypted backup/restore, ingress, monitoring and
rollback. No installed SpiderClaw or governed installation readiness is claimed.

See `WHITE-LABEL-DOCUMENTS.md` for the bounded parallel-stage/rollback handoff
and `WHITE-LABEL-DOCUMENTS-GAPS.md` for the detailed readiness register.
**Do not admit CUI or represent this candidate as a qualified customer release.**

## Reproduction commands

```
pnpm --filter @workspace/api-server exec vitest run src/white-label-pilot/documents/{service,http,persistence,backup}.test.ts --maxWorkers=2
pnpm --filter @workspace/guardian-qs exec vitest run src/pages/__tests__/white-label-products.render.test.tsx
node scripts/cloud/white-label-staging/test-document-browser.mjs
node scripts/cloud/white-label-staging/test-document-public.mjs
bash scripts/cloud/white-label-staging/build-document-package.sh
```

The public-browser check uses the running managed preview workflows; the
document-browser check owns and removes its isolated local fixture process.
Both use the system Chromium executable unless `CHROMIUM_PATH` is supplied.
