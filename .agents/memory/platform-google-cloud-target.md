---
name: Platform Google Cloud target
description: The separate Google Cloud project selected for this Replit platform, distinct from the GP receiver.
---

Use **Guardian Posse Platform**, immutable Google Cloud project ID
`creatorvault-467515`, for future cloud setup of this Replit platform.
Keep the GP receiver's `cpwe-ai-pcaas` project separate.

**Why:** The user clarified that this platform was not the GP receiver inspected
earlier, chose a separate cloud project, then authorized reusing BartrBarn when
the account's project-creation limit blocked a new one. Its display name was
changed to Guardian Posse Platform and verified after reload; the project ID
did not change.

**How to apply:** Scope future platform cloud work to `creatorvault-467515`,
not the receiver. The name change did not deploy an application, migrate data,
link billing, change IAM or establish that the project is empty. Inventory and
deployment permission remain separate. Use `us-central1` for the proposed
regional deployment; a Google Cloud project itself is global.
