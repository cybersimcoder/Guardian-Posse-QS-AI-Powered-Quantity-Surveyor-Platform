---
name: LAP production session boundary
description: Authentication and route-mounting rules for the Local Agent Protocol.
---

LAP agent operations require both the registered agent ID and the active session token. New tokens are stored as SHA-256 digests, compared in constant time, expire with session liveness, and bind decision reads to the originating agent.

**Why:** Agent ID alone is observable identity, not authentication. The earlier session token was issued but ignored, and child paths that repeated `/api` missed the public LAP router and fell into the user-auth wall.

**How to apply:** Under the API parent router, define LAP child paths as `/lap/*`; retain compatibility aliases only where needed. Never accept intent, decision, heartbeat, event, or deregistration without both agent headers and a live matching session.