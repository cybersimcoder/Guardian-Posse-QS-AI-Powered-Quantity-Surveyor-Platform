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
