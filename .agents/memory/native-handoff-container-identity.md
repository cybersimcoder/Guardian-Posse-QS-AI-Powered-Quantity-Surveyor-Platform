---
name: Native handoff container identity
description: Distinguish downloaded transport containers, verified member bytes and successful native delivery.
---

Verify transport-container identity separately from the source files it contains.
Do not assume that a folder downloaded by an operator is the prebuilt tar archive.

**Why:** During a native Pi handoff, the operator received a ZIP of the candidate
folder rather than the prepared tar.gz. Its container checksum appropriately
failed, but the exact agent, helper and notes inside subsequently matched their
independently supplied file pins. Repeating the tar checksum could not resolve
that format mismatch.

**How to apply:** Inspect the supplied archive inventory, select only expected
members into a new private directory, and verify independent per-file pins before
execution or transfer. Never rename one archive format to satisfy another format's
pin. Local hash success and echoed command text are not transfer evidence: require
actual transfer completion and native byte verification before advancing. Generate
concrete receiving paths; do not ask the receiving shell to expand variables that
exist only in the sender's shell.
