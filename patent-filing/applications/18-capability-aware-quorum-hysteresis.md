# Non-Provisional Utility Application Packet — #18 Capability-Aware Quorum + Hysteresis Against Phantom Position Closes

> Source disclosure: `inventions/18-capability-aware-quorum-hysteresis.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion (trade secret).** The consecutive-absence count K and the minimum
> dwell-time window inherit the trade-secret treatment of #16's constants — never transcribe as
> concrete values; only the count-gate and time-gate roles are described.
>
> **Filing-vehicle note.** Per the disclosure's §5, #18 may instead be filed as an additional
> embodiment within the #16/#17 specification. This packet is drafted to stand alone.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (you draw them; descriptions provided)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date and file within 12 months.

---

## PART A — SPECIFICATION

### Title of the Invention
METHOD AND SYSTEM FOR SAFELY RECONCILING BROKERAGE POSITIONS USING A CAPABILITY-AWARE, PRESENT-DOMINANT MULTI-SOURCE QUORUM COUPLED TO A DUAL COUNT-AND-TIME HYSTERESIS STATE MACHINE THAT GATES IRREVERSIBLE FORCE-CLOSE

### Cross-Reference to Related Applications
Not applicable. *(If filed as an embodiment within #16/#17, cross-reference accordingly.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to reconciliation of automated-trading positions
against brokerage state, and more particularly to safely deciding when a position open in a
system's book but absent at the broker may be force-closed.

**The problem.** Reconciliation force-closes orphan positions that are open in the system's book
but absent at the broker. Acting on a single absent snapshot is hazardous: a transient
application-programming-interface error, a truncated bulk response, or one lagging endpoint can
make a live position momentarily appear gone, and force-closing on that noise realizes a phantom
profit-and-loss and corrupts the book.

### Brief Summary of the Invention

A reconciliation guard collects present/absent/unknown votes from a plurality of independent
broker data sources whose membership varies with broker capability, and derives a verdict that is
present if any available source votes present, absent only if at least one source answered and
none votes present, and unknown otherwise. The verdict advances a position through a hysteresis
state machine whose terminal force-close-eligible state is reached only after both a threshold
count of consecutive absent verdicts and a minimum elapsed wall-clock interval, while any present
verdict returns the position to a live state and an unknown verdict neither advances nor resets
it. The functions are pure and deterministic, so each verdict and transition is replayable and
auditable. The technical effect is elimination of a class of phantom force-closes caused by
transient or partial broker-data gaps, with graceful degradation across heterogeneous broker
adapters.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Capability-aware quorum: present/absent/unknown votes from variable-membership broker
  sources resolved by present-dominant logic.
- FIG. 2 — Verdict truth table (present if any present; absent if ≥1 answered and none present;
  else unknown).
- FIG. 3 — Hysteresis state machine LIVE → SUSPECT → QUARANTINE → ARCHIVED with the dual
  count-and-time gate.
- FIG. 4 — Transition semantics: present → recover to LIVE; unknown → hold; ARCHIVED terminal.

### Detailed Description of the Invention

*Shared substrate.* `quorumVote` and `nextReconState` are pure deterministic functions; a thin
service layer supplies the broker snapshots. Identical inputs yield identical verdicts and
transitions, so reconciliation history replays byte-for-byte.

*Capability-aware quorum.* Independent broker signals — open positions, open orders, and, where
the adapter supports it, recent account activities — each vote present, absent, or unknown. The
verdict is asymmetric and present-dominant: present if any available source votes present; absent
only when at least one source answered and none said present; unknown when no source is available.
No specific endpoint is mandatory, so the quorum adapts to whatever a given adapter can expose.

*Hysteresis state machine.* A position advances LIVE → SUSPECT → QUARANTINE → ARCHIVED. It
becomes ARCHIVED (force-close eligible) only after a dual gate: at least K consecutive absent
verdicts and a minimum wall-clock window elapsed since it first became SUSPECT. A single present
verdict at any non-terminal state recovers the position directly to LIVE; an unknown verdict
neither advances nor resets the state; ARCHIVED is terminal.

*Worked embodiment.* A snapshot momentarily omits a position: the open-orders source votes absent,
the open-positions source is briefly errored (unknown), and activities are unsupported. No source
says present and one answered absent, so the verdict is absent and the state advances LIVE →
SUSPECT. On the next poll the positions source recovers and votes present, so the verdict is
present and the state snaps back to LIVE — no archival and no phantom close. Only after K
consecutive absent verdicts spanning the minimum dwell window does the position reach ARCHIVED.

*Best mode.* The quorum and transition are pure functions invoked each reconciliation pass with a
per-position state record; K and the dwell window are configuration.

*Honest scope limits.* The polarity is intentionally fail-safe, biased toward keeping a position
live, and can delay a legitimate close — the accepted trade-off. The count K and dwell window are
configurable. With no source available the verdict is unknown and the state holds. The quorum is
only as good as the broker signals available.

### Claims

1. A method for safely reconciling brokerage positions, comprising: collecting present/absent/
   unknown votes from a plurality of independent broker data sources whose membership varies with
   broker capability; deriving a verdict that is present if any source votes present, absent only
   if at least one source answered and none votes present, and unknown otherwise; and advancing a
   position through a hysteresis state machine that marks the position force-close-eligible only
   after both a threshold count of consecutive absent verdicts and a minimum elapsed wall-clock
   interval, while any present verdict returns the position to a live state.
2. The method of claim 1, wherein an unknown verdict neither advances nor resets the state of the
   position.
3. The method of claim 1, wherein the force-close-eligible state is terminal.
4. The method of claim 1, wherein the plurality of broker data sources comprises open positions,
   open orders, and, where supported by a broker adapter, recent account activities.
5. The method of claim 1, wherein no single data source is mandatory and the verdict is derived
   from whichever sources the broker adapter exposes.
6. The method of claim 1, wherein the hysteresis state machine comprises states corresponding to
   live, suspect, quarantine, and archived.
7. The method of claim 1, wherein a single present verdict at any non-terminal state returns the
   position directly to the live state.
8. The method of claim 1, wherein the threshold count and the minimum elapsed interval are
   independently configurable.
9. The method of claim 1, wherein the collecting, deriving, and advancing are pure deterministic
   functions enabling byte-for-byte replay of each verdict and state transition.
10. A system comprising one or more processors and memory storing instructions that, when
    executed, cause the system to perform the method of claim 1, the system comprising a pure
    quorum function and a pure state-transition function separated from a service layer that
    supplies broker snapshots.
11. The method of claim 1, further comprising contributing a reconciliation-quality measure equal
    to a fraction of positions decided by a multi-source quorum discounted by a fraction of
    positions force-closed.
12. The method of claim 1, wherein the threshold count, the minimum interval, or both adapt as a
    function of recent broker-feed reliability.

### Abstract of the Disclosure
A reconciliation guard prevents phantom force-closes of live trading positions. Independent
broker data sources whose membership varies with broker capability each vote present, absent, or
unknown, and the verdict is present-dominant: present if any source votes present, absent only if
at least one answered and none says present, and otherwise unknown. The verdict drives a
hysteresis state machine — live, suspect, quarantine, archived — that marks a position
force-close-eligible only after both a threshold count of consecutive absent verdicts and a
minimum elapsed wall-clock interval, while any present verdict immediately restores the live
state and an unknown verdict holds. Pure deterministic functions make every verdict and
transition replayable, eliminating a class of phantom closes caused by transient or partial
broker-data gaps while degrading gracefully across heterogeneous adapters.

---

## PART B — DRAWINGS (you must draft these; black-and-white line art)
FIG. 1 capability-aware quorum sources/votes; FIG. 2 verdict truth table; FIG. 3 four-state
hysteresis machine with dual count-and-time gate; FIG. 4 transition semantics. Total sheets: 4.
Suggested publication figure: FIG. 3.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins, residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-18`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 3

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate-favorable. The claims recite a concrete control mechanism
  governing an irreversible action on external brokerage state from heterogeneous live data — a
  practical application, not an abstract idea. Emphasize the capability-aware membership and the
  dual count-and-time gate as specific technical constraints.
- **§103 Graham analysis:** (1) scope/content — broker/position reconciliation and trade-break
  handling, voting/quorum under partial availability, debounce/hysteresis state machines,
  capability negotiation/graceful degradation; (2) differences — a present-dominant,
  capability-aware quorum (absence-requires-consensus, membership varies with adapter capability)
  coupled to a dual count-AND-time gate on an irreversible force-close; (3) ordinary skill — a
  trading-systems/back-office engineer; (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** quorums and hysteresis machines are individually known, but
  the non-predictable combination chooses the safety polarity for the asymmetric cost of a phantom
  close versus a delayed legitimate one — absence requires consensus, present dominates, source
  membership flexes with capability — and gates the irreversible action on both a count and a
  wall-clock dwell so neither a poll burst nor a single long gap alone can trigger it.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Broker / position reconciliation and trade-break exception-handling references.
- Voting / quorum and consensus-under-partial-availability literature.
- Debounce / hysteresis state machines in monitoring and control systems.
- Capability-negotiation / graceful-degradation references for heterogeneous adapters.
- Applicant's own public disclosures of the system (mark § 102(b) date; copy attached).
