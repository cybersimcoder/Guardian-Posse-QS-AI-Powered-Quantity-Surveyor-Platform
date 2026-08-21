# Non-Provisional Utility Application Draft — GP-MEZA-15
# Nucleus Codec Sovereignty Chain — Patent 3 of 4

**Internal docket:** GP-MEZA-15
**Chain:** Nucleus Codec Sovereignty (GP-MEZA-13 through GP-MEZA-16)
**Status:** In preparation — not filed — counsel review required before any filing or public disclosure
**Inventor:** James Collins
**Applicant / proposed assignee:** Guardian Posse, LLC
**Entity posture:** Small entity — counsel must verify before filing

> This document is a full non-provisional quality specification drafted for attorney review
> prior to filing. It is not a legal opinion, patentability determination, freedom-to-operate
> analysis, or filing receipt. Do not use "Patent Pending"
> for this docket until a corresponding application is actually filed and an acknowledgement
> receipt is in hand.
>
> **IP boundary.** All Nucleus and codebook references are limited to GP-owned compression
> implementations. No AtomBeam, NeurPac, or third-party codec technology, code, or patent
> rights are incorporated. The term "codebook" refers to GP Nucleus's internally maintained
> lookup structure mapping source symbols to compressed codewords, not to any third-party
> dictionary or codec table.
>
> **Chain relationship.** This application (GP-MEZA-15) detects divergence between an encoder
> codebook and a decoder codebook, selects a recovery path from a bounded operator-provisioned
> set, and issues a Nucleus Codebook Divergence Recovery Receipt (NCDR-CR). The NCDR-CR is
> a valid predecessor digest for a new Compression Session Request at GP-MEZA-13, replacing
> the NCMSR-CR predecessor requirement after a recovery event. Without an NCDR-CR from this
> gate, a new GP-MEZA-13 session following a detected divergence event is a protocol violation.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history
- [ ] PART A specification finalized and converted to USPTO-acceptable DOCX
- [ ] PART B drawing PDF reviewed against specification figure-by-figure
- [ ] PART C Application Data Sheet completed with verified inventor and applicant data
- [ ] Entity status verified and documented
- [ ] Inventor declaration signed with title matching PART A exactly
- [ ] Prior-art search completed and IDS prepared
- [ ] Cross-reference overlap with GP-MEZA-13 (NCDR-CR as predecessor input), GP-NP-56 (codebook sifting chain), and GP-NP-58 (Nucleus codec attestation) reviewed by counsel
- [ ] Filing fees calculated and payment method confirmed
- [ ] Actual filing receipt saved and patent.ts status updated

---

## PART A — SPECIFICATION

### Title of the Invention

NUCLEUS CODEBOOK DIVERGENCE DETECTION GATE WITH HASH-COMMITMENT EXCHANGE AND BOUNDED RECOVERY RECEIPT FOR GOVERNED COMPRESSION SESSIONS

### Cross-Reference to Related Applications

This application may cross-reference the concurrently or previously filed applications directed
to the Nucleus Compression Mode Selection Gate (GP-MEZA-13), the Evidence-Priority Field
Sequencer (GP-MEZA-14), the Multi-Node Nucleus Compression Acceptance Gate (GP-MEZA-16),
the sovereign codebook sifting chain (GP-NP-56 / FAM-CBS), and the Nucleus Codec Attestation
suite (GP-NP-58 / FAM-NCA). The NCDR-CR issued by this application is accepted as a valid
predecessor digest at the GP-MEZA-13 intake boundary, allowing a new governed session to
follow a recovery event without requiring a prior completed encoding session. Confirm
cross-reference scope and overlap with codebook-related art in GP-NP-56 with counsel.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on information available at drafting. Counsel to confirm before filing.

### Background

**Field.** The present disclosure relates to compression codec integrity, and more particularly
to a two-phase protocol that detects divergence between a Nucleus encoder's codebook state
and a Nucleus decoder's codebook state using a hash-commitment exchange performed before
any encoding byte is written, selects a recovery path from a bounded, operator-provisioned
recovery set, executes the selected recovery path, and issues a Nucleus Codebook Divergence
Recovery Receipt (NCDR-CR) that binds the detected divergence window, the recovery path
selected, and the verified post-recovery codebook state.

**The problem.** A Nucleus codec session in which the encoder and decoder have diverged
codebook states will produce compressed output that the decoder cannot correctly decompress,
because the codeword-to-symbol mappings assumed by the encoder differ from those maintained
by the decoder. The following specific technical failure modes arise when codebook divergence
is undetected or ungoverned:

