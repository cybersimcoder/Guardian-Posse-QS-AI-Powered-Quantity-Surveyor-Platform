---
name: Native Hub log evidence boundary
description: Consent, deliberate message omission and native-versus-cloud qualification for operational logs
---

Native operational file evidence uses explicit installation-owner consent and
manual collection, not automatic forwarding or cloud email matching. Retain
operational projections only; omit all free-text log messages rather than
claiming regex redaction can safely retain arbitrary requests or model output.

**Why:** Operational source files may contain credentials and request content
even when structured API completion events do not. Bounded retries cannot
guarantee history once the producer's rotation overwrites unread bytes.

**How to apply:** Commit source positions with retained metadata atomically;
preserve gaps and stop at quota instead of deleting evidence or advancing
unsent positions. Keep received status, metadata checksum verification, source
authenticity and physical native restart acceptance separate. Synthetic file
reads and durable cloud database readback cannot qualify installed Mac/Pi
process history.
