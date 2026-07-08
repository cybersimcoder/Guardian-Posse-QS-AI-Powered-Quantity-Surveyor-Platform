# Non-Provisional Utility Application Packet — #45 External Head-Anchor Checkpoint for Tail-Truncation Detection in a Hash-Chained Log

> Source disclosure: `inventions/45-ahac-audit-head-anchor-checkpoint.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `45-ahac-audit-head-anchor-checkpoint-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING TAIL TRUNCATION OF A HASH-CHAINED APPEND-ONLY LOG USING AN EXTERNALLY STORED HEAD CHECKPOINT

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications for the underlying
hash-chained audit stream; claims the specific external checkpoint-and-compare mechanism
described herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to integrity verification of hash-chained
append-only logs, specifically detection of removal of the most recently written records
(tail truncation), a class of tampering the chain's own internal linkage cannot detect.

**Problem.** A hash chain in which each record binds a message authentication code of the
record before it detects deletion, reorder, or splice of records in the interior of the chain:
altering or removing an interior record breaks the link to every subsequent record. However,
if the most recent k records are deleted entirely, the remaining prefix still forms a
completely valid, unbroken chain — nothing internal to the chain records how many records
there used to be. This gap is well known in append-only log designs and remained
unimplemented for the hash-chained audit stream underlying this disclosure.

### Brief Summary of the Invention
An external head-anchor checkpoint system periodically records, to a storage medium separate
from the chain's own storage, a snapshot comprising the chain's current record count and the
message authentication code of its most recent record. A pure comparison function later
classifies the live chain's state against the most recent such checkpoint into one of three
outcomes: tail-truncated (the live record count is now lower than the checkpointed count),
rewritten (the live record count is not lower, but the checkpointed head code is no longer
present among the live records' codes), or intact (neither condition holds). Three formal
properties are proved characterizing each outcome exactly.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: chain state reader → checkpoint writer (append-only external
store) ⇄ checkpoint reader → comparison module → {tail-truncated, rewritten, intact, no-anchor}.

**FIG. 2** is a decision table over (count comparison, head-code membership) mapping each
combination to its classified outcome, illustrating the mutual exclusivity and joint
exhaustiveness of the three fault/no-fault outcomes.

### Detailed Description of the Invention

**Checkpoint record.** A checkpoint comprises a chain (stream) identifier, the identifier and
message authentication code of the chain's current head record, the current record count, and
a timestamp. Checkpoints are appended to a store whose write path is separate from the chain's
own storage medium.

**Comparison function (pure, no I/O).** Given the most recent checkpoint for a stream and the
chain's current live state (current record count and the set of message authentication codes
present in the live chain):

    tail-truncated  if  liveCount < checkpoint.count
    rewritten       if  liveCount ≥ checkpoint.count  AND  checkpoint.headCode ∉ liveCodes
    intact          if  liveCount ≥ checkpoint.count  AND  checkpoint.headCode ∈ liveCodes

**AHAC.1 (proved, truncation detection soundness).** The comparison function classifies the
live state as tail-truncated if, and only if, the live record count is strictly less than the
checkpointed count. Formalized in
`formal/LeapB/AuditHeadAnchorCheckpoint_Properties.thy` (Isabelle/HOL, no sorrys).

**AHAC.2 (proved, rewrite detection soundness).** Given a live record count at least as large
as the checkpointed count, the comparison function classifies the live state as rewritten if,
and only if, the checkpointed head code is absent from the live set of codes.

**AHAC.3 (proved, exhaustiveness and exclusivity).** The comparison function's three non-empty-
checkpoint outcomes are mutually exclusive and jointly exhaustive over the space of (count
comparison, head-code membership) combinations; the live state is classified intact exactly
when neither the truncation nor the rewrite condition holds.

**Best mode.** Checkpoints written on a fixed schedule to a write-once or off-host storage
medium, bounding the maximum window during which a tail-truncation could occur undetected to
the checkpoint interval.

**Embodiments.** (a) Scheduled re-checkpointing at a configurable cadence. (b) Write-once /
off-box checkpoint storage to raise the bar against an attacker who also controls the primary
log storage. (c) A single checkpoint store holding interleaved checkpoints for multiple
independently hash-chained streams, distinguished by stream identifier.

### Claims

**Claim 1.** A computer-implemented system for detecting truncation of a hash-chained
append-only log, comprising: a checkpoint module configured to periodically write, to a
storage medium distinct from the log's own storage medium, a checkpoint record comprising a
record count and a message authentication code of a most recent record of the log at the time
of writing; and a comparison module configured to classify a live state of the log against a
most recently written checkpoint record into a tail-truncated outcome when a live record count
is less than the checkpointed record count.

**Claim 2.** The system of claim 1, wherein the comparison module further classifies the live
state into a rewritten outcome when the live record count is not less than the checkpointed
record count and the checkpointed message authentication code is absent from a set of message
authentication codes present in the live state of the log.

**Claim 3.** The system of claim 2, wherein the comparison module classifies the live state
into an intact outcome when neither the tail-truncated nor the rewritten condition is
satisfied.

**Claim 4.** The system of claim 1, wherein the comparison module performs the classification
without accessing the log's own storage medium or the checkpoint's storage medium, operating
solely on the live record count, the checkpointed record count, the set of message
authentication codes present in the live state, and the checkpointed message authentication
code.

**Claim 5.** A method for detecting tail truncation of a hash-chained append-only log,
comprising: writing a checkpoint record, to storage distinct from the log's own storage,
comprising a record count and a head message authentication code of the log at a point in
time; subsequently reading a live record count and a set of message authentication codes
present in the log; comparing the live record count to the checkpointed record count; and
classifying the log as tail-truncated when the live record count is less than the checkpointed
record count.

**Claim 6.** The method of claim 5, further comprising classifying the log as rewritten when
the live record count is not less than the checkpointed record count and the checkpointed
head message authentication code is not present in the set of message authentication codes
read from the live log.

### Abstract
An external head-anchor checkpoint system for detecting tail truncation of a hash-chained
append-only log — a class of tampering an internal hash chain alone cannot detect, since
deleting only the most recent records leaves the remaining prefix internally consistent. A
checkpoint comprising the log's record count and head message authentication code is
periodically written to storage separate from the log itself. A pure comparison function
later classifies the live log against the most recent checkpoint as tail-truncated, rewritten,
or intact. Three formal properties characterizing each outcome are proved in a mechanized
proof assistant.

---

## PART B — DRAWINGS
See attached `45-ahac-audit-head-anchor-checkpoint-drawings.pdf` (2 sheets).
FIG. 1: checkpoint write/read + comparison block diagram. FIG. 2: outcome decision table.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-45 · **Inventor:** James Michael Collins · **Entity:** Micro entity