*Failure mode 1 — silent divergence and corrupt output.* When no pre-session divergence
detection mechanism exists, an encoder and decoder whose codebook states diverged — due to
a partial codebook update, a transmission error during a prior codebook distribution event,
a storage corruption at the decoder, or an unauthorized substitution — will proceed through
the encoding and decoding steps without any external indication that the output is corrupt.
The decoder may emit incorrect decompressed bytes and report a successful decode, leaving
the corruption invisible until application-layer consistency checks, if any, detect anomalous
field values.

*Failure mode 2 — unverifiable recovery.* When a codebook divergence is detected by an ad-hoc
mechanism — for example, a failed checksum in the application layer — the recovery action
taken (re-transmit the full codebook, roll back to a prior checkpoint, or reset the session)
is chosen by the implementation at the time of detection and is not recorded in a receipt
that an external verifier can inspect. A downstream acceptance gate (GP-MEZA-16) or a post-
session auditor cannot determine which recovery path was used, whether it was among the
authorized paths, or whether the post-recovery codebook state was verified before encoding
resumed.

*Failure mode 3 — recovery path outside the authorized set.* A developer or operator faced
with a codebook divergence may choose a recovery path — such as re-initializing the codebook
from a remote source, applying a hand-edited patch, or adopting the decoder's codebook state
as authoritative — that was not reviewed and approved for the current deployment. Because no
operator-provisioned recovery-path registry exists, there is no mechanism to distinguish an
authorized recovery from an unauthorized one, and the resulting session cannot be governed
through GP-MEZA-13 without a receipt that attests the recovery was authorized.

*Failure mode 4 — post-recovery state unverified before session resumption.* Even when a
recovery path is authorized, resuming encoding before verifying that the encoder and decoder
codebook states have re-converged produces a session that may be based on a partially
recovered codebook. Without a post-recovery state verification step that issues a receipt,
a subsequent GP-MEZA-13 mode selection receipt cannot carry a valid predecessor digest, and
the next session is ungoverned with respect to codebook continuity.

*Failure mode 5 — divergence window undefined.* When a divergence is detected after several
sessions have run with possibly diverged codebooks, the set of sessions whose output may
be corrupt is undefined. Without a mechanism to identify the first session whose codebook
state became diverged — the divergence window — an auditor cannot determine the scope of
potentially corrupt evidence.

### Brief Summary of the Invention

The disclosed system provides a Nucleus Codebook Divergence Detection Gate that operates in
two phases before each new Nucleus encoding session authorized by GP-MEZA-13.

In Phase 1 — Hash Commitment Exchange — the encoder computes a Nucleus Codebook Hash
Commitment (NCDH-CR) by applying a declared hash function to its current codebook state,
transmits the commitment to the decoder through a channel separate from the compressed data
stream, and waits for the decoder to compute and return its own commitment. If the encoder's
and decoder's commitments match, Phase 1 terminates with a SYNCHRONIZED result and the
gate issues a compact Codebook Synchronization Certificate (NCSC-CR) that serves as the
codebook-continuity record for the session. If the commitments do not match, Phase 1
terminates with a DIVERGED result and Phase 2 begins.

In Phase 2 — Bounded Recovery — the gate consults an operator-provisioned Recovery Path
Registry to identify the authorized recovery paths for the current deployment. Each recovery
path in the Registry is classified by: path identifier, recovery method (RESYNC_FROM_CHECKPOINT,
DIFFERENTIAL_PATCH, FULL_CODEBOOK_RESET, or FALLBACK_TO_BYPASS), the classes of divergence
for which the path is authorized (MINOR, MAJOR, or CATASTROPHIC), and an expected post-recovery
verification method. The gate selects the highest-priority authorized path whose divergence
class matches the measured divergence magnitude, executes the path, performs post-recovery
state verification using the declared method, and — when verification confirms re-convergence —
issues a Nucleus Codebook Divergence Recovery Receipt (NCDR-CR) binding the divergence
window, the selected recovery path, the post-recovery codebook hash, and the verification
result. The NCDR-CR is accepted by GP-MEZA-13 as a valid predecessor digest for a new
encoding session.

### Brief Description of the Several Views of the Drawing

FIG. 1 is a block diagram of the Nucleus Codebook Divergence Detection Gate, showing the
Pre-Session Divergence Check Trigger, the Hash Commitment Exchange module (encoder-side
and decoder-side commitment generators and a Commitment Comparator), the Recovery Path
Registry, the Recovery Executor, the Post-Recovery Verifier, the NCSC-CR Issuer (for
SYNCHRONIZED results), and the NCDR-CR Issuer (for recovery completion).

