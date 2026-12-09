---
name: CRM operational record custody
description: Preserve operational CRM records when simplifying navigation and repairing meeting or audit views.
---

Treat entered CRM data as durable operational records, not demo data. Removing navigation items does not authorize deleting their stored history.

**Why:** On 2026-10-01, the user said, “I will start using this soon so please keep persistance in mind with data entered into our crm.”

**How to apply:** Preserve existing records during repairs. Test save, update, reload, and audit-failure rollback against disposable storage rather than inserting fixtures into the real CRM. Failed reads must show an error, not an authoritative empty list. Do not imply that a local persistence check verifies production backups or recovery.

## Conference and demonstration context

The configured October 27–29, 2026 contact-gathering conference is **ETEBA,
Knoxville, TN**. The user wants phone numbers available when gathering new
contacts and the Grid demonstration tailored to electric companies and power.
No exact Knoxville venue was supplied.

**Why:** The user corrected the earlier DOE/Washington conference framing and
specified the audience for the associated demonstration.

**How to apply:** Preserve contact and receipt history when correcting event
metadata, do not invent a venue, and keep utility scenarios explicitly separate
from live power-system control, production evidence and regulatory certification.

## Convention contact intake

For ETEBA contact intake, the supplied workbook defines duplicates as the same
individual and company; different employees at one organization stay separate.
Retain its review flags, opportunity suggestions and source references without
turning them into independently verified identities or completed outreach.

**Why:** The operator supplied business-card transcriptions with explicit
verification limits and requested entry into the live hosted CRM, not the
offline Hub or development database.

**How to apply:** Preserve existing contact history, do not silently merge
conflicting identities, and require the normal signed-in production write path.
Prepared files, preview results and test writes do not establish live import.

On 2026-11-03, the operator confirmed that the missing hosted-production
contacts are the 63-contact ETEBA workbook set.

**Why:** This identifies the intended recovery source; it does not establish
that a prior live import succeeded or that records were deleted.

**How to apply:** Reconcile this set through the signed-in production importer,
preserving the six review flags and source notes. Do not substitute development
contacts or treat the separate Mac schema failure as evidence of hosted loss.

## Convention-to-Contacts workflow

Named Convention Tracker entries belong in the shared Contacts registry as well
as the retained event history. Historical entries need an explicit reconciliation
path, not a claim that they were already imported.

**Why:** On 2026-11-03 the operator requested that contacts entered through
Convention Tracker update Contacts too.

**How to apply:** Preserve event receipts and existing CRM data, flag ambiguous
identity matches rather than silently merging, and distinguish preview/test
results from actual hosted or Mac installation writes.

Tag changes must support the existing production convention contacts as well
as Contacts and Clients, without authorizing a bulk replacement of saved labels.
Event interest areas remain source observations, not automatic CRM labels.

**Why:** On 2026-11-03 the operator requested the same tag-selection, swapping,
and creation abilities for all three views, especially already-entered
production convention contacts.

## ETEBA admin sharing

The ETEBA contacts must be shared among the CRM admins, not private to the
account that imports them.

**Why:** On 2026-11-03, the operator explicitly requested admin sharing for
this contact set.

**How to apply:** Preserve shared contact visibility when recovering or changing
contact access. This request does not by itself require admin-only visibility,
grant new admin roles, or authorize cross-environment data replication.

## Calendar bookings versus held meetings

Treat Calendly bookings as source scheduling records, not proof of attendance
or completed CRM meetings. Preserve saved CRM notes and logs independently.

**Why:** Calendly tracking was added to Meetings without authorization to
rewrite entered logs, create duplicate meeting histories, or infer that a past
booking was actually held.

**How to apply:** Keep source status, cancellation, rescheduling, time zone and
read freshness explicit. Any future durable import needs its own deduplication,
update, deletion and audit contract; do not silently turn the read-only view
into an importer.

## Contact journey continuity

Lead Pipeline, Meetings and Sales AI must retain the same selected contact and
opportunity context through finalized deals. Conversion links records; it must
not silently replace the contact, duplicate history, or turn meetings into deals.
Opportunity won/lost outcomes remain per opportunity, not an assertion that every
opportunity for that contact is finalized.

**Why:** On 2026-11-03 the operator clarified that the CRM tracks “leads to
finalized deals” and needs contacts to traverse these menu items with continuity.

**How to apply:** Keep durable source-to-contact links and explicit URL handoffs.
Validate contact/opportunity pairs against stored records. Preserve prior source
records and contact details, and reject ambiguous identity matches for review.

