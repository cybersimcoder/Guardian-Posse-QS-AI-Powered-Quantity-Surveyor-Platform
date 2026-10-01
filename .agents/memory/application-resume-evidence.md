---
name: Application resume evidence
description: Matching historical recruiting applications without substituting a different person's current primary resume.
---

Application matching must use an explicitly retained candidate document copy,
not the account's mutable primary resume. Owner access alone does not establish
candidate identity: a recruiter can own many candidates' documents.

**Why:** Historical applications may retain only filename and candidate
metadata. Silently selecting the current account resume would risk scoring the
recruiter or a different candidate.

**How to apply:** Require explicit document selection and retention permission,
check the application's candidate identity, and bind matching to the fixed
parsed/text copy. Provide a way to remove that retained copy without deleting
the application or original Vault document. Keep retention existence and
removal independent of match-scoring availability and integrity verification;
an unusable or corrupt copy must still be removable. A checksum provides integrity
checking, not independent authenticity or a claim that the selected copy was
the original submitted document.

Personal application evidence and recruiter prospect evidence have different purposes. Retaining a personal resume for an application does not authorize treating the account holder as a discovered recruiting candidate.

**Why:** Application matching legitimately supports the applicant's own resume, while a recruiter board must not silently rank that personal resume alongside sourced candidates.

**How to apply:** Preserve explicit candidate-bound application matching, but exclude personal-primary and self-application origins from prospect ranking and plans. Show those exclusions honestly rather than presenting them as candidates awaiting a link.