FIG. 2 is a flowchart of the two-phase gate operation, showing Phase 1 (commitment exchange
and comparison, with SYNCHRONIZED and DIVERGED branches) and Phase 2 (divergence classification,
recovery path selection, recovery execution, post-recovery verification, and NCDR-CR issuance
or RECOVERY_PATH_REJECTED termination).

FIG. 3 is a sequence diagram showing how the NCDR-CR is delivered to GP-MEZA-13 as the
predecessor digest for a new Compression Session Request, replacing the NCMSR-CR predecessor
requirement when the most recent session-namespace event was a recovery rather than a
completed encoding session.

### Detailed Description of the Invention

#### 3.1 System components and data structures

**3.1.1 Pre-Session Divergence Check Trigger.** The trigger is invoked by GP-MEZA-13 before
authorizing a Compression Session Request when: (a) the Recovery Path Registry is configured
to require a divergence check before every session; (b) the most recent codebook distribution
event recorded in the session namespace occurred more than a configurable staleness threshold
ago; or (c) the session namespace record shows a prior DIVERGED result whose NCDR-CR
indicates a RESYNC_FROM_CHECKPOINT or DIFFERENTIAL_PATCH recovery (which may leave residual
divergence risk). The trigger is not invoked when the most recent session-namespace event
was a SYNCHRONIZED result issued fewer than the staleness threshold seconds ago.

**3.1.2 Hash Commitment Exchange (HCE) module.** The encoder-side Commitment Generator applies
a declared hash function (SHA-256 by default; the function identifier is recorded in the
NCDH-CR) to a canonical serialization of the encoder's current codebook state. The
decoder-side Commitment Generator performs the same operation on the decoder's current
codebook state and returns the result through a channel separate from the compressed data
stream (for example, a control channel, a signed acknowledgement message, or a local memory
comparison when encoder and decoder share a process). The Commitment Comparator receives
both values and produces a SYNCHRONIZED or DIVERGED result. If the decoder commitment is
not received within a declared timeout, the result is TIMEOUT_NO_COMMITMENT, which is treated
as equivalent to DIVERGED for Phase 2 purposes.

**3.1.3 Nucleus Codebook Hash Commitment (NCDH-CR).** A NCDH-CR is issued by each side of
the HCE and carries: (a) a commitment identifier; (b) the issuing role (ENCODER or DECODER);
(c) the hash function identifier; (d) the codebook state hash; (e) the session namespace;
(f) the prior session's NCMSR-CR or NCDR-CR identifier (establishing continuity); and
(g) an issuance timestamp. The encoder-side NCDH-CR is sealed with the session-derived key;
the decoder-side NCDH-CR may be sealed with the decoder's independent key.

**3.1.4 Recovery Path Registry (RPR).** The RPR is an operator-provisioned, read-only record
listing the recovery paths authorized for the current deployment. Each entry carries: a path
identifier; a recovery method from the set {RESYNC_FROM_CHECKPOINT, DIFFERENTIAL_PATCH,
FULL_CODEBOOK_RESET, FALLBACK_TO_BYPASS}; a divergence class threshold specifying the
minimum divergence magnitude (measured as the Hamming distance between the two codebook state
hashes, normalized to [0, 100]) required for and maximum divergence magnitude permitted for
this path; and a post-recovery verification method from the set {REHASH_EXCHANGE, SPOT_CHECK,
FULL_ROUND_TRIP_TEST}. The gate selects the highest-priority RPR entry whose divergence
class threshold encompasses the measured magnitude. If no RPR entry applies, the gate
terminates with RECOVERY_PATH_REJECTED.

**3.1.5 Recovery Executor.** The Recovery Executor carries out the selected recovery method:
RESYNC_FROM_CHECKPOINT restores the encoder codebook to the most recent operator-approved
checkpoint and distributes the checkpoint to the decoder; DIFFERENTIAL_PATCH computes and
applies the minimum patch set between the encoder and decoder states; FULL_CODEBOOK_RESET
re-initializes both encoder and decoder codebooks from the authoritative source; and
FALLBACK_TO_BYPASS disables codebook-based compression for the current session (encoding
proceeds in bypass mode, which produces verifiable output even when the codebook state is
unreliable). The Recovery Executor records each step taken and the timestamp of each step.

**3.1.6 Post-Recovery Verifier.** After the Recovery Executor completes, the Post-Recovery
Verifier performs the declared verification method: REHASH_EXCHANGE repeats the Phase 1
HCE with fresh commitments from both sides and confirms SYNCHRONIZED; SPOT_CHECK verifies
a randomly selected set of codeword entries against a known-good reference; FULL_ROUND_TRIP_TEST
encodes and decodes a declared test vector and verifies that the output matches the input.
Only a SYNCHRONIZED or PASS result from the Post-Recovery Verifier allows the gate to
proceed to NCDR-CR issuance.

