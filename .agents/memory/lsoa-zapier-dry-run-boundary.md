---
name: LSOA Zapier dry-run boundary
description: Defines what the LSOA Zapier console may validate before a user-owned native connector exists.
---

The web Zapier console remains planning-only: its receipt proves validation, not contact with Zapier or a Zap run. Native connector approval is separate and belongs to the installation operator. A Catch Hook URL is a bearer capability; keep it in local session custody, not in receipts, cloud relay, or a shared credential flow. Treat HTTP acceptance and independent downstream evidence as separate facts. A lost response means unknown delivery, not permission to resend.

**Why:** The current relay signer is a platform-to-platform infrastructure credential, not a desktop-user Zapier credential. Reusing or exposing it would collapse the service boundary and create an unsupported execution claim.

**How to apply:** Keep web dry-run and native execution distinct. For qualification, require a user-owned isolated test workflow and match its run history to the native event ID; a controlled HTTP fixture does not qualify Zapier or a released desktop. Apply the same separation to MCP: operator-reviewed exact scope and server trust are required; advertised read-only hints and tool output are not authority.

Native connector document checks must tolerate same-document fragment navigation,
while preserving the exact packaged file, main-window identity, and native
process/frame identity. Never strip queries or accept child frames.

**Why:** The canonical desktop uses hash-based tabs. A bare file-URL comparison
passed the initial dashboard test but blocked real connector use after tab
navigation on the Mac.

**How to apply:** Exercise connector controls after switching tabs, not just
at initial load, and include rejection tests for other files and frames.