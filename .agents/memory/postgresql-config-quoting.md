---
name: PostgreSQL literal configuration quoting
description: Debian pg_createcluster pgoption values need literal configuration quotes and a parser check before starting the daemon
---

Debian's `pg_createcluster --pgoption` can preserve the supplied value as a raw
PostgreSQL configuration token. Shell quoting alone does not supply the literal
single quotes needed by values such as an IPv4 address or a hyphenated string.

**Why:** A pilot cluster initialized successfully but could not start because an
unquoted loopback address was parsed as invalid numeric syntax. Data-directory
and systemd PID-file errors were secondary symptoms, not a reason to recreate it.
Correcting the literal string quotes was sufficient; cluster reinitialization
was unnecessary.

**How to apply:** Supply literal configuration quotes inside the shell argument
for string options. Parse the full resulting configuration as the postgres user
with `postgres -C` before starting the daemon. Repair an existing cluster's
configuration with a backup; do not rerun a disk-formatting initializer.
