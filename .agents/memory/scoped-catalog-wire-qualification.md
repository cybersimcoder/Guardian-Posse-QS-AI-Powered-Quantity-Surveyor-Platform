---
name: Scoped catalog wire qualification
description: Exact-version synthetic server checks are required alongside mocks for the native catalog protocol.
---

Qualify catalog SQL with a disposable exact-version PostgreSQL fixture, not
only a lexer and synthetic result objects. Keep that evidence separate from
the installed Mac's client, endpoint, credentials and recovery acceptance.

**Why:** Real PostgreSQL responses exposed composite JSON aggregates containing
physical line breaks, OIDs serialized as JSON strings, and camel-case record
keys folded by SQL identifiers. Mocks had represented a different wire format.

**How to apply:** Preserve explicit single-line framing and validated metadata
types. Test the actual SQL through the one-session process runner on a private
Unix-socket cluster with TCP disabled; never borrow an application database to
make a fixture pass. A successful Linux run is not Mac authorization.

Do not use `/dev/null` as libpq's disabled passfile or ignore all client stderr.

**Why:** PostgreSQL 15.18 warns that this character device is not a plain
password file, causing a strict otherwise-successful review to fail. The
warning can also falsely make an intended permission-denial test pass.

**How to apply:** Use a verified absent isolation location without HOME,
service-file or pgpass fallback. Make permission fixtures explicitly revoke
the tested catalog permission, rather than assume a particular built-in's
default ACL. Keep unrelated warnings and errors fail-closed.
