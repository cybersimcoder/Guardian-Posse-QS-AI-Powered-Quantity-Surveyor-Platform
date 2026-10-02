---
name: Mac Hub LAN scan boundary
description: Defines where Guardian QS LAN discovery runs and what evidence can support detected Pi records.
---

LAN discovery must run from the locally installed Mac Hub, not from the cloud API. The cloud UI may hand the operator to the local Hub, but it must never claim that cloud-side network observations represent the operator's LAN.

**Why:** A browser-hosted cloud service cannot inspect the Mac's private subnet. The previous fixed simulated device set looked operational but was not evidence of connected hardware.

**How to apply:** Run read-only discovery on the authenticated local macOS Hub, derive devices from native neighbor observations, label the limits of passive discovery, and fail explicitly when invoked on a non-Mac/cloud host.

Discovery observations, service reachability and enrollment are separate states.
Never associate a neighbor with an owner's registered identity by matching its IP,
MAC address, vendor hint or unverified service advertisement.

**Why:** A quiet device can be absent from the neighbor cache despite working LAN
connectivity; a cached entry can outlive connectivity. Neither case proves key
possession, ownership, Pi role or accepted signed reporting.

**How to apply:** Keep discovery metadata separate from signed fleet evidence.
An explicitly requested, admin-approved one-address/one-service diagnostic may
check the selected local subnet using that interface's source address, but must
not sweep subnets, assign roles, transmit credentials or enroll devices.