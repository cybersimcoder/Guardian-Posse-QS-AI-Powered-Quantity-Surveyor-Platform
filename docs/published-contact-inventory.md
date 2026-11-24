# Published contact cleanup inventory

The current published contact is **kojie@guardianposse.com**. This is a contact-content change, not an identity, ownership, mail-provider, domain or integration migration.

## Changed current content

| Surface | Maintained locations | Change |
| --- | --- | --- |
| Grid footer | `artifacts/guardianposse-grid/src/components/GridFooter.tsx`, mounted by `src/App.tsx` | Removed only “Our Domains”, its five website links and the now-empty separator. Preserved company, SDVOSB, product labels and dynamic copyright year. |
| Grid pages | `artifacts/guardianposse-grid/src/pages/` and `src/components/IPNotice.tsx` | Updated sales/partnership/NDA contacts, visible addresses, mail destinations and contact-form error guidance. Receipt-named pages contain product descriptions and current inquiry links, not stored receipts. Mail subjects and bodies are unchanged. |
| Public metadata | `index.html` for Grid, QS, Kojie Tools, Talent Scout, Verified Legal AI, Guardian CRM, AI Governance Evidence and AutoSpec | Updated Person/Organization email fields, author contact fields, FAQ contact answers and crawler fallback mail links. Website/canonical URLs are unchanged. |
| Public AI reference text | `public/llms.txt` for Grid, QS, Kojie Tools, Talent Scout and AutoSpec; Kojie Tools `public/llms-full.txt` | Updated maintained contact text. |
| QS contact and policy delivery | `src/pages/hub.tsx`, `src/pages/legal.tsx`, `src/components/PaywallGate.tsx`, `src/pages/project/report.tsx`, `src/lib/export-{legal-pdf,pdf,reports}.ts` under `artifacts/guardian-qs/` | Updated current policy, billing, security, contact fallback, sales and newly generated report/export contact text. Existing exported documents are untouched. |
| Kojie Tools | `src/pages/{Home,ConstructionManagement,HotCellDecommissioning,PcmrtosDeck}.tsx` | Updated contact labels and destinations, including mixed-case old address. Product navigation is preserved. |
| Talent Scout | `src/pages/{Auth,Bundle,legal}.tsx`, `src/components/PaywallGate.tsx` | Updated invitation-help and public legal/sales contacts, not access rules. |
| Verified Legal AI | `src/pages/{Legal,SecureLawInfrastructure}.tsx` | Updated current privacy and inquiry contacts. |
| AutoSpec | `src/pages/legal.tsx` | Updated legal contact. |
| Regenerating briefing templates | `artifacts/guardianposse-grid/scripts/gen-exec-deck.mjs`, `scripts/update_briefing_pptx.py` | Updated future briefing contact content; no historical or signed deck is rewritten. |
| Server-rendered/export templates | `artifacts/api-server/src/emailService.ts`, `src/routes/{documents,admin-otp}.ts`, `src/services/followupSequencer.ts` | Updated newly generated footer/signature contact text only. Actual sender addresses and delivery configuration remain unchanged; quoted historical messages are not rewritten. |
| Desktop legal resources | `desktop/field-toolkit/resources/legal/{LICENSE.txt,SECURITY-BRIEF.md}` | Updated maintained support/security contacts; no packaged/signed release is modified. |

## Intentionally preserved references

| Reason | Locations |
| --- | --- |
| Login and administrative identities | `lib/admin-emails/src/index.ts`; QS `src/pages/KojieHub.tsx`, `src/components/layout/Sidebar.tsx`; API `src/routes/kojie-hub.ts`; corresponding identity-based test fixtures. Both old and current Hub login addresses remain accepted exactly as before. |
| Account ownership / author matching | QS `src/pages/community.tsx`; API `src/lib/worldsocialService.ts`; `scripts/ingest-lanl-evms.mjs`; `scripts/seed-lanl-intel-notes.mjs`; administrative identity comment in QS `src/pages/admin.tsx`. |
| Sender/provider/integration configuration | API `src/emailService.ts` sender constant/from-name fallback and associated comment; `src/routes/secure-meet-notify.ts` from-address overrides; NOAA integration `src/routes/noaa.ts` user-agent contact; QS `src/pages/project/intel-notes.tsx` Google Workspace account example. |
| Historical correspondence and source snapshots | API `src/lib/sample-pce4-seed.json` ownership, authorship and retained message bodies; QS `src/pages/site-intelligence.tsx` illustrative project/person-of-record answer. These are not the current public contact channel. |
| Inventor-of-record materials | `patent-filing/inventions/{19-els-3d-cylinder,20-els-resonance-spectrum,21-els-convergence-zone,22-cascading-ai-hebrew-transliteration,23-regulation-aware-trail-vision,24-multi-agent-truth-verified-outdoor-intelligence,25-offline-first-regulation-intelligence,26-environmental-context-weighted-trip-planning,27-verifiable-input-bound-receipts}.md`. Preserve inventor identity/provenance. |
| Historical, immutable or signed artifacts | Historical PDFs, DOCX/PPTX files, archives, receipts and signed release manifests are not bulk-replaced or regenerated. Current unsigned generated exports, source SBOM and delivery checksums may be refreshed through their maintained build paths; these are not signatures or historical evidence. Ignored local outputs and uploaded/private content are not current source inventory. |