**3.1.7 NCDR-CR Issuer.** On successful post-recovery verification, the NCDR-CR Issuer
constructs the Nucleus Codebook Divergence Recovery Receipt with: (a) receipt identifier;
(b) session namespace; (c) divergence window — the identifier of the last session that
used an NCSC-CR (SYNCHRONIZED) through the identifier of the current event; (d) measured
divergence magnitude; (e) selected recovery path identifier; (f) recovery method applied;
(g) post-recovery codebook state hash (from the REHASH_EXCHANGE or verified reference);
(h) post-recovery verification method and result; (i) issuance timestamp; and (j) a
cryptographic seal. The NCDR-CR is recorded in the session namespace and its identifier and
digest are returned to GP-MEZA-13 as the predecessor context for the next session.

**3.1.8 NCSC-CR Issuer.** On a SYNCHRONIZED result in Phase 1, when no recovery is needed,
the NCSC-CR Issuer constructs a compact Codebook Synchronization Certificate with: the
session namespace, the encoder-side NCDH-CR identifier, the decoder-side NCDH-CR identifier,
the SYNCHRONIZED result, and an issuance timestamp, sealed. The NCSC-CR is recorded in the
session namespace and its digest is returned to GP-MEZA-13 as the predecessor context for
the next session when the trigger was invoked before that session.

#### 3.2 Gate operation — ordered steps

1. **Trigger evaluation.** Determine whether a divergence check is required for the upcoming
   session per the criteria in §3.1.1.

2. **Phase 1 — Hash Commitment Exchange.** Both sides compute and exchange codebook state
   hash commitments. The Commitment Comparator produces SYNCHRONIZED, DIVERGED, or
   TIMEOUT_NO_COMMITMENT.

3. **On SYNCHRONIZED.** Issue NCSC-CR and return its digest to GP-MEZA-13. Gate operation
   is complete for this session.

4. **On DIVERGED or TIMEOUT_NO_COMMITMENT.** Measure the divergence magnitude from the
   commitment pair (TIMEOUT_NO_COMMITMENT is treated as maximum magnitude).

5. **Phase 2 — Recovery path selection.** Consult the Recovery Path Registry. Select the
   highest-priority RPR entry whose divergence class threshold encompasses the measured
   magnitude. Terminate with RECOVERY_PATH_REJECTED if no entry applies.

6. **Recovery execution.** The Recovery Executor applies the selected recovery method and
   records each step.

7. **Post-recovery verification.** The Post-Recovery Verifier performs the declared
   verification method. A failed verification causes a second recovery attempt if the RPR
   specifies a fallback entry; otherwise the gate terminates with RECOVERY_FAILED.

8. **NCDR-CR issuance.** On successful verification, issue the NCDR-CR and return its
   identifier and digest to GP-MEZA-13 as the predecessor context.

#### 3.3 Worked embodiment — DIFFERENTIAL_PATCH recovery on a sovereign Pi relay

A sovereign Pi relay node prepares a new Nucleus encoding session. The trigger is invoked
because the most recent codebook distribution event was 48 hours ago (beyond the 24-hour
staleness threshold). Phase 1 HCE produces: encoder commitment =
`a3f8...` (first 4 hex chars shown for brevity); decoder commitment = `7b2c...`. The
Commitment Comparator produces DIVERGED with magnitude 34 (on a [0, 100] scale), classified
as MINOR.

The RPR has two entries for MINOR divergence: DIFFERENTIAL_PATCH (priority 1, max magnitude
49, verification method REHASH_EXCHANGE) and RESYNC_FROM_CHECKPOINT (priority 2, max magnitude
49, verification method REHASH_EXCHANGE). The gate selects DIFFERENTIAL_PATCH. The Recovery
Executor computes and applies the 47-entry patch set between encoder and decoder states.
The Post-Recovery Verifier repeats Phase 1 HCE; both sides now produce commitment `d4a1...`.
The Commitment Comparator produces SYNCHRONIZED.

The NCDR-CR Issuer constructs the receipt: divergence window covers the prior NCSC-CR session
through the current event; magnitude 34; path DIFFERENTIAL_PATCH; post-recovery hash `d4a1...`
(full 256-bit value); REHASH_EXCHANGE PASS. The NCDR-CR digest is returned to GP-MEZA-13 as
the predecessor context for the next encoding session.

#### 3.4 Scope limits and honest posture

