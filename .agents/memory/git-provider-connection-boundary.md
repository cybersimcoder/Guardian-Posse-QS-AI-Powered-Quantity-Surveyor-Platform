---
name: Git provider connection boundary
description: Distinguish source-control OAuth connections from generic integration cards and prove access with a live Git read.
---

Treat source-control connection metadata and actual private-repository access
as separate observations. A healthy OAuth status is not proof of a successful
Git operation.

**Why:** A Git provider connection reported active/healthy while a private
repository read was rejected. The generic reauthorization card did not recognize
the source-control connection; passing that connection handle to the initial
connection form also failed because that form requires a connector/provider ID.

**How to apply:** Use the supported Git provider path and a bounded, live
read-only repository check. Do not invent connector IDs, repeat incompatible
forms, log credentials, or infer that the token expired. Consult current Replit
documentation for account Settings → Git Providers reconnection and organization
OAuth access. Once the operator reconnects, retry the failed read once. Do not
claim source synchronization or advance a native handoff from metadata alone.
