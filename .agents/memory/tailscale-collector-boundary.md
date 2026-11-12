---
name: Temporary Tailscale collector boundary
description: Credential transport, lifetime and scope limits for the workspace's temporary tailnet client.
---

Treat temporary collector enrollment, network reachability, SSH authentication,
receipt-path authority and receipt acceptance as separate stages.

**Why:** The operator approved enrollment only after a dedicated tag had been
restricted to the selected Mac's SSH port. Tailnet admission does not authorize
an unrestricted shell or prove that any RTOS receipt was collected.

**How to apply:** Recheck the approved policy and source binding before enrollment.
Use single-use ephemeral enrollment credentials, memory-only client state,
userspace networking, no accepted DNS/routes/exit node, no advertised routes,
no SSH server and shields-up. A short-lived enrollment key does not expire an
already enrolled node: bound the daemon lifetime independently and distinguish
local shutdown from the provider's delayed ephemeral-device cleanup. Userspace
networking does not isolate the identity from other code with the same OS user.

Pass runtime-created credentials through a real anonymous pipe, not argv,
environment variables, checked-in files or model-visible results.

**Why:** Node's spawned stdin is a socketpair on this host. A CLI reopening
`file:/dev/stdin` cannot necessarily read it; an actual shell pipe resolves that
without persisting the credential. Tailscale also rejected punctuation in an
enrollment-key description.

**How to apply:** Keep command arguments separately quoted, test reopening stdin
with synthetic input, and use a simple alphanumeric/hyphen key description.
Return only sanitized node metadata. Revoke or confirm consumption of the
enrollment key after the attempt; log out the dedicated client on failure.

SSH preparation remains non-activating until the operator confirms the receipt
directory and independently obtains the Mac's public host-key fingerprint.

**Why:** Preparing an authentication identity must not accidentally grant a
general shell while the permitted file scope is still unknown. Nested native
agent startup and some short OpenSSH invocations encountered the workspace
process layer's `/proc` cwd restriction, while a separately started foreground
agent and local IPC worked. This is not a blanket SSH-client limitation:
an independently authorized standard host-key scanner can work separately.

**How to apply:** Use standard crypto-library key generation and the native
agent's standard local protocol, constrain the identity lifetime, and verify an
actual local signature. Never disable process hardening to work around the
runtime. A separately launched standard SSH client has also authenticated through
the dedicated agent and completed a bounded receipt-only export; earlier launch
failures are not a blanket prohibition on native SSH. Retain only public metadata
and a source-pinned deny-all draft until
scope approval; do not install that public key, modify the Mac, start a remote
session or claim transport/receipt verification from a local signing test.

Single-file SSH grants must remain tied to the reviewed file object, not just a
reusable path name. A regenerated receipt requires renewed scope rather than
silently inheriting an old key's authorization.

**Why:** The initial permission was for an existing historical receipt whose
metadata was inspected before any contents were collected. A later build can
replace that path with different evidence.

**How to apply:** Bind the forced export to file identity/metadata, a source
address, an exact command and a short server-enforced expiry; sanitize the
exporter's runtime environment. Installation, first read and evidence admission
remain distinct approvals. A bounded key can allow repeated reads until expiry
unless a separate one-use mechanism exists; never describe it as single-use.
An unsigned transport checksum is not receipt-signature verification.

A failed one-attempt read does not renew its approval budget.

**Why:** An authenticated restricted exporter can deny the request without
returning receipt content. That is neither a successful collection nor
permission to make another connection or weaken its checks.

**How to apply:** Claim the attempt before launching SSH and preserve only safe
status metadata on failure. Stop after denial. A generic denial cannot establish
which guard failed or whether the Mac locally opened/read the file; distinguish
that from receiving or retaining its bytes in the collector. Require fresh
approval for a retry, with metadata-only diagnostics separately scoped.

A later metadata diagnostic is a current-state observation, not a reconstruction
of the earlier denied session.

**Why:** The grant can expire or file metadata can change between the attempt and
manual diagnosis. A now-expired rule does not prove expiry caused the earlier
denial, and workspace time does not attest the Mac's clock.

**How to apply:** Report current expiry and recorded attempt time separately,
compare metadata without opening the receipt, and leave historical cause and
unobserved connection addresses unresolved rather than guessing.

OpenSSH authorized-key command escaping is not generic C/JSON escaping.

**Why:** OpenSSH's option parser removes only the backslash before a double
quote; doubling all backslashes changed the exporter's whitespace regex into
a literal-backslash match and denied otherwise valid inputs. A JavaScript test
decoder and metadata diagnostic that collapsed both kinds of escape falsely
agreed with each other.

**How to apply:** Escape double quotes only at the OpenSSH option layer, preserve
backslashes, and exercise the upstream C parser plus the actual shell quoting
layer. Do not treat agreement between an encoder and its own decoder as native
qualification. Correcting local drafts never updates an installed forced
command or renews approval; actual Mac authentication still needs fresh scope.

Renewing access to an already observed receipt preserves its full operator-
confirmed file identity, not only its size and seconds-level modification time.

**Why:** Fresh transport credentials are not permission to adopt a replacement
historical receipt at the same path; an identical-size replacement can preserve
coarse timestamps while changing inode or other pinned metadata.

**How to apply:** Carry the confirmed full metadata stamp into renewed installer
checks before appending a key, and bind new session scopes to the new collector
address plus the independently confirmed original target node.

Cleanup authority is the reviewed public-key identities, not a comment, hostname
or substring occurring inside another key's command.

**Why:** Removing collector access must preserve unrelated entries and their
access controls. Atomic replacement can otherwise silently drop macOS ACLs or
extended attributes, and a cooperative lock cannot exclude every other editor.

**How to apply:** Match actual key fields, keep a protected local recovery copy,
preserve owner/group/mode, and refuse custom access metadata unless it is
explicitly preserved. Detect observed concurrent changes, require key editors
to be quiescent, and distinguish a post-commit error from an untouched file.

Mac-created key files can carry `com.apple.provenance`; do not delete it merely
to pass a cleanup preflight.

**Why:** Blanket attribute rejection can block cleanup, but assuming that native
copy tools preserve protected metadata would weaken the same safety boundary.
Operator-side execution confirmed that a native-copy candidate can retain
provenance through editing and atomic replacement when exact-value checks pass.
Attribute deletion or a non-atomic in-place rewrite is therefore not the default
workaround; this observation does not qualify other attributes or OS versions.

**How to apply:** Allow only explicitly recognized metadata with local exact-value
comparison across the candidate copy, edit and publication. Stop if the native
copy fails to retain it; never print the value. Distinguish content-only recovery
copies from complete metadata backups, and keep unknown attributes fail-closed.

Keep historical receipt inspection separate from retroactive signing.

**Why:** Reproducing HMAC tags with a public demo key establishes neither an
independent signer nor the authenticity of an execution. A package signature or
a newly signed statement cannot retrospectively supply either property.
Operator-local inspection of the previously observed historical Mac receipt
matched every retained tag against the public demo key. This is an observed
authenticity limitation, not evidence that the reported execution never occurred.

**How to apply:** Inspect only explicitly scoped historical bytes. Report public
demo-key matches as such; do not seek secret keys, infer a production key from a
nonmatch, assume absent sidecars, or upgrade HMAC results to asymmetric signature
verification, whole-document authentication or hardware timing qualification.
