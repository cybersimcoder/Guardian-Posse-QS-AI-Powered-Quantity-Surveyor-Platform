---
name: File-workspace qualification boundary
description: Operator-imposed database and evidence limits for Nucleus persistence qualification.
---

Nucleus file-workspace recovery qualification must never use the working
development or production database, inherited database credentials, or customer
files. Use synthetic records in a fresh disposable native PostgreSQL cluster;
an opt-in test flag alone is not authorization to write to another database.

**Why:** The operator explicitly required persistence tests without touching the
working database, and required unavailable prerequisites or skipped cases to
fail rather than count as acceptance.

**How to apply:** Keep database-backed file-workspace qualification separate
from Nucleus/PCM workspace checks. Report unsupported video/FFmpeg execution
separately from NC2. Orphaned-state fixtures establish recovery behavior only,
not a witnessed installed Mac/Pi restart or production acceptance.
