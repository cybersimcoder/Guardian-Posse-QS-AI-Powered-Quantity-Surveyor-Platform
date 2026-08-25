---
name: Guardian QS security navigation
description: Information architecture rule for placing cybersecurity workflows and calculator tools.
---

Guardian QS is the primary security-operations workspace. Organize its
cybersecurity navigation by the operator process: discover and triage, assess
and scope, harden and govern, prove and audit, monitor and respond, then field
and edge security. Secure communications has its own sequence: configure PQC
posture, start a call, then review session evidence.

**Why:** A flat domain catalog makes a growing tool set difficult to use during
real operations. Operators start from the work they need to perform, not a
product or implementation name.

**How to apply:** Keep Kojie Tools as the route-level calculator library and
link specialist consoles from Guardian QS when they do not have a safe local
QS mirror. Prefer the `/calc/*` Guardian QS mirror for standalone calculators;
preserve sibling-app links for specialized consoles and their existing access
boundaries.