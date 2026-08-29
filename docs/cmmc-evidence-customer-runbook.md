# CMMC Evidence Customer Runbook

This runbook follows the same authenticated evidence path used by the Guardian Posse CMMC Evidence Hub. Collection is non-certifying: records enter independent review as `suggested` and never mark a CMMC practice `MET`.

## 1. Choose the customer project

Use the customer project ID assigned in Guardian QS. Project scope is optional for platform administrators and required for project-owner OSCAL exports.

In **CMMC Level 2 Evidence Hub → Evidence Table**, enter the project ID in **Project ID for collection and OSCAL export**.

## 2. Collect bounded host evidence

Select **Collect Live Host**.

The server runs read-only, host-observable checks and persists each observation through the same registry and private object-storage path used by customer collectors.

Expected confirmation:

- observation count;
- collector run ID;
- review state `suggested`.

Each stored observation includes the authenticated owner, project scope, collector identity/version, environment, host, boundary, observation time, freshness window, exact CMMC practice ID, SHA-256 digest, object generation, and receipt-chain metadata.

## 3. Inspect the record

Select **OTC Evidence** beside the linked practice.

Confirm:

- the expected collector and host scope;
- the exact practice ID;
- `suggested` review state;
- collection time and freshness;
- SHA-256 digest;
- non-certifying language.

Collection must not change the practice scorecard status.

## 4. Perform independent review

An account other than the collector/record owner reviews the raw evidence and either accepts or rejects the link. Collector self-acceptance is blocked.

Acceptance must be refused when the collector record is stale or its collector metadata is invalid. Rejection remains available so reviewers can record a negative disposition.

## 5. Download and verify

Use **Download integrity-checked artifact** in the evidence viewer.

The download is available only to the artifact owner, a linked project owner, or an administrator. Before serving bytes, the API verifies:

- immutable object generation;
- exact byte length;
- SHA-256 digest.

Any mismatch fails closed without serving the object.

## 6. Export OSCAL

Keep the project ID selected and choose **OSCAL 1.1.2**.

The export includes accepted links only. Evidence still in `suggested` or `rejected` state is excluded. Hashes, sizes, receipt tags, and practice IDs are included in OSCAL back matter. The export remains explicitly non-certifying.

## Expected fail-closed responses

| Condition | Expected result |
|---|---|
| Missing/invalid authentication | `401` |
| Non-admin collector submission | `403` |
| Collector identity does not match authenticated principal | `403 collector_identity_mismatch` |
| Missing environment or host scope | `400 collector_and_scope_required` |
| Unknown practice or unsupported collection method | `400 invalid_observation` |
| Replayed run/observation identifier | `409 collector_run_replay` |
| Collector attempts self-acceptance | `409 independent_reviewer_required` |
| Reviewer attempts to accept stale evidence | `409 stale_evidence` |
| Non-owner requests listing/download | empty owner-scoped list or `403 access_denied` |
| Stored generation, size, or digest differs | `409` integrity error |
