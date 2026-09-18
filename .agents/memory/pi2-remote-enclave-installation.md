---
name: Pi 2 remote enclave installation
description: Trust and routing requirements for provisioning the Pen Testing Pi through a remote Hub.
---

The Pi 2 enclave router is mounted beneath the shared API prefix exactly once. Its machine bootstrap traffic bypasses Clerk, while each route retains its own public, admin, or source-IP-bound session gate.

**Why:** A duplicated `/api` mount and Clerk interception made the documented installer URL unreachable. Separately, serving a file merely because a path was configured could diverge from the bundle the session authorized.

**How to apply:** Accept LAN or path-routed cloud API bases without adding another `/api`. Stream a bundle only when its actual SHA-256 and byte size match the session declaration. Remote installs require a root-only Pi-side key file; never embed or print the Hub credential. Do not claim a local Node API is installed.