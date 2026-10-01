# Scout priorities and forward plans API contract

All routes below require an authenticated, verified recruiting owner. The owner
is derived from the verified auth identity; client-supplied owner/reviewer
fields are ignored. `evidenceHash` is an opaque SHA-256 digest of the canonical
provider-prompt messages; current source custody is checked separately before
decisions and plan writes. Dates are ISO-8601 strings.

## `GET /recruiting/agent/scout-priorities`

Returns active scouts owned by the caller and deduplicated contacts supported
by owned discovery findings or candidate uploads. Self-applications and the
caller's personal primary resume are explicitly excluded from prospect
priorities; they remain visible in exclusion fields below. Ingestion-gate
rejection is not a human candidate decision.

```ts
type ScoutPriority = {
  priorityId: string;
  candidateKey: `contact:${number}`; // never an email
  scout: { id: number; name: string; roleTitle: string };
  candidate: {
    contactId: number;
    fullName: string;
    title: string | null;
    companyName: string | null;
    location: string | null;
    profileUrl: string | null;
  };
  sources: Array<{
    kind: "discovery" | "candidate_upload";
    ref: string;                     // source row id
    basis: "sourced_profile" | "candidate_upload";
    capturedAt: string;
    hash?: string;
    status?: string;                 // discovery source status; not recruiter decision
  }>;
  resumeState: "available" | "profile_only" | "unusable";
  fit: null | {
    score: number;
    matched: string[];
    missing: string[];
    basis: "candidate_upload" | "stored_sourced_profile_score";
  };
  evidenceHash: string;
  decision: null | {
    decision: "pursue" | "dismiss" | "defer";
    actor: string;
    decidedAt: string;
    evidenceHash: string;
  };
  linked: boolean;                   // uniquely linked to an owned contact
  planIds: string[];
};
type ScoutPrioritiesResponse = {
  scouts: Array<{ id: number; name: string; roleTitle: string; priorities: ScoutPriority[] }>;
  applications: Array<{
    candidateKey: `application:${number}`; applicationId: number;
    candidateName: string | null; jobTitle: string | null; companyName: string | null;
    origin: "candidate_self_application"; excludedFromProspects: true;
    exclusionReason: "candidate_self_application_not_recruiter_prospect";
    linked: false; contactId: null; scoutId: null;
    source: null | {
      kind: "application_snapshot"; ref: string;
      basis: "retained_application_snapshot"; capturedAt: string; hash: string;
    };
    resumeState: "available" | "missing" | "invalid" | "unusable";
    linkReason: "missing_retained_snapshot" | "invalid_retained_snapshot"
      | "candidate_self_application_not_recruiter_prospect" | "unusable_retained_snapshot";
  }>;
  excludedApplications: Array<
    ScoutPrioritiesResponse["applications"][number]
    | {
        candidateKey: `self-application:${number}`; applicationId: number; scoutId: number;
        origin: "scout_self_application"; excludedFromProspects: true;
        exclusionReason: "candidate_self_application_not_recruiter_prospect";
        resumeState: "available" | "unusable"; createdAt: string;
      }
  >;
  primaryResume:
    | {
        candidateKey: "primary-resume"; origin: "primary_personal_resume";
        excludedFromProspects: true; exclusionReason: "personal_resume_not_recruiter_prospect";
        resumeState: "available" | "unusable"; updatedAt: string;
      }
    | {
        candidateKey: "primary-resume"; origin: "primary_personal_resume";
        excludedFromProspects: true; resumeState: "missing";
      };
  coverage: {
    scouts: number; findings: number; priorities: number;
    retainedApplications: {
      checked: number; available: number; missing: number; invalid: number;
      unusable: number; linked: number; unlinked: number; excluded: number;
    };
    excludedSelfApplications: {
      candidateJobApplications: number; scoutApplications: number;
      primaryResume: "available" | "unusable" | "missing";
    };
  };
  truncated: boolean;
  evidenceHash: string;              // aggregate hash for the returned priority rows
  sourceBasis: Array<
    "owned_run_discovery" | "owned_candidate_upload" | "verified_retained_application_snapshot"
  >;
};
```

`applications` contains candidate job-application records, and
`excludedApplications` contains those same records plus scout self-application
resume rows. Neither collection contributes to scout prospect priorities.
`primaryResume` is returned separately and is never a prospect. A resume is
`available` only when its text has substantive content or its parsed structure
contains usable skills, summary/title/company, experience, education,
certifications, or a positive years-of-experience value; a parsed object by
itself is not enough.

## `POST /recruiting/agent/scout-priorities/:id/decision`

Request:

```ts
{ decision: "pursue" | "dismiss" | "defer"; evidenceHash: string }
```

Response: `{ priority: ScoutPriority }`. A stale hash returns `409
evidence_stale`; missing/invalid fields return `400 invalid_input`. A pursue
decision is explicit, owner-attributed, and bound to the submitted current
evidence.

## `POST /recruiting/agent/candidates/:candidateKey/scout-plans`

