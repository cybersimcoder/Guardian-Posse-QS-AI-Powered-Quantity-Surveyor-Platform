---
name: Signed Pi fleet enrollment
description: Trust and operating boundary for adding Sovereign and Pentesting Pis to the cloud fleet dashboard.
---

Pi 1 Sovereign and Pi 2 Pentesting use stable node identities with node-generated Ed25519 keys. Enrollment consumes a short-lived, single-use ticket through protected stdin; only the public key is registered. Online status comes from fresh server-verified signed receipts.

**Why:** A Pi can be physically connected to a Mac Hub or Edge and still have no cloud identity or heartbeat record. Public installer curls and shared bearer keys do not prove which Pi is reporting.

**How to apply:** Keep private keys on each Pi, preserve receipt sequence/predecessor state, and retry exact spooled receipt bytes. Never place enrollment tickets in commands, URLs, environment files, service units, logs, or diagnostics. Treat authenticated kit delivery separately from platform-signed customer release media.

An active signing key or an old verified receipt can identify an enrolled Pi, but neither proves it is running now or assigned to a particular home. Home-network reports may hash API-returned receipt text locally, but must not label those hashes as server signatures or show a Pi as online until a fresh signed heartbeat is explicitly bound to that home.

**Why:** The home-network posture store and signed fleet registry are separate evidence sources; joining them by a guessed role or default node ID would manufacture home-specific liveness.

**How to apply:** Use enrolled IDs for suggested input only, preserve existing on-device IDs during reinstall, require an explicit home-to-node association and freshness policy before including live Pi status in HNS reporting.