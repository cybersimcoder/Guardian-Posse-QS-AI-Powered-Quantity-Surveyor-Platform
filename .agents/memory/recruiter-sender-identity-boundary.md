---
name: Recruiter sender identity boundary
description: Governs the named candidate-mail sender, receiving inbox, and credential changes across shared products.
---

Candidate outreach must be sent from the explicitly designated mailbox and replies must return to that same inbox. Do not silently substitute another Gmail account, use a generic mail provider, or set Reply-To to the approving operator merely because a send provider is available.

**Why:** The user selected a named sender-and-receiver workflow. A fallback sender misrepresents who sent candidate outreach and prevents the IMAP conversation tracker from reliably correlating replies. Shared Gmail credentials also serve other project flows, so replacing them without warning could redirect or interrupt unrelated mail. An existing mailbox watermark may not be valid for a newly connected inbox.

**How to apply:** Fail closed if the designated account is not authenticated. For independent mailbox provisioning, isolate its credentials and poller from shared mail, scope inbound UIDs and watermarks to that mailbox, and verify both SMTP delivery and IMAP reply ingestion before saying the flow is operational.

Talent Scout uses separate recruiting mailbox credentials, not a replacement
of the project's shared Gmail account. Shared Gmail is never a candidate
sender fallback.

**Why:** The user explicitly chose the isolated setup to preserve other
workflows' existing shared Gmail access.

**How to apply:** Keep candidate SMTP and IMAP on the same dedicated approved
identity. Bind IMAP positions to mailbox identity and UIDVALIDITY; leave
unattributed historical numeric positions untouched. Authentication-only
preflight success does not establish delivery or end-to-end reply tracking.