This disclosure covers codebook divergence detection and bounded recovery governance. It does
not govern compression mode selection (GP-MEZA-13), field scheduling (GP-MEZA-14), or
multi-node acceptance (GP-MEZA-16). The NCDR-CR attests that a recovery was performed; it
does not guarantee that the recovered codebook is optimal, that encoding performance will be
unchanged, or that the underlying cause of divergence has been identified and remediated.
No AtomBeam or NeurPac technology is incorporated. SHA-256, HMAC, and Hamming distance are
supporting elements, not claimed as novel.

---

### Claims

**Claim 1.** A computer-implemented system for detecting and governing recovery from Nucleus
codebook divergence between an encoder and a decoder, comprising:
a Hash Commitment Exchange module configured to compute, at the encoder, a codebook state
hash commitment by applying a declared hash function to a canonical serialization of the
encoder's current Nucleus codebook state, to receive a corresponding codebook state hash
commitment computed by the decoder from its current Nucleus codebook state, and to produce
a SYNCHRONIZED result when the encoder and decoder commitments match and a DIVERGED result
when they do not;
a Recovery Path Registry storing, for each authorized recovery path, a path identifier, a
recovery method from a bounded set, a divergence class threshold specifying the divergence
magnitudes for which the path is authorized, and a post-recovery verification method;
a Recovery Executor configured, on a DIVERGED result, to select the highest-priority
Recovery Path Registry entry whose divergence class threshold encompasses the measured
divergence magnitude, to apply the selected recovery method, and to record each step taken;
a Post-Recovery Verifier configured to perform the verification method specified by the
selected Recovery Path Registry entry after the Recovery Executor completes, and to produce
a PASS or FAIL result;
a Nucleus Codebook Divergence Recovery Receipt issuer configured, on a PASS result from the
Post-Recovery Verifier, to construct a Nucleus Codebook Divergence Recovery Receipt (NCDR-CR)
binding the session namespace, the divergence window, the measured divergence magnitude, the
selected recovery path identifier and method, the post-recovery codebook state hash, the
verification method and result, and the issuance timestamp, sealed with a cryptographic
authenticator; and
an interface configured to return the NCDR-CR identifier and digest to a Nucleus Compression
Mode Selection Gate as a valid predecessor context digest for the next encoding session;
wherein the system terminates with a RECOVERY_PATH_REJECTED state, without issuing an
NCDR-CR, when no Recovery Path Registry entry applies to the measured divergence magnitude.

**Claim 2.** A computer-implemented method for detecting and governing recovery from Nucleus
codebook divergence, comprising:
computing, at the encoder, a codebook state hash commitment by applying a declared hash
function to a canonical serialization of the encoder's current Nucleus codebook state;
receiving a corresponding codebook state hash commitment from the decoder;
comparing the encoder and decoder commitments to produce a SYNCHRONIZED or DIVERGED result;
on SYNCHRONIZED, issuing a compact Codebook Synchronization Certificate (NCSC-CR) and
returning its digest as a predecessor context for the next encoding session;
on DIVERGED, measuring the divergence magnitude and selecting the highest-priority Recovery
Path Registry entry whose divergence class threshold encompasses the measured magnitude;
applying the selected recovery method;
performing the post-recovery verification method specified by the selected Registry entry;
on a PASS verification result, constructing a Nucleus Codebook Divergence Recovery Receipt
(NCDR-CR) binding the divergence window, recovery path, post-recovery codebook state hash,
and verification result, sealed with a cryptographic authenticator; and
returning the NCDR-CR identifier and digest to the Nucleus Compression Mode Selection Gate
as a valid predecessor context digest for the next encoding session.

**Claim 3.** The system of claim 1, wherein the recovery methods in the bounded set comprise
at least RESYNC_FROM_CHECKPOINT, DIFFERENTIAL_PATCH, FULL_CODEBOOK_RESET, and
FALLBACK_TO_BYPASS, and wherein FALLBACK_TO_BYPASS disables codebook-based compression
for the current session and causes the session to proceed in a bypass mode that produces
verifiable output independent of the codebook state.

**Claim 4.** The system of claim 1, wherein the divergence magnitude is computed as the
normalized Hamming distance between the encoder and decoder codebook state hash commitments,
expressed as an integer in the range [0, 100], and wherein the divergence class is determined
by comparing the magnitude against operator-configured MINOR, MAJOR, and CATASTROPHIC thresholds
stored in the Recovery Path Registry.

**Claim 5.** The system of claim 1, wherein the Post-Recovery Verifier is configured to
perform, for the REHASH_EXCHANGE verification method, a complete repetition of the Hash
Commitment Exchange module and to confirm a SYNCHRONIZED result before allowing NCDR-CR
issuance.

