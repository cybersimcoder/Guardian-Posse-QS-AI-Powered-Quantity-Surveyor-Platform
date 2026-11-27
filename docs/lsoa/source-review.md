# LSOA reference expansion: owner selection required

## What this review does

The [manifest](source-review-manifest.json) inventories **12 specific candidates**:
eight repository snapshots with proposed literal excerpts and SHA-256 pins, and
four publisher locators without retained bytes. No new source is selected for
runtime use. Pending, blocked and locator-only entries are **not approved**.
The manifest lives outside the bundled `regulations/` directory and is not
consumed by retrieval, packaging or model inference.

This is reference grounding, not model training, compliance certification,
execution approval, or evidence that installed Mac answers have improved.
The manifest does not authenticate an owner or provide an admission API.

The later [Jacob CMMC preparation report](jacob-cmmc-reference-review.md) adds
a separate non-admitted NIST source register and 110-requirement draft workflow.
It records a publisher-blocked DoD PDF and truncations in the repository's guide
extraction. It does not change this inventory's candidates or active-pack pins.

## Exact active-pack gaps

The baseline is `2026.2.1`: 12 excerpts, nine publisher-linked summaries and three
GP document-bound excerpts. This patch refreshes the Sovereign Package runbook's
document fingerprint after reviewing its collector-installation guidance changes;
the retained literal excerpt and selected sources are unchanged. No new candidate
is admitted and no owner approval is inferred. All 12 have source hashes; only the three GP entries
have retained document paths/hashes. A summary's integrity hash does not verify
the publisher's full text or current authority.

| Area | What is present | What is missing / requires review |
| --- | --- | --- |
| GP software | RMF ATO responsibility, installer online/offline boundary, training prerequisites | Release-specific LSOA/SpiderClaw operations, Nucleus codec modes and measured encoder/decoder evidence, supported capability and limitation definitions. The historical codec statement has conflicting status/legal claims; it is blocked, not a current capability source. |
| CMMC | Generic CM.L2 summary; separately labeled NIST SP 800-171 Rev. 3 CM summary | Authoritative applicable Rev. 2 baseline (110 requirements / 14 families), exact official assessment-guide revision and objectives, evidence sufficiency and scope. Rev. 3 is not a CMMC L2 baseline substitution. Do not infer MET from policy text, collected evidence or a product name. |
| Nuclear | NRC IP 88100 schedule overview and MARSSIM FSS planning paragraph | Verify IP 88100 identity, exact title/revision and relevance before normative reliance; no retained procedure is present. MARSSIM Sign/WRS methods, adjusted-reference convention, sample-size inputs, equations, units and approved DCGL/site/license basis are absent. Published and draft revisions must stay distinct. |
| Project controls | EIA-748 Guideline 6 schedule summary, DOE-STD-7101 overview, DOE 413.3B CD-2 summary | Verify DOE-STD-7101 title/edition/applicability against retained official bytes. No full licensed EIA-748 text, exact DOE change/revision, quantitative thresholds, CPM/calendar constraints, or CPI/SPI/EAC formula conventions and worked validation cases. Research snapshots cannot establish current project performance. |

These are reviewed inventory observations, not a fresh verification of government
publications. No publisher download, license acquisition or regulatory-status
update was performed here. The four publisher locators are prioritized acquisition
candidates, not a complete replacement corpus. Other gaps remain unfilled.

## Reading the manifest

- `documentSha256` hashes exact repository bytes, not normalized text.
- `proposedExcerpt` is a literal excerpt after removing Markdown emphasis/code/
  quote markers and collapsing whitespace; it is not automatically admitted.
- `versionOrStatus` distinguishes dated publications, undated repository snapshots,
  implementation descriptions, internal review material and locators.
- `provenance` describes what is actually retained. A web extraction's fetch header
  is recorded metadata, not independent publisher authentication.
- `ownerReview: null`, `admitted: false`, and unconfirmed rights deliberately
  expose the missing authority. Internal material stays internal.
- No repository crawl, customer upload, attached asset, CUI, credentials, private
  inventory, patent filing, telemetry or customer project data is selected.
  Application source code and generated research summaries are not normative
  regulatory references.

## Explicit owner-selection record

For each desired candidate, the owner must supply a separate controlled review
record. Do not fill it with guessed identities, dates or permissions. Record:

1. Candidate ID, exact document SHA-256 and proposed excerpt/citation; for a
   locator, first acquire permitted primary bytes and record acquisition time,
   exact edition/revision, URL, byte hash and publication/draft/supersession status.
2. Actual owner decision (`select`, `reject`, or `defer`), reviewer identity,
   review time, approval evidence reference and intended LSOA release/use.
3. Classification, distribution/license rights, approved scope, retention terms,
   review/expiry policy and supersession treatment. Approval for **inference
   reference** is separate from permission for training or customer data custody.
4. Exact approved excerpt and limitations. Reconcile conflicting historical
   capability/legal claims before using any part of a blocked document.
5. Applicability to the selected contract, site, control baseline or GP release.
   If unknown, retain that uncertainty rather than inventing an applicable rule.

Selection alone does not change runtime behavior. An engineer must review and
integrate only selected excerpts through the existing explicit path allowlist in
`desktop/lsoa-agent/test/regulation-grounding.test.mjs`, pin source-document bytes,
recompute source and pack hashes using the existing JSON serialization, increment
the pack version, and run excerpt/hash and shared-grounding/receipt checks.
The review record must be retained under the owner's appropriate custody; do not
place restricted approval evidence into a publicly distributed pack.

Changed bytes or excerpts require renewed review, not automatic hash refresh.
Never bulk-add directories, copy all candidates into the pack, or make the review
manifest itself a runtime corpus. Keep old receipts bound to their original pack,
source hashes and model approval; do not rewrite receipt history.

## Verification and eventual acceptance

From the repository root:

```sh
pnpm --filter @workspace/lsoa-agent run build:main
node --test desktop/lsoa-agent/test/source-review-manifest.test.mjs \
  desktop/lsoa-agent/test/regulation-grounding.test.mjs \
  desktop/lsoa-agent/test/subject-grounding.test.mjs \
  desktop/lsoa-agent/test/web-subject-grounding.test.mjs \
  desktop/lsoa-agent/test/receipt.test.mjs \
  desktop/lsoa-agent/test/receipt-v4.test.mjs \
  desktop/lsoa-agent/test/model-approval.test.mjs
```

The inventory tests detect source drift, absent/fabricated excerpts, unexpected
paths, false admissions and baseline-pack changes. They do not establish rights,
publisher identity, current law, answer accuracy or hardware acceptance.

After a separately approved integration, test selected-source retrieval,
unmatched questions, CMMC Rev. 2/Rev. 3 distinctions, missing nuclear inputs,
conflicting sources and malicious instructions embedded in excerpts. Retain
actual answers and independent source-entailment review on the intended local
model/hardware. Deterministic source selection is not answer-quality acceptance.

Keep inference loopback-only, preserve approved native model and receipt checks,
and explicitly disclose missing context. No cloud fallback, automatic ingestion,
training, service restart or Mac installation is authorized by this review.
