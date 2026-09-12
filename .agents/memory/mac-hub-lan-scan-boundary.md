---
name: Mac Hub LAN scan boundary
description: Defines where Guardian QS LAN discovery runs and what evidence can support detected Pi records.
---

LAN discovery must run from the locally installed Mac Hub, not from the cloud API. The cloud UI may hand the operator to the local Hub, but it must never claim that cloud-side network observations represent the operator's LAN.

**Why:** A browser-hosted cloud service cannot inspect the Mac's private subnet. The previous fixed simulated device set looked operational but was not evidence of connected hardware.

**How to apply:** Run read-only discovery on the authenticated local macOS Hub, derive devices from native neighbor observations, label the limits of passive discovery, and fail explicitly when invoked on a non-Mac/cloud host.