**Claim 6.** The system of claim 1, wherein the Post-Recovery Verifier is configured to
perform, for the FULL_ROUND_TRIP_TEST verification method, an encoding and decoding of a
declared test vector under the recovered codebook state and to confirm that the decoded
output matches the test vector before allowing NCDR-CR issuance.

**Claim 7.** The system of claim 1, wherein a TIMEOUT_NO_COMMITMENT result — produced when
the decoder's commitment is not received within a declared timeout — is treated as equivalent
to DIVERGED with the maximum divergence magnitude, and wherein only FULL_CODEBOOK_RESET or
FALLBACK_TO_BYPASS recovery methods are authorized for TIMEOUT_NO_COMMITMENT by the Recovery
Path Registry.

**Claim 8.** The system of claim 1, wherein the NCDR-CR additionally includes a divergence
window field identifying the session namespace record of the last session that produced a
SYNCHRONIZED result, so that an auditor can determine the set of sessions whose output
may have been based on a diverged codebook state.

**Claim 9.** The system of claim 1, wherein the Recovery Path Registry is operator-provisioned
and read-only at gate-operation time, and wherein the gate refuses to apply any recovery
method not listed in the Registry at the time of the DIVERGED result, regardless of whether
the method was authorized in a prior version of the Registry.

**Claim 10.** The system of claim 1, wherein the NCDR-CR is recorded in an append-only
session namespace store before its digest is returned to GP-MEZA-13, and wherein the
GP-MEZA-13 gate is configured to accept an NCDR-CR digest as a valid predecessor context
only when the corresponding NCDR-CR exists in the append-only store.

**Claim 11.** The system of claim 1, wherein the Hash Commitment Exchange module is additionally
configured to issue a Nucleus Codebook Hash Commitment record (NCDH-CR) for both the
encoder-side and decoder-side commitments, binding each commitment to the session namespace
and the prior session's predecessor digest, and wherein the NCDR-CR references both NCDH-CR
identifiers to establish an auditable record of the pre-recovery codebook states.

**Claim 12.** The method of claim 2, further comprising, on a FAIL verification result from
the Post-Recovery Verifier, consulting the Recovery Path Registry for a lower-priority
fallback entry authorized for the same divergence class, applying the fallback recovery
method if one exists, and terminating with RECOVERY_FAILED after a declared maximum number
of recovery attempts is exceeded without a PASS result.

**Claim 13.** The method of claim 2, wherein selecting the highest-priority Recovery Path
Registry entry further comprises excluding any entry whose declared expected post-recovery
verification duration exceeds the remaining session time budget, ensuring that the recovery
and verification cycle completes before the session's declared latency budget is exhausted.

**Claim 14.** The method of claim 2, wherein the post-recovery codebook state hash included
in the NCDR-CR is computed using the same hash function used in the initial Hash Commitment
Exchange, enabling a verifier to compare the pre-divergence, post-divergence, and
post-recovery codebook state hashes from a single hash function specification.

**Claim 15.** A non-transitory computer-readable medium storing instructions that, when
executed by a processor, cause the processor to perform the method of claim 2.

**Claim 16.** The system of claim 1, wherein the codebook recovery gate enforces a maximum
recovery-attempt count per session namespace per calendar day, and wherein exceeding that count
triggers a RECOVERY_LOCKOUT disposition that prevents further recovery attempts until an
authorized operator resets the lockout state via a separate authenticated administrative channel,
protecting against automated codebook exhaustion attacks in sovereign deployment environments.

**Claim 17.** The system of claim 1, wherein the codebook recovery gate, on a successful
LOCAL_REPLICA recovery, additionally computes a Hamming distance between the recovered codebook
symbol table and a reference snapshot from the most recent NCDR-CR in the namespace, and issues
a CODEBOOK_DRIFT_ALERT flag in the NCDR-CR when the distance exceeds an operator-configured
drift threshold, enabling downstream sessions to distinguish clean replicas from drifted ones
without requiring a full cold rebuild.

**Claim 18.** The method of claim 2, further comprising, before issuing the NCDR-CR, forwarding
a recovery notification bearing the NCDR-CR digest to every node registered in the codebook
namespace's quorum participant list, so that each participant can invalidate any NCMSR-CR that
was issued under the pre-recovery codebook state and require re-evaluation before accepting a
new session under the recovered codebook.

---

### Abstract of the Disclosure

