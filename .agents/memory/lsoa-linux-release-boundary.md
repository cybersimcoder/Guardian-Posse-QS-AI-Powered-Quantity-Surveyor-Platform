---
name: LSOA Linux release boundary
description: Honest architecture, installation, and readiness limits for the Linux LSOA desktop package.
---

Linux LSOA support is architecture-specific: maintained x86_64 and aarch64 paths require their own verified native archives. Installer verification covers the archive, ELF launcher and desktop menu entry; it does not mean a GUI session, Ollama, or a local model is currently running.

**Why:** Enabling Linux by changing only a platform list would falsely imply a runnable native artifact and operational model stack.

**How to apply:** Keep target-specific archive hashes in the manifest and use the dedicated desktop path. Do not promote a package/launcher/desktop-entry probe to live readiness; retain separate on-target launch and local-model evidence.