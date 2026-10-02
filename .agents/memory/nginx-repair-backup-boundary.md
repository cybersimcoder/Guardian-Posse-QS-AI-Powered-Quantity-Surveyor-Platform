---
name: Nginx repair backup boundary
description: Keep repair backups outside nginx include paths and validate the complete effective configuration after rollback.
---

Store nginx repair backups outside every included configuration directory.
An extra suffix such as `.backup-*` is not proof that nginx will ignore a file.

**Why:** Include globs can match all files, not only `.conf` files. A backup
beside a live server configuration can introduce duplicate directives. Restoring
the edited file alone does not restore the effective configuration if that
backup remains included.

**How to apply:** Check include patterns before staging changes. Keep backups in
a private, non-included directory. After failed validation, restore the original
file and verify the entire configuration again before any reload or restart.
For recovery, preserve rather than delete backups; relocate only explicitly
identified files after checking their bytes, ownership, and destination.