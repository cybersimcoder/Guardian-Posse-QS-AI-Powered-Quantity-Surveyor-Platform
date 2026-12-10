---
name: Offline Hub login-free access
description: User-approved Hub-computer-only access and installation versus human identity.
---

The user wants installed offline offerings, including the full Hub Apps tab,
to open without interactive login; SSO is deferred. They explicitly selected
**Hub computer only**, not office-LAN login-free access.

**Why:** Failed interactive login was blocking the application. Removing the
navigation barrier must not convert shared device access into an authenticated
person, cloud account ownership, or command/containment authority.

**How to apply:** Use a verified installation-local operator session for
ordinary supported local workflows, with loopback and explicit native-mode
boundaries. Keep hosted sign-in, independent privileged-action gates, tenant
custody and customer entitlements intact. Account-bound apps should offer
navigable public/local surfaces and truthful restrictions, not a failed-login
wall. Record installation-level attribution honestly; introduce person-level
SSO and explicit ownership migration separately.

When a native-loopback build successfully issues installation-operator sessions but the browser is stuck at sign-in, the operator confirmed that opening the direct dashboard at the numeric loopback address in a private window restored access.

**Why:** This isolates the old browser session and entry route without changing the installed build or stored state. It does not establish which browser or routing condition caused the lockout.

**How to apply:** Try this before reinstalling when the local API can issue a session. Use the actual installed UI port and preserve the separate administrator verification boundary.

## Bounded local Nucleus capture

The verified installation operator may initiate bounded native Nucleus host
telemetry capture and roundtrip verification without being a super-administrator.
This is installation-level activity, not human approval or an administrator grant.

**Why:** The user explicitly approved this narrow permission change because
administrator-only capture blocked qualification of the installed Hub.

**How to apply:** Retain native-Mac and loopback restrictions, verified local
identity, server-generated bounded input, explicit restoration checks and
existing destination/redirect restrictions. Preserve privileged account,
key, Codebook, command and governance gates. Capture success cannot clear
governed acceptance or grant cloud ownership.

## Human account lifecycle

Automatic installation access is not a substitute for working human login,
account establishment and password changes. Human super-administrator access
must be diagnosed and recovered through the appropriate identity authority.

**Why:** The user requested account/password controls and reiterated that
super-administrator login remained blocked despite installation-operator access.
They clarified that the failing login is the installed Mac Hub's local account
path, not hosted Clerk sign-in.

**How to apply:** Keep human account controls discoverable alongside automatic
Hub access. Identify whether the failed login is local, hosted or preview before
changing it. Preserve existing identities and roles; never solve human login
failure by promoting the installation operator, resetting all accounts or
weakening administrator checks.

A verified password sign-in must take precedence over in-flight automatic
installation-session refreshes. Preserve the old session on a refused login.

**Why:** The Mac operator reported that submitting local credentials flashed
the screen but gave no error. Workspace tests confirmed that old refresh work
could outlive a newly verified sign-in; native causation remains unverified.

**How to apply:** Exercise overlapping refresh and sign-in against server
readback and keep the refused-login error visible. Source tests do not prove
which build is running on the operator's Mac.
