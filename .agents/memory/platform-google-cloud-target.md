---
name: Platform Google Cloud target
description: The separate Google Cloud project selected for this Replit platform, distinct from the GP receiver.
---

Prepare the next signed software deployment for a **fresh Google Cloud setup**,
not the previous cloud environment. Do not reuse the former platform project
`creatorvault-467515` or the GP receiver's `cpwe-ai-pcaas` project. New
organization, billing, and project identities have not yet been selected.

**Why:** On 2026-11-14, after pausing the Alderwake story, the user explicitly
requested a fresh Google Cloud subscription and setup from scratch, distinct
from the cloud previously being worked on. This supersedes the earlier project
selection below.

**How to apply:** Plan the new foundation and signed software release in
parallel. Preserve the existing clouds and data. Confirm whether “fresh” includes
separate organization/identity administration as well as new billing/projects;
do not invent project IDs, provision billable resources, import credentials, or
transfer data before the destination and scope are approved.

The earlier selection of **Guardian Posse Platform**, immutable project ID
`creatorvault-467515`, is retained below as history only.

**Why:** The user clarified that this platform was not the GP receiver inspected
earlier, chose a separate cloud project, then authorized reusing BartrBarn when
the account's project-creation limit blocked a new one. Its display name was
changed to Guardian Posse Platform and verified after reload; the project ID
did not change.

**Historical boundary:** The name change did not deploy an application, migrate data,
link billing, change IAM or establish that the project is empty. Inventory and
deployment permission remain separate. Use `us-central1` for the proposed
regional deployment at that time; a Google Cloud project itself is global.

The user confirmed an existing Google Cloud organization is available.
Its identity, accessible administrators and suitability as the platform's parent
have not been established.

**Why:** On 2026-11-14 the user answered “Yes” when asked whether they already
have a Google Cloud organization.

**How to apply:** The existing organization's existence does not select it for
the new clean-start setup. Confirm the intended organization and administrators.
Confirmation of existence does not approve a destination, project move, IAM
change or billing linkage.
