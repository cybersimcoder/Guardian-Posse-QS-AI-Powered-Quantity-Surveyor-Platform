---
name: Nginx repair backup boundary
description: Preserve the Mac nginx gateway, keep backups outside include paths, and validate the complete effective configuration after rollback.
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

Empty nginx include files are not, by themselves, configuration faults.
Do not apply private credential-file nonempty requirements to nginx includes.

**Why:** Native metadata isolated a zero-byte regular include as the only failed
reader predicate. A diagnostic refusal must not be presented as an nginx fault
or used to justify permission changes, deletion, or service restart.

**How to apply:** Permit zero-length nginx configuration reads while retaining
ownership, no-follow, single-link, write-permission, size and stability gates.
Keep private Hub configuration validation separate. An accepted on-disk read
still does not prove which configuration a running nginx process has loaded.

## Mac listener ownership

The operator's native listener check showed nginx owning the API-facing port
8080, while the Guardian QS Node listener used port 5173. Do not assume the
installer's API-port default identifies a direct Node listener.

**Why:** Starting or replacing an API process on the gateway port would collide
with the existing native routing stack. A web process working directory also
does not identify nginx's upstream API source or its compiled runtime.

**How to apply:** Revalidate gateway and upstream ownership before a Mac update.
Preserve nginx unless a separately scoped, verified gateway repair is needed.
Do not dump its full configuration into chat; configured headers can hold secrets.

Keep private VM tunnel listeners separate from the Mac Hub gateway port.

**Why:** Reusing local port 8080 for an SSH tunnel can collide with the existing
nginx listener, leaving the browser pointed at the Mac Hub instead of the VM.
The user explicitly called out this conflict after direct-tunnel guidance.

**How to apply:** Choose a distinct local tunnel port, require SSH to exit on
forwarding failure, and verify the VM health identity through that forwarded
port before requesting browser sign-in. Local and remote port numbers need not
match. Never stop or retarget the working Mac gateway to make a tunnel fit.

Legacy native Hub health may report healthy services without newer API-host
metadata. Keep those observations separate from native upstream binding.

**Why:** The operator's Mac terminal returned fresh healthy JSON through nginx,
but the response did not identify the upstream's platform or source. A proxy's
loopback address alone cannot establish where the upstream executed.

**How to apply:** Preserve useful reported health evidence, verify actual
upstream/listener identity separately, and do not replace a working runtime
merely to make it satisfy a newer diagnostic response schema.

A separately named API LaunchAgent is not automatically the current Hub's
intended upstream. A missing module explicitly referenced by that loaded job
does not justify recreating an old directory or reinstalling the current Hub.

**Why:** Field qualification found a running main Hub job alongside a retrying
API job whose configured module was absent at a path outside the current Hub
by name. That explained the job's module-resolution failure, but a gateway 502
did not independently bind nginx to that particular job.

**How to apply:** Verify the loaded module reference, intended source/release
and active gateway upstream separately before retargeting, disabling or reloading
anything. Keep terminal file-access observations separate from launchd access.
Do not attribute module-not-found errors to a Node version without additional
evidence. Any later cutover needs scoped authority, backups and a rollback path;
the read-only qualification run itself grants none.