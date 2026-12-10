---
name: Jacob recipient authority
description: Distinguish owner-approved advisory correspondence from native identity and relay enrollment.
---

A separately approved Jacob recipient key authorizes only the exact sanitized
handoff. It does not establish the machine's enrolled identity, replace v1
credentials, approve native activation, or grant execution authority.

**Why:** Existing LSOA session/relay credentials did not establish a verified
bridge-owner binding. The approved continuation preserves those credentials
instead of using them as authority for unrelated owner-scoped correspondence.

**How to apply:** Keep recipient proof, human approval, acknowledged delivery,
advisory output and installed-device qualification distinct. Deterministic local
review must not be described as model inference. Source/browser fixtures do not
qualify a physical Mac or Pi, even when a real HTTP exchange succeeds.
