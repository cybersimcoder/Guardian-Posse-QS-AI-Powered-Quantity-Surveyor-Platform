---
name: Nginx repair backup boundary
description: Keep repair backups outside nginx include paths and validate the complete effective configuration after rollback.
---

Store nginx repair backups outside every included configuration directory.
An extra suffix such as `.backup-*` is not proof that nginx will ignore a file.

**Why:** Include globs can match all files, not only `.conf` files. Native Mac
validation failed with a repair backup beside the live configuration and passed
after the byte-matching backup was preserved outside that directory. Restoring
the edited file alone does not restore the effective configuration if that
backup remains included.

**How to apply:** Check include patterns before staging changes. Keep backups in
a private, non-included directory, and stage temporary files there too. After failed validation, restore the original
file and verify the entire configuration again before any reload or restart.
For recovery, preserve rather than delete backups; relocate only explicitly
identified files after checking their bytes, ownership, and destination.