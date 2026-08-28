---
name: GP-MEZA immutable evidence boundary
description: Defines the separation between patent materials and the tooling used to verify their engineering evidence.
---

Treat GP-MEZA patent packets, specifications, drawings, and portfolio records as immutable
evidence inputs when building portfolio verification tooling. Tooling may hash, inspect,
classify, test, and package those inputs, but must not repair or rewrite them.

**Why:** The intended work is to establish what the repository's tooling demonstrates for the
candidate mechanisms, not to edit patent disclosures until they fit a validator. Rewriting the
inputs would make the validator partly self-fulfilling and weaken the evidentiary boundary.

**How to apply:** Put reports and bundles outside `patent-filing/`, fail closed on mismatches,
classify legacy paths explicitly, and distinguish material integrity from executable
demonstration and from legal conclusions such as patentability or filing status.

For candidate-specific executable demonstrations, keep each candidate's decision gate
separate from generic registries and receipt chains. Scheduler admission/provenance may
produce typed context for a later state gate, but it must not itself authorize a persistent
write. Persistent transitions require an atomic predecessor comparison plus authority,
write-class, policy-epoch, and replay checks.

**Why:** Existing dashboards, simulated dispatch, and generic CRTA receipts can prove useful
context without proving either the scheduler admission mechanism or an authorized atomic
state transition. Combining them would overstate the evidence.

**How to apply:** Exercise shared gate logic from tests and live tools, bind deterministic
proof records to hashes, and label host-process runs as simulator evidence rather than
MCU timing, WCET, certification, compliance, or patentability evidence.

Candidate-bound proofs must bind to the exact immutable disclosure bytes plus a mechanism
revision, not merely to restated acceptance criteria. If replay or terminal identifiers are
kept in a bounded process-local harness, use fixed-memory fail-closed reservation state so
payload eviction cannot silently reauthorize an old identifier, and explicitly declare that
the state does not survive restart.

**Why:** Bounded FIFO payload retention can otherwise forget consumed or revoked identities,
while an unbounded tombstone set creates a memory-exhaustion path. A fixed-memory reservation
filter may reject a fresh identifier on collision, but it must never permit a known identifier
to become reusable during that process lifetime.

**How to apply:** Treat durable restart-surviving authorization as a separate production
capability requiring atomic persistent state. Do not imply it from a process-local proof harness.

For linked candidate proofs, a syntactically valid receipt hash is not evidence of an
upstream run. Downstream proofs may consume only an accepted upstream receipt resolved by
the same verifier, and archived evidence must be copied as an immutable snapshot rather
than retaining references to a live bounded log.

**Why:** Caller-supplied hashes can fabricate an otherwise internally consistent downstream
chain, while a live-array reference lets later appends or eviction silently change the
historical bundle that was originally issued.

**How to apply:** Re-hash disclosure bytes at live execution time, fail closed on drift,
resolve upstream receipts from the verified run registry, require exact docket and chain
matches, and snapshot bundle heads, counts, events, and claims when the run is archived.

For graph-to-outcome proofs, scope must come from the verified upstream evidence context,
not from agreement between two caller-controlled fields. Path-state labels also carry
specific semantics: absent origin or terminal nodes break the path, while
`INTERMEDIATE_MISSING` is reserved for absent interior/mechanism nodes. A process-local
ledger is append-oriented only if successive operations share one bounded chain (or
explicitly link to its prior head); separate one-event bundles do not establish operation
history.

**Why:** Caller-supplied scope can make an internally consistent record misleading, broad
missing-node labels erase the distinction between a broken boundary and an absent
mechanism, and isolated receipts cannot prove ordering across operations.

**How to apply:** Derive scope only after verifying the retained upstream bundle and graph,
give boundary failures precedence when classifying mixed path defects, and publish each
operation's own final receipt when exporting snapshots from a cumulative bounded log.

An unsigned offline fixture can establish only independently recomputed structural
consistency. It cannot establish origin, signer identity, or malicious-tamper resistance
when every anchor travels inside the same fixture and process-local HMAC keys are absent.

**Why:** Unkeyed hashes detect accidental or partial alteration, but an attacker can rewrite
the evidence and all colocated hashes. Calling that authenticated evidence would overstate
the trust boundary before detached signing is implemented.

**How to apply:** Label unsigned verification as structural, expose provenance and HMAC
limitations in machine-readable output, validate graph paths against retained evidence
rather than only re-hashing them, and treat all fixture-provided file paths as hostile:
confine real paths to an explicit root and hash only bounded regular files.