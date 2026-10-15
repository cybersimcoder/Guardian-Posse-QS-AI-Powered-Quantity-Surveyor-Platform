---
name: Talent Scout resume-first baseline
description: User requires bulk resume intake and job-specific candidate tracking, with historical data aligned rather than discarded.
---

Talent Scout must support bulk resume intake and track candidates who apply or have applied to jobs. The user described the resume as the primary key and requires data predating this update to align with the new baseline.

**Why:** The user explicitly distinguished bulk scout upload from the needed resume-first candidate and application workflow. Adding uploads inside individual scouts does not fulfill that business requirement.

**How to apply:** Treat this as a connected intake, candidate identity, job-application history, and historical alignment requirement—not merely a file-picker change. Preserve existing evidence and ownership boundaries. Do not guess missing historical resume bindings or infer that a prospect, shortlist, or outbound draft is an actual application.

The user confirmed one candidate for each person, with separate retained resume versions. Every job application stays associated with the specific version used; uploading a new version must not replace earlier application evidence or create a second person merely because the document changed.

**Why:** On 2026-10-13 the user explicitly selected “One candidate, separate resume versions” when resolving the resume-primary-key requirement.

**How to apply:** Use stable document identity as the resume-first workflow anchor, not a mutable filename. Require explicit confirmation for uncertain historical/candidate links. Keep job-specific stages distinct, preserve unknown historical dates as unknown, and separate received platform submissions from employer confirmation.

Talent Scout must bridge to CRM using only real operational data and retain
tracking through the candidate relationship, rather than ending at hiring.

**Why:** The user requested “creating bridges to our crm with only live data
and tracking for the life of the candidate.”

**How to apply:** Preserve the same person identity and version-specific
application history across the bridge. Keep source provenance and actual
event dates; never manufacture lifecycle events, adopt demos as live records,
or silently widen access when moving owner-scoped history into shared CRM.
Ongoing tracking does not override lawful retention, consent or deletion
requirements.

The CRM bridge uses the shared workspace: signed-in CRM users may see approved
candidate details and lifecycle history, while resume files stay separately
protected. An owned candidate must be explicitly confirmed as real before
sharing; name or email similarity alone does not authorize identity merging.

**Why:** On 2026-10-13 the user explicitly chose “Shared CRM workspace” over
owner-only CRM visibility.

**How to apply:** Sharing a relationship does not grant access to the source
owner's private recruiting endpoints or documents. Keep future source
projections bound to that owner and candidate identity. Preserve historical
facts and their uncertainty; shared CRM edits must not silently rewrite
job-specific stages or resume-version associations.

The user's Pocket device is HeyPocket; its shared links are intended as an
additional Talent Scout intake source for organizing material on a person's
profile, not a replacement for retained resume versions.

**Why:** The user identified HeyPocket when requesting link-based import of
device-generated material instead of uploading each file separately.

**How to apply:** Distinguish conversation summaries, action items and transcripts
from resume facts and actual downloadable attachments. Retain source provenance
and require the intended person to be identified; a general business meeting is
not evidence about a candidate merely because it arrived through this intake.

Pocket intake follows the user-approved preview-and-confirm sequence: a selected
candidate receives separate source notes, not automatic profile-field changes,
resume replacement, outreach or task execution.

**Why:** The user approved reviewing organized conversation material and confirming
the person before saving. Shared recordings can contain unrelated business
discussion and statements by multiple speakers.

**How to apply:** Preserve the exact reviewed source rather than fetching a
potentially changed link when saving. Label keyword-selected excerpts as
unverified source claims, keep missing facts blank, and distinguish accessible
summary/transcript text from audio or attachments that were never retrieved.

Talent Scout also needs a resume vault for current employees the staffing
business has placed, not only candidates still being recruited.

**Why:** The user requested “a resume vault for current employees which we have
staffed,” specifically for candidates who have been hired.

**How to apply:** Preserve the existing person and retained resume history when
adding staffed-employee organization. Do not assume a historical hired stage
establishes a current active assignment; roster provenance and current status
need to remain explicit.

The user confirmed that the current staffed-employee roster is outside Talent
Scout; the external system or file format has not been identified.

**Why:** The user selected “Outside Talent Scout” when asked where the current
roster is kept.

**How to apply:** Keep intake grounded in supplied records and explicit person
matching. Do not backfill an employee roster from historical hired stages,
invent sample employees, or assume an external payroll/HR integration exists.
