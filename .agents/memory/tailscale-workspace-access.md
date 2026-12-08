---
name: Temporary Tailscale workspace access
description: Browser enrollment and access boundaries for isolated Mac qualification networking.
---

Keep the browser-based `tailscale up` request running while the operator signs
in; do not give it a short foreground timeout.

**Why:** A short request ended before browser approval registered, and the
workspace client remained in `NeedsLogin`. Restarting enrollment produced a
different sign-in URL. An approval reported by the operator is not proof that
the client joined the network.

**How to apply:** Use a separately scoped userspace daemon, a private socket and
a loopback-only proxy. In-memory ephemeral identity is lost when the workspace
sleeps or restarts; browser approval must then be repeated. Saving device state
instead requires explicit operator consent because it retains a credential.
For approved saved state, require a private directory, owner-only state-file
permissions, and both Git and deployment exclusions; never read or expose the
credential contents. Remove local state and revoke/log out the temporary device
when the authorized access ends. Do not keep a workspace continuously awake
merely to preserve connectivity.

Disable accepted DNS/routes and inbound access unless separately authorized.
Keep the login request pending in the background; verify `Running` and peer
visibility before testing connectivity. Never retain login URLs, node identities
or secrets in memory documentation. Tailnet connectivity does not grant Mac SSH
authority, qualification evidence or permission to change the working
installation.
