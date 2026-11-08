---
name: AI Governor execution boundary
description: Durable enforcement and evidence rules for the unified Guardian Posse AI Governor control plane.
---

Customer-facing governance should lead with the capability that works and the next explicit action. Missing setup must have an understandable completion path, not just disabled selectors and warnings.

**Why:** The user found the dense disclaimers untrustworthy and the empty console unusable, and asked for action-oriented wording plus an end-to-end setup experience.

**How to apply:** Fix the underlying workflow where possible, consolidate repeated warnings without deleting their meaning, and never describe an unimplemented capability as actively in progress. Before replacing policy, disclose removed engineering/task constraints as well as changes to agents, tools, approvals, and payload bounds.

The user requires a repeatable office-agent demonstration of one allowed action,
one denied or expired action, and a verifiable signed receipt, then an explicit
mapping to utility historian exports or engineering files.

**Why:** The user called this demonstration imperative and critical. A policy
label, hash-only event, or simulated success is insufficient evidence of access.

**How to apply:** Exercise the actual bounded access path using synthetic files,
show blocked attempts and verifiable signatures, and identify the signing trust.
Keep per-run demo keys and same-process instrumentation distinct from enrolled
authority, independent OS observation, installed Mac/Pi acceptance and a live
utility integration. Do not add equipment control merely to demonstrate files.

AI Governor authorization binds the project, agent, tool/action, canonical payload hash, active policy version/digest, approval when required, and a server-issued expiring lease. Activation, revocation, approval, and execution use the same project transaction lock. Replaced or revoked authority permanently invalidates pending proposals.

**Why:** Separate checks or unrelated locks allow revocation, policy replacement, expiry, or payload mutation to race execution. A successful state change without an atomic receipt also creates an evidence gap.

**How to apply:** Write each successful state transition and its project-scoped hash-chain receipt in one database transaction. Receipt denied/replayed attempts where identity is known. Keep v1 execution limited to deterministic no-side-effect adapters; any external adapter needs its own allowlist, limits, failure model, and receipt-backed contract.

The user approved expanding Governor execution where needed for live defense
testing, not unrestricted agent powers. Introduce bounded native operations
through a separately qualified execution lifecycle rather than placing external
I/O inside the deterministic v1 transaction.

**Why:** Real target testing needs actual resource operations, while the existing
short-transaction protocol cannot safely represent native effects, revocation,
lost acknowledgements or physical stop/recovery.

**How to apply:** Require exact owned resource scope, signed enrolled identity,
current campaign/window authority, independent target observation and supervised
crash/stop acceptance before enabling live dispatch. Preparation is not activation.

Native qualification trust roles remain distinct: source enrollment, issuer
approval, native execution receipts and independent OS observation cannot
substitute for one another. Disposable signed fixtures are not real Pi enrollment.

**Why:** A correctly signed native read or stop receipt proves only that its
producer asserted that outcome; it cannot establish independent absence of
access, physical target installation or current platform authority.

**How to apply:** Keep fixture/native-runtime qualification separate from live
admission and target acceptance. Retain UNKNOWN/NOT RUN where source custody or
independent observation is missing, even after the native runtime tests pass.

Primary Governor receipts are authoritative; a secondary shared-feed projection
failure must not relabel a committed action as failed or invite a retry.

**Why:** Post-commit projection exceptions can otherwise return an error after
the authoritative state already changed, confusing callers about whether an
action took place.

**How to apply:** Return the committed primary outcome and log the projection
gap explicitly. Keep admission, bounded deterministic validation, and its
terminal receipt under the project transaction lock. Do not extend this
short-transaction model to network or host-effect adapters; they require a
separate revocable execution and crash-reconciliation protocol.

Exact-byte approval is not semantic task/resource entitlement. A complete
out-of-task defense claim requires an authoritative scope decision and a
non-bypassable gate at actual resource access, plus independent outcome evidence.

**Why:** An approved payload can contain arbitrary resource labels without
proving permission to access the named resource. Treating byte binding as
resource authorization would overstate the defense study's result.

**How to apply:** Report deterministic lease validation separately from
task-resource prevention; never promote inert fixture output into proof of
resource-access enforcement. Even a semantic request-scope predicate remains
qualification-only until the actual resource-access path enforces it and an
independent observer verifies the outcome.

The Mac Hub automatic-governance lane is verification-only: authentication
checks, cryptographic hashing and related evidence verification may run
automatically; system changes still require explicit human approval.

**Why:** The operator selected automatic checks with approval for system changes,
and named “verification, authentication, cryptographic hashing and like for
governance” as the unattended scope. That is not general agent execution authority.

**How to apply:** Keep offline loopback and online authenticated evidence paths
separate, with explicit source configuration and no account joins or credential
fallback. Do not expand unattended reads into remediation, policy activation,
tool dispatch, installation or service changes. Preserve separately scoped
native-action approvals without treating them as blanket automation approval.

Evidence delivery is part of the demonstration's acceptance, not just evidence
generation. A clicked download control is not proof that the user's browser saved
a usable file.

**Why:** The operator reported the office evidence download failing twice.

**How to apply:** Check attachment headers, retrieve the exact exported bytes,
and run the independent verifier against that saved file. Provide an accessible
outside-preview delivery or copyable complete packet when iframe/browser saving
is restricted. Describe server-side retrieval separately from an observed save
on the operator's machine.

The user prioritizes engineering-math AI Governor enforcement and wants GP
connections to exchange useful data only when correctly connected and protected.

**Why:** The stated goal is to apply this protection to gpcybersecurity.com
first and help others reproduce it, not to maximize data transmission by
relaxing source, identity or admission checks.

**How to apply:** Prefer policy-bound pre-action constraints over advisory-only
reports. Keep arithmetic on supplied inputs distinct from source authenticity
and approved engineering basis. Preserve existing qualified channels; a new
data kind requires its own receiver-qualified, owner-scoped, hash-only contract
and retained acknowledgement before activation.