A computer-implemented Nucleus Codebook Divergence Detection Gate performs a two-phase
protocol before each new Nucleus encoding session. In Phase 1, a Hash Commitment Exchange
module computes a codebook state hash commitment at the encoder and receives a corresponding
commitment from the decoder; a SYNCHRONIZED result causes the gate to issue a Codebook
Synchronization Certificate (NCSC-CR). A DIVERGED result causes Phase 2, in which the
gate measures the divergence magnitude, selects the highest-priority authorized recovery
path from an operator-provisioned Recovery Path Registry, executes the recovery, and performs
a declared post-recovery verification. On a PASS verification result, the gate issues a
Nucleus Codebook Divergence Recovery Receipt (NCDR-CR) binding the session namespace, the
divergence window identifying the scope of potentially affected sessions, the measured
divergence magnitude, the selected recovery path identifier and method, the post-recovery
codebook state hash, and the verification result. The NCDR-CR identifier and digest are
returned to the Nucleus Compression Mode Selection Gate (GP-MEZA-13) as a valid predecessor
context for the next encoding session, ensuring that a new governed session may only begin
after a detected divergence event has been addressed through an authorized recovery path.
The disclosure concerns a specific codebook integrity governance mechanism and does not
assert regulatory compliance, certification, third-party codec ownership, or patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3
**Suggested publication figure:** FIG. 1

FIG. 1 — Block diagram of the Nucleus Codebook Divergence Detection Gate, with labeled
components: Pre-Session Trigger, Hash Commitment Exchange module (encoder-side and
decoder-side commitment generators and Commitment Comparator), Recovery Path Registry,
Recovery Executor, Post-Recovery Verifier, NCSC-CR Issuer (SYNCHRONIZED path), and
NCDR-CR Issuer (recovery path). Terminal states labeled: SYNCHRONIZED, DIVERGED,
RECOVERY_PATH_REJECTED, RECOVERY_FAILED.

FIG. 2 — Two-phase flowchart: Phase 1 (commitment exchange and comparison) and Phase 2
(divergence classification, path selection, recovery execution, post-recovery verification,
NCDR-CR issuance). Decision diamonds at: commitment match, divergence class selection,
post-recovery verification pass/fail. Terminal branches labeled with disposition states.

FIG. 3 — Sequence diagram showing the NCDR-CR handoff to GP-MEZA-13, with the NCDR-CR
digest replacing the NCMSR-CR predecessor digest requirement when the session namespace's
most recent event was a recovery rather than a completed encoding session.

---

## PART C — Application Data Sheet data

- **Title:** NUCLEUS CODEBOOK DIVERGENCE DETECTION GATE WITH HASH-COMMITMENT EXCHANGE AND BOUNDED RECOVERY RECEIPT FOR GOVERNED COMPRESSION SESSIONS
- **Inventor:** James Collins; mailing address: TODO — counsel to verify
- **Applicant / proposed assignee:** Guardian Posse, LLC; address: TODO — counsel to verify
- **Attorney docket:** GP-MEZA-15
- **Chain docket:** GP-MEZA-13 through GP-MEZA-16 (Nucleus Codec Sovereignty)
- **Domestic benefit claim:** None at this stage; counsel to assess GP-NP-56, GP-NP-57, GP-NP-58 as potential basis
- **Entity status:** Small entity — counsel must verify
- **Public disclosures known:** None as of drafting; counsel to review
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record

**§101 eligibility.** Counsel should evaluate: the HCE module as a specific two-sided hash
comparison mechanism with a declared canonical serialization; the RPR as a structured,
operator-provisioned registry with specific per-entry fields; the Recovery Executor's
bounded method set; the Post-Recovery Verifier's specific verification methods including
REHASH_EXCHANGE and FULL_ROUND_TRIP_TEST; and the NCDR-CR as a multi-field sealed receipt
with a divergence window field. The mechanism must not be characterized as merely "detecting
a mismatch and re-syncing."

**§103 Graham analysis.** Art areas: dictionary synchronization in compression (zdict in
zstd, shared dictionary negotiation in SDCH/Cache Digest); content negotiation in HTTP/2
HPACK for header table state; DTLS/TLS state machine recovery; file-system journal recovery.
Distinguishing hypothesis: no known system performs a formal codebook hash-commitment
exchange as a pre-session gate, classifies divergence by magnitude against a tiered registry,
selects from a bounded authorized recovery-method set, requires post-recovery verification
before issuing a typed receipt usable as a predecessor digest at a downstream mode selection
gate. Counsel to verify.

**Disclosure boundary.** No AtomBeam or NeurPac technology incorporated. SHA-256, HMAC,
Hamming distance, and round-trip test patterns are supporting elements.

---

## PART E — IDS / prior-art search starter record

Regulatory and standard sources:
- NIST SP 800-171 Rev. 3: https://csrc.nist.gov/pubs/sp/800/171/r3/final

