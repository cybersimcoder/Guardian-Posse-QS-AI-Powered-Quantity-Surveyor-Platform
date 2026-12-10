---
name: Isolated preview compatibility
description: Preserve existing services and release dependency boundaries when an older workspace lacks the standard mockup setup.
---

Older multi-artifact workspaces may lack the standard isolated preview server
while already exceeding the current limit for adding workflows. Do not delete
working application or qualification workflows just to create design previews.

**Why:** Standard preview provisioning was absent and additional workflow
configuration was refused. The workspace also had active native-release work,
so changing product dependency resolution solely for previews was inappropriate.

**How to apply:** Inspect existing services first. Where necessary, keep a
separate component server behind a development-only frontend proxy. Keep its
dependency cache isolated from the application cache and avoid introducing an
unlocked workspace package. Preserve current-screen extractions separately
from proposed designs, disable native actions, verify rendered previews, and
never present this compatibility setup as a published or qualified product.
