---
name: Secure Meet network qualification
description: Approved relay approach, initial equipment, and physical browser/network acceptance limits.
---

The operator selected a **self-hosted TURN relay** approach and identified
**Pi2 and MacBook Pro Hub** as the available initial test devices.
The operator chose a **separate owned host** for the relay and confirmed that
**separate Internet connections are available** for Pi2 and the MacBook.
When asked for that host's details, the operator said, **“We used a fresh vm
on the mac.”** Treat that VM as the proposed relay guest, not as a separate
physical host or evidence that TURN is installed.
The operator confirmed that the guest runs **macOS**; its version, VM software,
network mode and approved command access have not been established.
These are operator-reported setup choices, not a witnessed topology or host
reachability check.

**Why:** The operator explicitly chose that approach for cross-network video
qualification. This is not permission to provision credentials, spend money,
install a service on Pi2 or the working Hub, change firewalls, or use real
cameras/screens; those actions require bounded approval.

**How to apply:** Preserve Pi2's existing pentest role and the macOS Hub services;
keep any approved relay installation inside the identified guest. Confirm the
guest version, current availability, access method, network mode,
non-conflicting listeners and genuinely independent networks before physical
testing. Pi-to-Mac evidence is Linux-to-Mac evidence, not Windows or full Safari
acceptance. Keep addresses, raw ICE/SDP and recordings out of shared evidence,
and never substitute same-host synthetic peers for independent-network results.