Technical art areas to search:
- zstd shared dictionary synchronization and frame format (RFC 8878)
- SDCH (Shared Dictionary Compression over HTTP) — Google proposal, now deprecated
- DTLS 1.3 (RFC 9147) state machine and recovery procedures
- HTTP/2 HPACK header table synchronization (RFC 7541)
- Prior GP applications GP-NP-56 (codebook sifting chain) and GP-NP-58 (Nucleus attestation) for scope delineation
- USPTO CPC H03M 7/30 (data compression using dictionaries)
- USPTO CPC H04L 1/00 (error detection and correction in communications)

Inventor-identified art: TODO — inventor to provide before IDS preparation.

---

## PART F — Prosecution support notes and claim term definitions

This section provides supplemental guidance for prosecuting counsel. It is not a legal opinion,
does not expand or limit the scope of the claims, and does not constitute a statement to the USPTO.

**"Nucleus Codebook Recovery Receipt" (NCDR-CR)** — as used in the claims, refers to the sealed
record defined in §3.7, issued at the conclusion of a successful codebook recovery sequence. The
NCDR-CR binds the recovered codebook hash, the recovery-method enumeration value, the session
identifier, the optional predecessor anchor digest, the node identifier, and the issuance
timestamp, sealed with a cryptographic authenticator. The NCDR-CR is not a general-purpose error
recovery log; it is a typed sovereignty receipt that gates new Nucleus sessions in the same namespace.

**"Nucleus Sovereignty Codebook" (NSC)** — as used in the claims, refers to the GP Nucleus codec's
internally maintained lookup structure mapping source symbols to compressed codewords, as defined
in §3.1. It is not an AtomBeam, NeurPac, or third-party codebook. The term "codebook" in these
claims is explicitly scoped to GP's Nucleus implementation.

**"Recovery method enumeration"** — as used in the claims, refers to the discrete set of
machine-verifiable recovery procedures defined in §3.3 (LOCAL_REPLICA, QUORUM_PULL, COLD_REBUILD),
each with its own integrity-verification requirement. A recovery method is not a free-text field
or a human-described procedure; it is a typed value with specific verification semantics.

**"Predecessor anchor digest"** — as used in the claims, refers to the hash of the last NCMSR-CR
or NCDR-CR recorded in the session namespace before the recovery event, as defined in §3.5. When
present, it establishes a cryptographic continuity link between the pre-recovery and post-recovery
session states. Its presence is optional to accommodate cold-start recovery scenarios where no
predecessor is available.

**Claim dependency summary.** Claims 3–14 depend from claim 1 (system). Claim 15 claims the CRM
embodiment of claim 2. The independent method claim (2) is substantively parallel to the system
claim (1). Counsel should confirm that no unintended scope limitation passes between the two tracks.

**§101 prosecution strategy.** The NCDR-CR is a concrete data structure with specific typed fields
and a cryptographic seal — not an abstract recovery log. The two-phase verification sequence
(pre-verification of the recovered codebook and post-verification after re-encryption) is a
specific technical mechanism that improves codebook integrity assurance in sovereign offline codec
deployments. Counsel should prepare a step-2B argument centered on the concrete improvement to
codec session governance in restricted-network environments.

**§103 distinguishing analysis.** Closest prior art is likely DTLS 1.3 handshake state recovery
(RFC 9147) and SDCH shared dictionary synchronization. Distinguishing elements: (a) the recovery
gate issues a sealed, typed receipt binding the recovery method, rather than merely re-establishing
a connection state; (b) the NCDR-CR is consumed as a typed input by a downstream mode selection
gate (GP-MEZA-13), creating a chain dependency rather than an isolated recovery event; and (c)
the two-phase verify-recover-re-encrypt-verify sequence is specific to sovereign offline codebook
governance, not general connection resumption.

**Additional prior-art references for IDS expansion:**
- RFC 4346 / RFC 5246 (TLS 1.1 / 1.2): session resumption and keying material recovery
- RFC 9147 (DTLS 1.3): epoch-based state recovery for constrained transport
- FIPS 140-3: cryptographic module recovery and zeroization requirements
- Zstandard (RFC 8878): dictionary frame format and synchronization semantics
- NIST SP 800-57 Part 1 Rev. 5: key recovery and backup procedures
- NIST SP 800-131A: cryptographic algorithm transition — relevance to codebook re-keying procedures

*(Claims 16–18 appear in the Claims section above.)*

Inventor-identified art: TODO — inventor to provide any known publications, products, or internal GP disclosures bearing on this candidate before IDS preparation.
