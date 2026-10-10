---
name: Full Hub installation scope
description: Operator-approved scope for the full Hub installation, distinct from an entire-catalogue rollout.
---

The operator selected “KojieHub-linked apps and existing Pis,” not the entire
product catalogue, for the full Hub installation on 2026-10-09.

**Why:** The request expands the Hub's installation coverage beyond an auth-only
repair but does not authorize installing every catalogue product, adding Pi roles,
joining cloud record owners or replacing the operator's working Mac stack.

**How to apply:** Cover the supported local workflows of Hub-linked applications,
preserve existing Pi identities and the working runtime, and expose unsupported
cloud workflows and native signing/hardware acceptance as blockers. Do not equate
working download links or page availability with full installation acceptance.

The operator explicitly includes a signed native package, protected-workflow
qualification and physical Mac/Pi acceptance in this delivery.

**Why:** The operator reiterated that these unfinished gates are needed alongside
repository installation directions; source tools alone are not the requested result.

**How to apply:** Keep all three gates in the release scope. Reuse the existing
signing process after checking its actual coverage and trust pins, qualify both
authorized workflows and denial cases, and retain target-bound acceptance before
calling the full Hub ready.

Use the private guardian-posse-sovereign-production repository's main branch
as the authoritative Hub/Nucleus release source.

**Why:** The operator selected this repository for an end-to-end CI/CD package
covering authenticated GitHub download and both offline and online operations.
They require the current Hub fixes and actual Nucleus data-routing changes, not
only dependency/security PRs or an earlier source snapshot.

**How to apply:** Transfer reviewed current source through a private candidate
and normal PR. Require clean-download builds, exact-byte inventory, software
workflow qualification, and the existing signed/native/hardware acceptance.
Repository selection does not authorize a merge, release publication, physical
installation or changes to existing Pi roles.
