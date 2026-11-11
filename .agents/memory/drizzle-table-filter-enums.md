---
name: Drizzle table filters and global enums
description: Narrow table filtering does not isolate enum deletion in Drizzle push, and its exit code can conceal an error.
---

Do not assume a table-filtered Drizzle push with a reduced schema module can
safely apply only that module's tables in the shared development database.

**Why:** Drizzle also introspected global PostgreSQL enums and attempted to
drop an unrelated enum absent from the reduced schema. PostgreSQL blocked it
because live tables depended on it, but Drizzle still exited with status zero
after applying the requested tables. A successful process exit was not proof of
a clean schema operation.

**How to apply:** Preserve the complete schema/type inventory when choosing
the supported development migration flow. Read the operation's actual output
and independently verify the intended tables, indexes and foreign keys. Never
force or cascade unrelated enum drops. Do not put schema mutation in application
startup or production build commands; production changes remain Publish-managed.