## Reproduce and verify

- Case-insensitive source inventory: `rg -n -i 'kojie@kojie\.works' artifacts lib scripts desktop patent-filing`.
- Rendering and cross-product source guard: `pnpm --filter @workspace/guardianposse-grid exec vitest run src/components/GridFooter.test.tsx src/components/PublishedContact.contract.test.ts src/pages/__tests__/Home.smoke.test.tsx`.
- Public desktop/mobile browser check: `pnpm --filter @workspace/scripts exec node check-published-contacts.mjs`. Grid requires sign-in: check its public sign-in page and the actual footer/CSS in a browser-only isolated component fixture, not the signed-in workspace. The contact modal and failed-submit guidance are rendering-tested. QS legal, Kojie Tools home and Verified Legal AI legal are checked anonymously. Authentication is never bypassed.
- Briefings can be regenerated with `node artifacts/guardianposse-grid/scripts/gen-exec-deck.mjs` followed by `python3 scripts/update_briefing_pptx.py`. Fresh test outputs remain in ignored `.local/outputs/`; existing published/signed assets are untouched.

## Verification outcome

- 32 focused tests passed across Grid rendering/contact/source guards, header navigation, QS legal and export rendering, Kojie Tools home, Verified Legal AI legal and infrastructure modules, and server email/follow-up modules.
- Ten browser cases passed at 1440px and 390px: public Grid sign-in, isolated Grid footer, QS legal, Kojie Tools home and Verified Legal AI legal. No horizontal overflow or uncaught browser exceptions were observed. Grid's signed-in workspace was not verified.
- Both maintained briefing generation paths succeeded; inspecting their slide XML confirmed the new contact and no old contact.
- `git diff --check` passed. Screenshots and browser results are in ignored `generated-artifacts/published-contacts/`.

## Expanded validation repair

The first project-wide completion run failed `test`, `enclave-monitor` and
`pi-bundle-freshness`. The user expanded scope to include all validation gaps.
No failing guard was removed, downgraded or changed to rewrite its own evidence.

The maintained `pnpm run build:sovereign-release` command now includes shared
declarations, source SBOM generation, both Pi frontends with their required base
paths, fail-on-no-match package selectors, API build, and final unsigned delivery
inventory generation/checking. Regression tests enforce this order. The
lightweight routine post-merge path remains separate from release qualification.

A later completion attempt synchronized newer shared-branding source after a
successful local build, invalidating its dependency/source fingerprints again.
`scripts/qualification/with-prepared-release.sh` addresses this ordering gap:
one bounded shared lock protects freshness inspection and, when needed, the
maintained release build and a second read-only output check. It then executes
the requested original command unchanged, preserving arguments and exit status.
Eight isolated tests cover caching, source drift, concurrent preparation, failed
builds, failed rechecks, argument safety, lock failures and command failures.
The operator approved preparation before output-dependent validation. During
merge resolution, incoming main had independently added the newer
`scripts/qualification/with-build-evidence.sh` entrypoint for `test`,
`enclave-monitor` and `pi-bundle-freshness`, plus separate product test workflows.
Those incoming commands and all product checks are preserved rather than
restoring the older monolithic chain. This task's reusable preparation script
and permanent `release-preparation-tests` regression check are also retained.

After the corrected release build:

- `enclave-monitor` returned success with source SBOM binding fresh. Its PQC,
  empty audit stream and missing external anchor remained explicit **skips**,
  not passing cryptographic or hardware acceptance evidence.
- `pi-bundle-freshness` passed the source fingerprint, 260-file delivery
  inventory and live compiled-API bundle probe (HTTP 200, gzip, above its size
  floor).
- All three actual native-delivery tests passed after refresh. Their early
  stale-output failures were reproduced before the build completed.
- All seven cross-product portions of the configured `test` chain passed:
  113 files / 581 tests.
- Local diagnosis/build/check logs are retained under ignored
  `generated-artifacts/validation-repair/`. Full completion still uses the
  project's configured validation and code-review gate; these checks do not
  establish installed Mac/Pi acceptance or a newly signed release.

The prepared completion run passed the full API suite (1,049 passing files;
5,837 passing tests; 7 files / 29 tests explicitly skipped). Its remaining
failure was an obsolete Hub smoke-test expectation after shared navigation
changed from “Evidence” to “Regulations.” The test now checks the current label
and its exact `/kojie-tools/regulations-library` destination without changing
navigation outside the requested Grid footer.
