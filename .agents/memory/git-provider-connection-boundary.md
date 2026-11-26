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
The same form failures also occurred after resolving and attaching the current
catalog handle; the authorization context normalized it to the source-control
connection. Attachment did not make credentials available to the connector.

**How to apply:** Resolve the current GitHub catalog handle with integration
search before using a connection card; an internal source-control connection ID
is not that handle. Read its generated skill and use the documented connector
route. An attachment acknowledgement alone is insufficient: follow the current
status and actual credential availability, never print credentials or infer that
the token expired. Use a bounded live read-only repository check. Consult current
Replit documentation if the account Git Providers route also needs recovery.
Once the operator reconnects, retry the failed read once rather than repeating
incompatible forms. Do not claim source synchronization or advance a native
handoff from metadata alone. If the catalog-resolved card still reports a missing
connector/provider ID, treat that as an unavailable connection flow, not another
request for the user to reconnect. Do not assume that repeating attachment or
switching between initial-connect and reauthorize forms will repair it.

Do not diagnose expired GitHub credentials from a failed redirected job-log
download alone.

**Why:** Private-repository reads, branch pushes and pull-request updates
succeeded while job-log downloads returned an authentication error at the
redirected storage endpoint. Check annotations remained readable.

**How to apply:** Distinguish GitHub API authorization from log-storage transport.
Use check-run annotations and job-step conclusions when logs are unavailable.
Never forward GitHub authorization headers to a different redirect host.

An unavailable connector credential does not establish that the configured Git
transport or a separately authenticated GitHub browser session is unavailable.

**Why:** The attached GitHub connector withheld credentials while the existing
secure Git remote successfully fetched private refs and pushed review branches.
A user-authenticated browser session separately supported PR creation.

**How to apply:** Before declaring repository work blocked or requesting another
reconnection, test the existing Git remote with a bounded read. Use Git for
source operations and the authorized browser session for PR operations when
those paths work. Preserve the canonical repository and branch, avoid force
pushes, and check for concurrently merged PRs before opening or updating an
integration candidate.
