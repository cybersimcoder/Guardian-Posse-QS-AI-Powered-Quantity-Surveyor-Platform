---
name: LSOA Linux release boundary
description: Honest architecture, installation, and readiness limits for the Linux LSOA desktop package.
---

Linux LSOA support is x86_64-only until a separately built native aarch64 artifact exists. Readiness means the exact verified archive was installed with a runnable ELF launcher and desktop startup entry; it does not mean a GUI session, Ollama, or a local model is currently running.

**Why:** Enabling Linux by changing only a platform list would falsely imply a runnable native artifact and operational model stack.

**How to apply:** Keep target-specific archive hashes in the manifest, install through the dedicated desktop path, and require the package/launcher/desktop-entry probe before a Linux LSOA-only receipt can be READY.