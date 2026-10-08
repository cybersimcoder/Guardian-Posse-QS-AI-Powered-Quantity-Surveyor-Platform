---
name: Receipt verification latency requirement
description: Sub-1 ms Governor receipt target and the evidence needed before claiming it is met.
---

The operator requires “ai governer verifying the receipt packets sub 1 ms.”
Preserve this as a qualification target for the Hub/Pi 1 Nucleus–PCM–VeriGate
work, not an achieved capability.

**Why:** Timing only preliminary checks can conceal receipt hashing and packet
validation costs. A checksum-valid packet also does not establish authenticated
admission, approved codebook identity, anti-replay or Governor authority.

**How to apply:** Measure complete, clearly bounded stages and disclose excluded
network, queueing, storage, signature admission and authority transactions.
Retain p50/p95/p99, maximum and strict-budget misses; never turn a fast median
into an all-packets guarantee. Obtain real Hub/Pi measurements before hardware
acceptance. Keep LLM explanation outside the deterministic verification path,
without bypassing current authorization or codebook promotion/revocation gates.
JavaScript/cloud synthetic timing is not a hard real-time execution bound.
