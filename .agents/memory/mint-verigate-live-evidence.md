---
name: MINT VeriGate live evidence
description: Evidence boundary for running VeriGate squared against MINT Hub, Nucleus, and AI Governor sources.
---

MINT VeriGate² must analyze a fresh window of authenticated MINT-Pi Hub observations; browser-generated switch values or one synthetic record cannot support history-dependent gates.

**Why:** Z-score, temporal coherence, correlation, and range checks need multiple source-bound observations. Nucleus codebook/version checks need an observed digest and healthy local codec endpoints or a same-node signed Nucleus receipt. AI Governor is a separate governed service and must not be represented as the deterministic Gate B engine.

**How to apply:** Keep gates skipped when freshness, minimum history, timestamps, or Nucleus bindings are missing. Never upgrade a skip by inserting demo values. Show the latest analyzed observation, not the first warm-up record.