## Conversation-based lead priority

Use A/B/C as an operator-reviewed lead priority informed by conversations,
separate from the contact's sales stage and individual opportunity outcomes.
A high-priority channel partner, adviser or introduction source is not
automatically a qualified buyer.

**Why:** On 2026-11-03 the operator stated, “We are strategizing as A, B, or C
leads based on conversations,” and supplied an ETEBA outreach strategy as
potential contact metadata.

**How to apply:** Retain the priority rationale, relationship type and source.
Keep proposed outreach separate from completed activity. Campaign exclusions
do not authorize contact deletion, and draft email claims require review
before reuse or sending.

Source strategy proposals need a separate contact-match review before applying
them. Exact email equality is a match signal, not proof of identity; name-only
results remain suggestions, and multiple candidates must remain unresolved.
Unclear or multiple source email addresses must remain visible for review rather
than silently choosing or inventing a deliverable address.

**Why:** The supplied outreach document mixes proposed assessments, uncertain
card transcription, shared company contacts and draft messages. Treating that
material as completed conversations or verified buying authority would corrupt
operational history.

**How to apply:** Preserve source provenance and uncertainty, show current versus
proposed strategy, and keep preparation read-only for contacts. No automatic
qualification, task due dates, exclusions-as-deletions or email dispatch.

## Approved external Sales AI

Use real AI with explicit operator approval, not a local template presented as
AI execution. Consent is for the exact displayed source snapshot and one
provider attempt; it is not blanket permission for private notes, changed
records, retries, enrichment, or outreach.

**Why:** On 2026-11-03 the operator explicitly chose “Real AI with approval”
for the live CRM governance example.

**How to apply:** Preserve preview-before-send, account-bound history and
source-change checks. A human read-through records review of a draft, not
compliance approval or dispatch authority. An interrupted provider attempt
is never automatically repeated. Operator closure acknowledges an unknown
remote outcome; it is not cancellation, proof of no charge, or permission to
retry. Do not discard a late valid result solely because local tracking closed.

**Why:** A network or persistence interruption can outlive a paid provider
attempt. Treating local closure as remote cancellation would misstate billing
and could discard a result already paid for.

**How to apply:** Keep request approval and draft review distinct. A handoff
preserves the exact historical approved request and reviewed output together,
not refreshed CRM facts; its checksum is not a signature or send authority.

## Reviewed strategy application and reminder authority

Applying source strategy is a separate explicit approval: select the target,
confirm identity and choose fields. Background refresh must not silently replace
the contact/source snapshot an operator reviewed. Repeated source-row approvals
must not create additional people or overwrite a later operator edit.

**Why:** A refreshed version number alone can make an old selection appear to
approve new data. Lost responses can otherwise create duplicate contacts.

**How to apply:** Freeze review baselines, reject stale versions, bind retries to
the exact request, and retain the original source-to-contact application. New
contacts start as prospects; metadata imports do not establish buyer qualification.

Follow-up reminders are in-app prompts, not messages or proof that outreach
occurred. Require an explicit past occurrence/start attestation; logging time is
not proof of sent email. Changed/deleted sources require review or cancellation.
Company holds require an explicitly confirmed contact relationship and actual
lead outreach, not fuzzy company-name inference.

**Why:** Source outreach plans and drafts contain relative timing but no confirmed
execution or holiday calendar.

**How to apply:** Preview dates in the selected time zone. Clearly label the
weekday-only calendar (no assumed holiday exclusions), preserve cancelled and
completed history, and never turn reminder completion into deal/outreach evidence.
## Convention Tracker retired into Leads (2026-12-09)

The operator asked to move all Convention Tracker leads into the Leads tab and
delete the Convention Tracker tab. The tab is removed (`/convention` redirects
to Leads); convention entries, receipt chain and contact links stay stored.
An admin moves entries into Leads from a Lead Pipeline banner; it is
idempotent by email and never overwrites an existing lead.

**Why:** The hosted production database cannot be written from the workspace,
so the move must run through the signed-in admin path after publishing.

**How to apply:** Do not claim production leads were moved until an admin
clicks the banner on the published CRM. Leads require an email, so entries
without one are reported, not fabricated.

On 2026-12-09 the operator said future convention contacts will be entered in Contacts; no add-lead form is wanted on Lead Pipeline.
The same admin action also puts each named convention person in Contacts (shared convention matching rules) and links the lead, because Meetings and Opportunities pick from Contacts. Operator flow: contact → meeting → opportunity; nav is ordered that way and "Deals" is labelled Opportunities.
