---
name: Path C capture crash custody
description: Privacy-driven recovery boundary for the Pi 1 captured stream.
---

For the selected bounded-capture Path C operation, do not persist raw or
compressed packet payloads simply to make retries or crash recovery convenient.
An incomplete capture transfer remains incomplete; do not automatically
recapture under the same one-use approval.

**Why:** The operator selected a bounded live capture but has not approved
persistent raw-data custody. Compression is reversible, so journaling encoded
packets would cross the same custody boundary. A successful receiver
acknowledgement and a source terminal can also be separated by a crash.

**How to apply:** Preserve metadata evidence and explicit gaps. Require a
separate storage/retention approval before introducing a payload journal, and
a new scoped workload approval before another capture. Never call metadata
verification proof of complete physical transport or mirror fidelity.
