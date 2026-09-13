---
name: Pi-to-Hub document custody
description: Ownership and evidence boundary for documents and captures produced across a local Hub and connected Pi nodes.
---

The local Hub owns the generated-document store and its write authority. A Pi owns only its private local capture, spool, receipt, and key paths. Never provision a “Hub documents” directory on a connected Pi or call that local-Hub custody.

**Why:** A remote Pi can report a file path and hash that the Hub cannot read. Treating that metadata as a saved Hub file would overstate custody and can break when the Hub and Pi have different filesystems.

**How to apply:** Hub-side document generators may save exact response bytes atomically beneath an explicitly configured, service-owned Hub root. A remote Pi file remains metadata-only until a byte-transfer path delivers it and the Hub recomputes its size and digest. Hosted downloads may remain download-only; local-Hub mode fails closed when its required document store is missing or unwritable.