Requires a current `pursue` decision for the specified priority, current
evidence hash, and an unambiguous owned contact link. It only proposes a plan;
it never sends outreach or advances a pipeline stage.

Request:

```ts
{ scoutId: number; priorityId: string; evidenceHash: string }
```

Response (`201`): `{ plan: CandidatePlan }`.

```ts
type CandidatePlan = {
  id: string;
  generation: number;                 // immutable generation number per priority
  revision: number;                   // mutable CAS revision, initially 1
  version: number;                    // legacy alias of revision
  candidateKey: `contact:${number}`;
  scoutId: number;
  evidenceHash: string;
  rationale: string;
  promptVersion: string;
  provider: string;
  model: string;
  proposedDateSemantics: "planning_target_not_promise";
  status: "proposed" | "approved" | "rejected" | "revision_requested" | "stale";
  decision: null | {
    decision: "approved" | "rejected" | "revision_requested";
    actor: string; decidedAt: string; generation: number;
    revision: number; version: number; evidenceHash: string;
  };
  milestones: Array<{
    id: string; what: string; why: string; evidenceRefs: string[];
    proposedDueAt: string | null; ownerAction: string;
    state: "proposed" | "accepted" | "completed" | "cancelled";
    notes: string | null; updatedBy: string; updatedAt: string;
  }>;
  createdAt: string; updatedAt: string;
};
```

Each generation appends a new immutable plan row at the next `generation` for
that priority; it does not overwrite earlier plan text, reviews, or milestones.
`revision` starts at 1 and increases when that generation is reviewed, edited,
or made stale. `version` remains an alias of the current revision for legacy
clients; it is not the generation number.

Provider unavailability is an explicit `503 plan_provider_unavailable`; no
silent deterministic AI substitution is performed.

## `GET /recruiting/agent/candidates/:candidateKey/scout-plans?scoutId=N`

Returns `{ plans: CandidatePlan[], evidenceHash: string | null }`. Both candidate
contact and scout must be owned by the caller; stale or absent current source
custody marks prior plans stale and invalidates approval.

## `POST /recruiting/agent/scout-plans/:planId/decision`

Request:

```ts
{ decision: "approved" | "rejected" | "revision_requested";
  generation?: number; revision?: number; version?: number; evidenceHash: string }
```

Clients should send both the immutable `generation` and current `revision`.
`generation` is optional for compatibility, and `version` may be sent instead
of `revision` as the legacy revision alias. At least one of `revision` or
`version` is required. The decision and plan mutation are checked against live
source authority and the same generation/revision in a transaction.

Response: `{ plan: CandidatePlan }`. Changed or absent current source authority
returns `409 plan_stale`; a mismatched generation or revision returns
`409 plan_revision_conflict`. An approval increments the plan revision and
records the decision at that new revision. Approvals are never dispatch
authorization.

## `PATCH /recruiting/agent/scout-plans/:planId/milestones/:milestoneId`

Request (at least one field):

```ts
{
  generation?: number; revision?: number; version?: number;
  state?: "proposed" | "accepted" | "completed" | "cancelled";
  proposedDueAt?: string | null; notes?: string | null }
```

Clients should send `generation` and current `revision`; `version` is accepted as
a legacy alias for `revision`. One revision field and at least one editable
field (`state`, `proposedDueAt`, or `notes`) are required. A stale generation or
revision returns `409 plan_revision_conflict`; changed source authority returns
`409 plan_stale`. A successful edit increments `revision`/`version`, returns the
same immutable `generation`, resets the plan status to `proposed`, and clears
any prior approval decision.

Proposed dates are editable planning targets, bounded to the supported planning
window; they are not promises. Completion records a human milestone action
only; it never sends a message or mutates pipeline stage.

## Timeline

`GET /recruiting/agent/candidates/:candidateKey/timeline?scoutId=N` returns
`{ events: Array<{ id: string; kind: "stage" | "message_sent" | "message_reply";
  from: string | null; to: string; actor: string | null; occurredAt: string;
   sourceRef: string | null; subject?: string }>, truncated: boolean,
   asOf: string, currentPipeline: null | { id: number; stage: string; lastActivityAt: string },
   linkedScouts: Array<{ id: number; name: string; roleTitle: string }>,
   hasLinkedScout: boolean }`. The current pipeline snapshot is separate from
the historical event list; `asOf` makes its read time explicit. A manual
contact with no owned sequence returns an empty `linkedScouts` array and
`hasLinkedScout: false` while preserving the contact timeline. Only durable
stage transitions and observed sent/reply transitions are returned; history
is never backfilled. Email subjects are exposed as the existing stable message
subject, without email bodies or addresses.

## Concurrency boundary

Owner-authority reads acquire a transaction-scoped shared owner lock before
reading sources; source-table triggers take the matching exclusive lock before
mutations, including inserts into previously empty discovery, resume, and
pipeline scopes. The ordinary board getter holds that read lock through priority
hash/decision persistence. Plan listing reads current authority, locks plan rows,
and CAS-invalidates stale revisions in one `READ COMMITTED` transaction, so an
older board read cannot stale a newer generation.