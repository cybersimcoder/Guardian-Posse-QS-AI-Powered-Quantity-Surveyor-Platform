#!/usr/bin/env python3
"""
Generate patent-filing/applications/02-verigate-unified.docx
Formatting mirrors gp-pqm-patent-1-dual-recipient-kem template.
"""

from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import copy

doc = Document()

# ── Page margins (1 inch all sides) ──────────────────────────────────────────
for section in doc.sections:
    section.top_margin    = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin   = Inches(1.25)
    section.right_margin  = Inches(1.25)

# ── Helpers ───────────────────────────────────────────────────────────────────
def set_font(run, bold=False, size_pt=12):
    run.font.name  = "Times New Roman"
    run.font.size  = Pt(size_pt)
    run.font.bold  = bold

def para(text="", bold=False, center=False, space_before=0, space_after=6, size_pt=12, keep_lines=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after  = Pt(space_after)
    p.paragraph_format.line_spacing = Pt(24)   # double-space
    if keep_lines:
        p.paragraph_format.keep_together = True
    if center:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if text:
        run = p.add_run(text)
        set_font(run, bold=bold, size_pt=size_pt)
    return p

def blank():
    para("")

def heading(text):
    para(text, bold=True, space_before=12, space_after=6)

def labeled(label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after  = Pt(6)
    p.paragraph_format.line_spacing = Pt(24)
    r1 = p.add_run(label)
    set_font(r1, bold=False)
    r2 = p.add_run(value)
    set_font(r2, bold=False)

def indented_para(text, indent_inches=0.5, bold=False, size_pt=12):
    p = doc.add_paragraph()
    p.paragraph_format.space_before   = Pt(0)
    p.paragraph_format.space_after    = Pt(6)
    p.paragraph_format.line_spacing   = Pt(24)
    p.paragraph_format.left_indent    = Inches(indent_inches)
    run = p.add_run(text)
    set_font(run, bold=bold, size_pt=size_pt)
    return p

# ── TITLE BLOCK ───────────────────────────────────────────────────────────────
blank()
para("IN THE UNITED STATES PATENT AND TRADEMARK OFFICE", center=True, space_before=0, space_after=24)
blank()

labeled("Title of Invention:  ",
        "DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP "
        "AUTHENTICATION, STRUCTURAL AND SEMANTIC VERIFICATION TIERS, "
        "SEVERITY-DOMINATED TRUST SCORE, AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT")
blank()

para("Inventor 1:")
indented_para("Full Legal Name:  James Michael Collins")
indented_para("Mailing Address:  3509 E. 4th St., Russellville, AR  72802")
indented_para("Citizenship:  United States of America")
blank()

labeled("Correspondence Address:  ", "[ATTORNEY/AGENT ADDRESS OR PRO SE MAILING ADDRESS]")
labeled("Application Type:  ", "Nonprovisional Utility Patent Application (AIA)")
labeled("Filing Basis:  ", "35 U.S.C. § 111(a)")
blank()

# ── SPECIFICATION HEADING ─────────────────────────────────────────────────────
para("SPECIFICATION", bold=True, center=True, space_before=12, space_after=6)
para("DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP "
     "AUTHENTICATION, STRUCTURAL AND SEMANTIC VERIFICATION TIERS, "
     "SEVERITY-DOMINATED TRUST SCORE, AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT",
     bold=True, center=True, space_before=0, space_after=12)

# ── CROSS-REFERENCE ───────────────────────────────────────────────────────────
heading("CROSS-REFERENCE TO RELATED APPLICATIONS")
para("[0001]  This application claims the benefit of U.S. Provisional Application "
     "No. [PROVISIONAL APP. NO.], filed [DATE], which is incorporated herein by "
     "reference in its entirety.  This application is related to co-pending application "
     "directed to keyed round-trip attestation of a codebook-decoded payload binding "
     "decoder codebook identity to consumed codeword bits (Attorney Docket GP-NP-01), "
     "the entire disclosure of which is incorporated herein by reference.  The keyed "
     "codeword round-trip check described in GP-NP-01 is recited in the dependent claims "
     "of this application as one of the structural checks of the first gate tier.")

# ── FEDERALLY SPONSORED RESEARCH ──────────────────────────────────────────────
heading("STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT")
para("[0002]  Not Applicable.")

# ── FIELD ─────────────────────────────────────────────────────────────────────
heading("FIELD OF THE INVENTION")
para("[0003]  The present invention relates to real-time integrity verification of decoded "
     "telemetry payloads at the network edge, and more particularly to a dual-gate "
     "architecture that separates structural integrity verification from semantic coherence "
     "verification, combines heterogeneous evidence into a severity-dominated trust score, "
     "authenticates the codebook identity used at decode time, and emits a content-addressable "
     "attestation receipt whose runtime formal-compliance status is itself digested.")

# ── BACKGROUND ────────────────────────────────────────────────────────────────
heading("BACKGROUND OF THE INVENTION")
para("[0004]  In codebook-based compaction, an encoder maps an input payload to a compact "
     "codeword sequence against a shared codebook identified by an identifier and version.  "
     "The codeword bits travel over a constrained link to a receiver, which decodes them "
     "against the codebook it holds.  When a receiver's codebook has drifted from the "
     "encoder's version — through a partial firmware update, a silent rollback, or a "
     "deliberate substitution — the same codeword bits decode to a structurally valid but "
     "incorrect payload: one that satisfies schema constraints, value-range bounds, and "
     "non-keyed checksums, yet represents the wrong physical reading.  Payload-level integrity "
     "checks, authenticated encryption of the payload, and message authentication codes over "
     "decoded bytes all fail to detect this fault because none bind the specific codebook "
     "identity actually used at decode time to the exact codeword bits consumed.")

para("[0005]  A verification pipeline that evaluates both structural properties (schema "
     "conformance, field types, value ranges, codebook identity, self-checksum) and semantic "
     "properties (statistical plausibility over a sliding window, temporal-gap coherence, "
     "Merkle-windowed history integrity) in a single pass cannot distinguish a structural "
     "fault from a semantic anomaly at the verdict layer.  The resulting verdict conflates "
     "two orthogonal failure modes, complicating diagnosis and permitting a structural fault "
     "to be masked by a high semantic score or vice versa.")

para("[0006]  Evidence fusion approaches that average check outcomes allow a single critical "
     "structural failure to be numerically diluted by many passing checks, producing a "
     "dangerously high aggregate score.  Requiring every check to pass (logical AND) discards "
     "the useful continuous pass-comfort margin that continuous checks attach, collapsing "
     "'barely within the bound' and 'comfortably within the bound' to the same verdict and "
     "providing no graduated confidence.  Neither architecture records, in a tamper-evident "
     "form, whether the running computation stayed within its own formally stated bounds, nor "
     "exposes which failing check is the adversary's optimal attack target and the system's "
     "highest-value repair.")

para("[0007]  There is accordingly a need for a dual-gate edge verifier that (a) separates a "
     "structural gate from a semantic gate, producing a five-state combined verdict, (b) fuses "
     "heterogeneous evidence via a severity-dominated trust score in which a single critical "
     "failure bounds the result by construction rather than by post-hoc override, (c) "
     "authenticates the codebook identity used at decode time via a keyed codeword round-trip "
     "check, (d) asserts a machine-proved formal property at each individual computation and "
     "records the outcome in a content-addressable receipt, and (e) ranks failing checks by a "
     "machine-checked duality result that identifies the adversary's optimal attack target as "
     "the verifier's highest-value repair.")

# ── SUMMARY ───────────────────────────────────────────────────────────────────
heading("SUMMARY OF THE INVENTION")
para("[0008]  In one aspect, the invention provides a dual-gate edge attestation system that "
     "verifies a decoded telemetry payload in two parallel gate tiers.  A first (structural) "
     "gate — Gate A — executes seven per-domain structural checks: a codebook identity check, "
     "a schema check, a numeric value-range check attaching a continuous margin, a "
     "decoded-size drift check, a self-checksum corruption check, a cross-field consistency "
     "check, and a keyed codeword round-trip check that authenticates the binding between the "
     "codebook identity and version actually used at decode time and the specific codeword "
     "bits consumed.  A second (semantic) gate — Gate B — executes six statistical-coherence "
     "checks: a rolling statistical Z-score engine, a temporal coherence check, a sliding "
     "Merkle window root, a universal data intake normalizer, a cross-field ratio stability "
     "check, and a spike-detection check.")

para("[0009]  In another aspect, the invention provides that each gate produces its own "
     "binary pass/fail verdict and the system derives a five-state combined verdict from their "
     "cross-product: VERIFIED (both gates pass), STRUCTURAL-FAULT (Gate A fails at "
     "non-critical severity, Gate B passes), SEMANTIC-ANOMALY (Gate A passes, Gate B fails), "
     "CONTESTED (Gate A passes but Gate B flags a statistical inconsistency indicating "
     "possible structural forgery), and REJECTED (Gate A hard-fails regardless of Gate B).")

para("[0010]  In a further aspect, the invention provides that reliability values are combined "
     "as a weighted geometric mean in the log domain producing a bounded trust score such that "
     "a single hard-failed check bounds the trust score by construction without any post-hoc "
     "override.  A runtime assertion module evaluates a machine-proved theorem after each "
     "computation and embeds the result in a content-addressable attestation receipt.  A "
     "per-check sensitivity table ranks failing checks by a machine-checked duality result "
     "establishing that the adversary's optimal attack target, the verifier's highest-value "
     "repair, and the maximum-weight failing check coincide.")

# ── BRIEF DESCRIPTION OF DRAWINGS ─────────────────────────────────────────────
heading("BRIEF DESCRIPTION OF THE DRAWINGS")
para("[0011]  FIG. 1 is a system overview block diagram showing the dual-gate edge attestation "
     "system: a decoded-payload envelope routing simultaneously into Gate A (structural) and "
     "Gate B (semantic), each gate producing a gate-level pass/fail; the five-state "
     "combined-verdict derivation; the reliability mapping and weighted log-domain trust-score "
     "combiner; the runtime assertion module and formal proof store; the per-check sensitivity "
     "table module; the attestation receipt assembled from all fields and reduced to a SHA-256 "
     "content digest; and the deferred core tier that re-derives the verdict independently.")

para("[0012]  FIG. 2 is a flowchart of the Gate A structural verification method, showing "
     "intake of the decoded-payload envelope; execution of the seven structural checks in order "
     "(codebook, schema, range, drift, corruption, consistency, and keyed codeword round-trip); "
     "reliability mapping with hard-floor, soft-floor, continuous-margin, and "
     "fail-closed-collapse rules; the weighted log-domain combiner; verdict derivation from "
     "worst check severity; and emission of the Gate A receipt.")

para("[0013]  FIG. 3 is a flowchart of the Gate B semantic verification method, showing the "
     "rolling statistical Z-score engine over numeric fields; temporal coherence gap detection; "
     "sliding Merkle window root computation; universal intake normalization for JSON and CSV "
     "payloads; cross-field ratio stability; spike detection; and derivation of the Gate B "
     "semantic verdict with the CONTESTED state for Gate A structural pass combined with Gate "
     "B statistical inconsistency.")

para("[0014]  FIG. 4 is a diagram of the keyed codeword round-trip check: an encoder computing "
     "a keyed authentication tag over a canonical serialization of the codebook identifier, "
     "codebook version, codeword bits, and block sequence number; the tag transmitted with the "
     "codeword block over a communication link; the verifier recomputing the tag from its own "
     "codebook identity and the bits it consumed and accepting only when the tags match; and "
     "the codebook-substitution fault model in which a drifted codebook version causes a tag "
     "mismatch and rejection of a structurally valid but incorrect decode.")

para("[0015]  FIG. 5 is a graph illustrating the reliability mapping and intrinsic severity "
     "gating: the hard-failure floor, soft-failure floor, continuous-margin reliability line, "
     "binary identity at one, and the fail-closed collapse of a non-finite reliability; and a "
     "severity-gating inset showing that a single hard-failed check of weight w_j bounds the "
     "trust score at or below the hard floor raised to the power w_j divided by total weight, "
     "regardless of all other passing checks.")

para("[0016]  FIG. 6 is a structure diagram of the attestation receipt, showing all receipt "
     "fields — receiptId, contractVersion, inputHash, gateAVerdict, gateBVerdict, "
     "combinedVerdict, checksRun, trustScore, confidence, latencyMicros, issuedAt — the "
     "formal-property fields (provedProperties, formalAssertions, checkSensitivity), and the "
     "SHA-256 content digest appended over the canonical body, with a label that the digest is "
     "tamper-evident and content-addressable but not tamper-proof.")

# ── DETAILED DESCRIPTION ──────────────────────────────────────────────────────
heading("DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS")
para("[0017]  The following detailed description is presented to enable any person skilled in "
     "the art to make and use the invention.  For purposes of explanation, specific details "
     "are set forth to provide a thorough understanding of the present invention.  However, "
     "it will be apparent to one skilled in the art that these specific details are not "
     "required to practice the invention.")

para("[0018]  An exemplary implementation resides in the packages verigate-contract (shared "
     "wire schemas, canonical serialization, and keyed codeword tag), verigate-edge (Gate A "
     "structural checks, the trust-score combiner, the runtime assertion module, and the "
     "sensitivity table), and verigate-gate-b (Gate B semantic checks and the sliding Merkle "
     "window), with a core service (verigateCore) implementing the deferred deep-check tier.")

# Definitions
para("[0019]  As used herein:  eps_hard (epsHard) is the reliability assigned to a failed "
     "critical (hard) check; default 1e-4.  eps_soft (epsSoft) is the reliability assigned "
     "to a failed cautionary (soft) check; default 0.5; satisfies eps_hard << eps_soft.  "
     "rho_floor (rhoFloor) is the reliability floor for a passing continuous check at zero "
     "margin; rho_floor in (0,1]; default 0.85.  m is the continuous pass-comfort margin in "
     "[0,1] (1 = comfortably inside the bound, 0 = at the boundary).  r_i is the reliability "
     "of check i, in [eps_hard, 1].  w_i is the per-family weight of check i; a configured "
     "defaultWeight (default 1.0) is used for unspecified families.  W = sum(w_i) is the "
     "total weight over all checks.  T is the bounded trust score in [eps_hard, 1]; "
     "confidence = round(100·T), an integer in [0, 100].")

# Payload Envelope
para("[0020]  Referring to FIG. 1, a decoded telemetry payload is presented to both gate tiers "
     "as an envelope comprising: a payload identifier; a codebook reference (identifier, "
     "version, source node); a schema identifier; a decode timestamp; decoded fields as a "
     "record; optionally a decoded size in bytes; and optionally a keyed codeword round-trip "
     "attestation (key identifier, consumed codeword bits, monotonic sequence number, encoder "
     "keyed tag, and optionally the preceding block's tag for chain binding).")

# Gate A
para("[0021]  Referring to FIG. 2, Gate A executes seven structural checks over the envelope "
     "and a local configuration, as pure synchronous functions (no network, no "
     "machine-learning model on the hot path).  Each check returns a check identifier, a "
     "pass/fail outcome, a severity in {info, soft, hard}, an optional detail string, and an "
     "optional continuous margin.")

para("[0022]  Check 1 — Codebook check — verifies the codebook identifier exists in the locally "
     "provisioned registry (unknown identifier implies hard fail) and the version is in the "
     "accepted set (wrong version implies soft fail); otherwise passes.")

para("[0023]  Check 2 — Schema check — verifies the schema identifier is known (unknown implies "
     "hard), all required fields are present (missing implies hard), and each present field "
     "has the declared type (type mismatch implies hard); otherwise passes.")

para("[0024]  Check 3 — Range check — for each numeric field with declared bounds, fails (at "
     "configured severity, default hard) when the value is outside the window, NaN, or "
     "non-finite; passes with a continuous margin m = 1 - |value - center| / half_width "
     "clamped to [0,1].")

para("[0025]  Check 4 — Drift check — when the schema declares a decoded-size window and a "
     "size is supplied, fails soft when outside the window; passes with a margin by the same "
     "center/half-width formula.")

para("[0026]  Check 5 — Corruption check — when the payload carries a self-checksum field, "
     "recomputes a SHA-256 over the canonicalized decoded fields with the checksum field "
     "omitted and fails hard on mismatch; an absent checksum is informational.")

para("[0027]  Check 6 — Consistency check — evaluates declarative cross-field rules; a rule "
     "fires (at the rule's configured severity) when its antecedent holds but its consequent "
     "does not — catching impossible field combinations that the per-field range check accepts "
     "individually.")

para("[0028]  Check 7 — Keyed codeword round-trip check (CRTA) — recomputes a keyed message "
     "authentication code over a canonical serialization of the codebook identifier, codebook "
     "version, consumed codeword bits, and block sequence number using a shared secret "
     "provisioned out of band, and compares to the encoder's received tag.  An absent "
     "attestation is informational; an unknown key identifier is a soft caveat; a tag "
     "mismatch is a hard failure indicating a drifted, substituted, or tampered codebook that "
     "may nonetheless decode to a structurally valid payload.  When the envelope includes a "
     "preceding-block tag, the recomputed tag is chain-bound (computed over the five-field "
     "tuple including the preceding tag) and reported as a chain check distinct from the base "
     "round-trip check.  The keyed construction of Check 7 is the subject matter of the "
     "related application GP-NP-01 and is incorporated here as the check that authenticates "
     "the encoder-side codebook identity under a shared secret.")

# Gate B
para("[0029]  Referring to FIG. 3, Gate B executes six statistical-coherence checks over the "
     "same decoded-payload envelope, maintaining per-field rolling state across successive "
     "frames.")

para("[0030]  Check 1 — Statistical Z-score engine — for each numeric field, maintains a "
     "rolling 8-frame mean and standard deviation; computes a Z-score and issues WARN at "
     "Z_SOFT = 2.5 and hard FAIL at Z_HARD = 6.0; returns INCONCLUSIVE when fewer than 3 "
     "frames of history are available.")

para("[0031]  Check 2 — Temporal coherence check — auto-detects a timestamp field by "
     "key-name scan; computes rolling 8-gap mean and standard deviation; issues WARN at a "
     "3-sigma gap deviation; detects uniform intervals (standard deviation approximately 0) "
     "and passes without a Z-score.")

para("[0032]  Check 3 — Sliding Merkle window root — maintains a sliding 5-frame window; "
     "for each new frame, computes the SHA-256 Merkle root of the window and records it as "
     "Gate B Layer 3 in the receipt; a partial window (fewer than 5 frames) is treated as a "
     "partial-window Merkle using the available frames.")

para("[0033]  Check 4 — Universal data intake normalizer — accepts JSON array intake with "
     "sorted-key SHA-256 normalization and CSV intake with per-cell auto-type detection "
     "(numeric vs. string), producing a canonical internal representation for the other "
     "Gate B checks.")

para("[0034]  Check 5 — Cross-field ratio stability check — computes rolling ratios between "
     "pairs of declared numeric fields and flags a hard fail when a ratio deviates more than "
     "60% from its rolling mean.")

para("[0035]  Check 6 — Spike detection check — flags a hard fail when a numeric field value "
     "exceeds 10 times its rolling mean, indicating a sensor fault, injection, or overflow.")

# Five-state verdict
para("[0036]  After both gate tiers complete, the system derives a five-state combined verdict "
     "from their cross-product.  VERIFIED: both gates pass.  REJECTED: Gate A hard-fails "
     "regardless of Gate B.  STRUCTURAL-FAULT: Gate A fails at non-critical severity while "
     "Gate B passes.  SEMANTIC-ANOMALY: Gate A passes while Gate B fails.  CONTESTED: Gate A's "
     "structural checks each return a pass but Gate B's statistical coherence checks detect a "
     "pattern inconsistent with the structural pass, indicating a possible structural forgery "
     "that satisfied all structural predicates.  The CONTESTED state is the novel diagnostic: "
     "it separates fault modes that a single-gate architecture conflates.")

# Reliability mapping
para("[0037]  Referring to FIG. 5, within each gate, each check result is mapped to a "
     "reliability r_i: a failed hard check maps to eps_hard; a failed soft check maps to "
     "eps_soft; a passing check with continuous margin m maps to rho_floor + (1 - rho_floor)·m; "
     "a passing binary check with no margin maps to 1; a non-finite reliability is clamped "
     "fail-closed to eps_hard.  The reliabilities are combined as a weighted geometric mean "
     "in the log domain: T = exp(sum(w_i · ln(r_i)) / sum(w_i)), in [eps_hard, 1]; "
     "confidence = round(100·T).  Because ln(r_i) is non-positive for every r_i in (0,1], "
     "a single hard-failed check j bounds the whole score by construction: "
     "T <= eps_hard^(w_j / sum(w_i)), without any post-hoc override.")

para("[0038]  The weighted geometric mean / log-evidence combiner is a classical form and is "
     "expressly NOT claimed as new.  The claimed matter is the specific dual-gate "
     "architecture, the particular per-domain check suite, the five-state verdict, the "
     "fail-closed reliability collapse, the keyed codeword round-trip check as one fused "
     "structural input, and the formal-property fields of the content-addressable receipt.")

para("[0039]  Default weights (best mode): codebook = 2.5, schema = 2.5, range = 2.5, "
     "corruption = 2.5, codeword = 2.5, drift = 0.8, consistency = 1.5; Gate B Z-score = "
     "2.0, temporal = 1.5, merkle = 2.0, ratio = 1.5, spike = 2.0; defaultWeight = 1.0; "
     "rho_floor = 0.85, eps_hard = 1e-4, eps_soft = 0.5.")

# Tag computation
para("[0040]  Referring to FIG. 4, for Gate A Check 7, the encoder computes a keyed "
     "authentication tag for each codeword block: tag = MAC(key, Canonical({codebookId, "
     "codebookVersion, bits, sequence})), where MAC is HMAC-SHA256 (RFC 2104 / FIPS 198-1) "
     "in the best mode; Canonical(·) is canonical JSON with sorted keys and no insignificant "
     "whitespace; bits is a hex or base-64 representation of the codeword bit sequence; "
     "sequence is a per-stream monotonically increasing non-negative integer; and key is a "
     "per-link 256-bit shared secret provisioned out of band.  The verifier recomputes the "
     "tag using the codebook identity it actually applied and the bits it consumed, and accepts "
     "only when the tags match (constant-time comparison).  A drifted codebook version causes "
     "a codebookVersion mismatch so the block is rejected before the structurally valid but "
     "incorrect decoded value is used.  In the chained-tag embodiment, the five-field tuple "
     "{codebookId, codebookVersion, bits, sequence, prevTag} is used, binding consecutive "
     "blocks so insertion, deletion, or replay is detectable.")

# OPM
para("[0041]  Immediately after the combiner returns integer confidence C, a runtime assertion "
     "module (OPM) evaluates, for each hard-failed check j in H (the set of checks with "
     "severity == 'hard' and passed == false): B_j = round(100 · eps_hard^(w_j / sum(w_i))); "
     "assert: C <= B_j + 1.  The +1 is a conservative, symmetric IEEE-754 double-precision "
     "rounding tolerance: both C = round(100·T) and B_j = round(100·B_real) are independently "
     "rounded; a one-unit allowance absorbs the worst-case opposite-direction rounding without "
     "admitting a false alarm on a correct implementation.  A genuine divergence produces a "
     "gap C - B_j > 1, unattributable to rounding, and is classified as a security event "
     "distinct from an ordinary business-logic verification failure.")

para("[0042]  Each assertion result carries: the theorem identifier "
     "('VTS_Properties.vts_severity_gate'), a formal-spec version, the triggering check "
     "identifier, the integer proved bound B_j, the observed confidence C, a boolean outcome, "
     "and a detail string.  The theorem is proved in Isabelle/HOL "
     "(formal/VeriGate/VTS_Properties.thy), sorry-free, under the explicit hypotheses that "
     "all weights are positive and all reliabilities lie in [eps_hard, 1].")

# Sensitivity table
para("[0043]  A sensitivity table is computed in the same pass as the combiner for all checks.  "
     "For a failing check, the counterfactual lift factor equals the per-check epsilon "
     "reliability floor raised to a negative of the weight share of that check, and an "
     "estimated recovered confidence is computed.  For a passing check, a gradient quantity "
     "expresses the change in integer confidence per unit change of the check's continuous "
     "margin.  Three machine-checked theorems (vts_lift_factor, vts_adversarial_optimal, "
     "vts_dual_symmetry) establish that (i) the lift factor is the exact multiplicative gain "
     "from repairing a failing check, (ii) an adversary able to fail exactly one check "
     "minimizes the trust score by failing the maximum-weight check, and (iii) the lift from "
     "repairing the maximum-weight failing check exceeds the lift from repairing any "
     "lower-weight failing check.  The table is sorted failing-first by descending lift factor "
     "and is embedded in the receipt as a digest-covered field.")

# Receipt
para("[0044]  Referring to FIG. 6, the edge verifier assembles an unsigned receipt body "
     "comprising: a receipt identifier; a contract version; an input hash (SHA-256 over the "
     "canonicalized payload envelope); the Gate A verdict; the Gate B verdict; the combined "
     "five-state verdict; the array of per-check results from both gates; the trust score; "
     "the integer confidence; the measured hot-path latency in microseconds with a configured "
     "budget and a within-budget flag; an issuance timestamp; and formal-property fields — "
     "(i) a list of proved-property identifiers applying unconditionally to every trust-score "
     "computation, (ii) the array of runtime assertion results (OPM), and (iii) the per-check "
     "sensitivity table.  A SHA-256 content digest is computed over a canonical serialization "
     "of this body and appended, yielding a content-addressable attestation receipt.")

para("[0045]  The receipt digest is a non-keyed SHA-256 and is tamper-EVIDENT and "
     "content-addressable but NOT tamper-PROOF: it detects accidental corruption and is "
     "reproducible, but is forgeable by any party that can rewrite the body and recompute the "
     "digest.  The core tier's integrity guarantee therefore comes from re-deriving the verdict "
     "from the payload, not from trusting the digest.")

# Deferred core tier
para("[0046]  The core tier operates off the hot path on sampled, flagged, or rejected payloads.  "
     "When the payload is supplied, the core independently re-runs both gate tiers over the "
     "payload, deriving the ground-truth combined verdict without relying on the uplinked "
     "receipt's self-reported checks.  When no payload is supplied, the core fails closed to "
     "REJECTED.  A forged receipt — one flipped to VERIFIED with faked checks — is caught by "
     "the independent re-derivation.")

# Worked example
para("[0047]  A decoded AMI telemetry envelope passes Gate A's schema and range checks (margins "
     "0.9 and 0.7) but fails the keyed codeword round-trip check (hard) because a drifted "
     "codebook version produced a structurally valid but wrong decode.  Gate B, operating on "
     "the same envelope, also detects a statistical Z-score anomaly in the primary numeric "
     "field (Z = 3.1, above Z_SOFT = 2.5), returning Gate B = FAIL.  The combined verdict is "
     "REJECTED (Gate A hard fail).  The OPM monitor asserts the proved severity-gating bound "
     "for the codeword check and records the passing assertion in the receipt.  The sensitivity "
     "table ranks the codeword check as the highest-priority repair target, consistent with "
     "vts_adversarial_optimal.  A SHA-256 digest is computed over the complete receipt body "
     "and appended; the receipt identifies the structural failure, the semantic anomaly, the "
     "formal assertion, and the priority table in one tamper-evident record.")

para("[0048]  While the foregoing is a description of the preferred embodiments, various "
     "modifications and changes may be made by those skilled in the art without departing "
     "from the spirit and scope of the invention, which is set forth in the following claims.")

# ── CLAIMS ────────────────────────────────────────────────────────────────────
blank()
para("CLAIMS", bold=True, center=True, space_before=12, space_after=12)
blank()
para("What is claimed is:", bold=False, space_after=12)

claims = [
    ("1.", "A method for attesting a decoded telemetry payload at a dual-gate edge verifier, the method comprising:\n"
     "    executing, over a decoded-payload envelope comprising a codebook reference, decoded fields, and a schema identifier, a first gate comprising a plurality of structural checks including a codebook identity check, a schema check, a numeric value-range check attaching a continuous margin, a self-checksum corruption check, a decoded-size drift check, and a cross-field consistency check, each structural check producing an outcome, a severity, and, for a continuous check, a continuous margin;\n"
     "    executing, over the same decoded-payload envelope, a second gate comprising a plurality of semantic coherence checks including a rolling statistical Z-score check that detects per-field outliers against a rolling window, a temporal coherence check that detects anomalous inter-arrival gaps, and a sliding Merkle window root check that commits a sliding window of recent frames to a hash chain;\n"
     "    deriving a five-state combined verdict from a cross-product of a first-gate verdict and a second-gate verdict, wherein at least one state is a CONTESTED state indicating a structural-gate pass combined with a semantic inconsistency;\n"
     "    mapping each structural check to a reliability value within a bounded interval having a lower hard floor, wherein a failed critical check maps to the lower hard floor, a failed cautionary check maps to an intermediate floor, a passing continuous check maps between a reliability floor and one in proportion to the continuous margin, a passing binary check maps to one, and a non-finite reliability collapses to the lower hard floor;\n"
     "    combining the reliability values, weighted by check family, into a bounded trust score such that a single failed critical check bounds the trust score by construction;\n"
     "    deriving a first-gate verdict from a worst structural-check severity; and\n"
     "    emitting an attestation receipt comprising the five-state combined verdict, the trust score, the structural check outcomes, the semantic check outcomes, a content hash of the decoded-payload envelope, a formal-property field, and a content digest computed over a canonical serialization of a body of the attestation receipt."),

    ("2.", "The method of claim 1, wherein the combining computes the bounded trust score as the exponential of a weighted sum of natural logarithms of the reliability values divided by a total weight, and computes an integer confidence as a rounding of one hundred times the bounded trust score."),

    ("3.", "The method of claim 2, further comprising: after the combining, and for each structural check that failed at the critical severity and has a positive weight, computing an integer bound equal to a rounding of one hundred times the lower hard floor raised to a power equal to the weight of that failed check divided by the total weight; asserting that the integer confidence does not exceed the integer bound plus a single-unit rounding tolerance; recording, for each such failed check, a structured assertion result comprising an identifier of a machine-checked theorem, the integer bound, the integer confidence, and a boolean outcome, into the formal-property field of the attestation receipt; and classifying an assertion in which the integer confidence exceeds the integer bound plus the tolerance as a security event distinct from an ordinary verification failure."),

    ("4.", "The method of claim 1, further comprising computing, for each failed structural check, a counterfactual lift factor equal to a per-check epsilon reliability floor raised to a negative of a weight share of that failed check, and an estimated recovered confidence; computing, for each passing structural check, a gradient quantity expressing a change in the integer confidence per unit change of that check's continuous margin; assembling a per-check sensitivity table from the lift factors and gradient quantities, the table ranking failing checks in descending order of lift factor such that a maximum-weight failing check, which under machine-checked theorems is both an adversary's optimal attack target and a highest-value repair, appears first; and including the per-check sensitivity table in the attestation receipt covered by the content digest."),

    ("5.", "The method of claim 1, wherein the plurality of structural checks further includes a keyed codeword round-trip check that recomputes a keyed message authentication code over a canonical serialization of a codebook identifier, a codebook version, consumed codeword bits, and a block sequence number using a shared secret, and compares the recomputed tag to a received tag, wherein a tag mismatch is a critical failure detecting a drifted or substituted codebook that produces a structurally valid but incorrect decoded payload, and wherein the keyed codeword round-trip check is one weighted input among the plurality of structural checks combined into the trust score."),

    ("6.", "The method of claim 5, wherein the keyed codeword round-trip check, when a preceding-block tag is present in the decoded-payload envelope, recomputes the keyed message authentication code over a five-field tuple further comprising the preceding-block tag, forming a chain check that detects insertion, deletion, or replay of codeword blocks."),

    ("7.", "The method of claim 1, wherein the five-state combined verdict further distinguishes a STRUCTURAL-FAULT state when the first gate fails at a non-critical severity while the second gate passes, a SEMANTIC-ANOMALY state when the first gate passes while the second gate fails, and a REJECTED state when the first gate hard-fails regardless of the second gate, in addition to a VERIFIED state when both gates pass and the CONTESTED state."),

    ("8.", "The method of claim 1, wherein the CONTESTED state is derived when the first gate's structural checks each return a pass but the second gate's statistical coherence checks detect a pattern inconsistent with the structural pass, indicating a possible structural forgery that satisfies structural predicates."),

    ("9.", "The method of claim 1, wherein the sliding Merkle window root check maintains a sliding window of a fixed number of frames, computes a SHA-256 Merkle root of the window at each new frame using a partial-window Merkle during a window build phase, and includes the Merkle root as a layer of the second-gate receipt."),

    ("10.", "The method of claim 1, wherein the rolling statistical Z-score check maintains, for each numeric field, a rolling mean and standard deviation over a fixed number of past frames; issues a cautionary failure when a Z-score of a current field value exceeds a soft threshold; issues a critical failure when the Z-score exceeds a hard threshold; and returns an inconclusive result when fewer than a minimum number of frames of history are available."),

    ("11.", "The method of claim 1, wherein the temporal coherence check auto-detects a timestamp field by scanning the decoded field keys against a set of candidate names; computes a rolling mean and standard deviation of inter-frame time gaps; issues a cautionary failure when a current gap's Z-score exceeds a threshold; and returns a pass without a Z-score when the standard deviation is approximately zero indicating uniform intervals."),

    ("12.", "The method of claim 1, wherein the content digest is a non-keyed SHA-256 hash over the canonical serialization of the body of the attestation receipt, the digest being tamper-evident and content-addressable but not authentication."),

    ("13.", "The method of claim 1, further comprising, in a deferred core tier operating off a hot path of the dual-gate edge verifier: receiving the attestation receipt and, when the decoded-payload envelope is supplied, independently re-executing both the structural checks and the semantic coherence checks over the decoded-payload envelope to derive a ground-truth combined verdict without relying on the check outcomes reported in the attestation receipt; and failing closed to a rejected verdict when no decoded-payload envelope is supplied."),

    ("14.", "The method of claim 1, wherein the formal-property field comprises a list of machine-checked proved-property identifiers applying unconditionally to every trust-score computation, the list being included within the body over which the content digest is computed."),

    ("15.", "The method of claim 1, wherein the decoded-payload envelope further comprises a schema identifier naming a protocol structure for the decoded fields, and wherein the schema check verifies that the schema identifier is known, all required fields are present, and each present field has a declared type, each violation at a critical severity."),

    ("16.", "The method of claim 1, wherein a non-positive or non-finite per-family weight is replaced by a unit weight prior to the combining, such that the trust score is always well-defined."),

    ("17.", "The method of claim 1, wherein the cross-field consistency check evaluates a declarative rule that fires at a configured severity when an antecedent predicate over a first decoded field holds while a consequent predicate over a second decoded field does not, the failing combination being one that the value-range check accepts for each field individually."),

    ("18.", "The method of claim 1, wherein the attestation receipt further comprises a measured hot-path latency in microseconds, a configured latency budget, and a within-budget flag indicating whether the measured latency is within the budget."),

    ("19.", "A system for attesting a decoded telemetry payload, the system comprising one or more processors and memory storing instructions that, when executed, cause the system to perform the method of claim 1."),

    ("20.", "The system of claim 19, wherein the instructions further cause the system to assert, for each structural check failed at the critical severity, that an integer confidence derived from the trust score does not exceed a machine-proved severity-gating bound, and to record a result of the assertion in the formal-property field of the attestation receipt."),

    ("21.", "The system of claim 19, further comprising a deferred core tier that re-derives the five-state combined verdict by independently re-executing both gate tiers over the decoded-payload envelope and that does not rely on the check outcomes reported in the attestation receipt for the re-derived verdict."),

    ("22.", "A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform the method of claim 1."),

    ("23.", "The non-transitory computer-readable medium of claim 22, wherein the instructions further cause the one or more processors to compute the bounded trust score as the exponential of a weighted sum of natural logarithms of reliability values divided by a total weight, to derive an integer confidence therefrom, to assert that the integer confidence does not exceed a machine-proved severity-gating bound for each structural check failed at the critical severity plus a single-unit rounding tolerance, and to record each assertion outcome in the formal-property field of the attestation receipt."),
]

for num, text in claims:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after  = Pt(10)
    p.paragraph_format.line_spacing = Pt(24)
    r_num = p.add_run(num + "  ")
    set_font(r_num, bold=False)
    r_txt = p.add_run(text)
    set_font(r_txt, bold=False)

# ── ABSTRACT ──────────────────────────────────────────────────────────────────
blank()
para("ABSTRACT OF THE DISCLOSURE", bold=True, center=True, space_before=12, space_after=6)
para("A dual-gate edge attestation system verifies a decoded telemetry payload.  A structural "
     "gate executes seven checks — codebook identity, schema, numeric range, size drift, "
     "corruption, cross-field consistency, and a keyed codeword round-trip check that "
     "authenticates the codebook identity used at decode time.  A semantic gate executes six "
     "statistical-coherence checks — rolling Z-score, temporal coherence, sliding Merkle "
     "window, universal intake, ratio stability, and spike detection.  A five-state combined "
     "verdict is derived from their cross-product, including a CONTESTED state for a "
     "structural pass combined with a semantic inconsistency indicating possible forgery.  "
     "Reliability values are combined as a weighted geometric mean so a single hard failure "
     "bounds the trust score by construction.  A runtime monitor asserts a machine-proved "
     "severity-gating theorem after each computation; a sensitivity table ranks failing checks "
     "by a machine-checked duality result.  The trust score, dual-gate verdicts, check "
     "results, formal assertions, and sensitivity table are assembled into a "
     "content-addressable attestation receipt reduced to a SHA-256 content digest.")

# ── OATH / DECLARATION ────────────────────────────────────────────────────────
blank()
para("OATH OR DECLARATION OF INVENTOR(S)", bold=True, center=True, space_before=12, space_after=6)
para("(37 C.F.R. § 1.63 — America Invents Act)", center=True)
blank()
para("The below-named inventor(s) hereby declare(s) that:")
blank()
para("(1)  The application was made or authorized to be made by me/us.")
para("(2)  I/we believe myself/ourselves to be the original inventor(s) of a claimed invention "
     "in the application.")
para("(3)  I/we have reviewed and understand the contents of the above-identified application, "
     "including the claims, as amended by any amendment specifically referred to in this "
     "declaration.")
para("(4)  I/we acknowledge the duty to disclose to the Office all information known to me/us "
     "to be material to patentability as defined in 37 C.F.R. § 1.56.")
para("(5)  Each inventor's residence, mailing address, and citizenship are as stated below.")
blank()

para("Inventor 1:")
blank()
indented_para("Full Legal Name:  James Michael Collins")
indented_para("Mailing Address:  3509 E. 4th St., Russellville, AR  72802")
indented_para("Citizenship:  United States of America")
blank()
indented_para("Signature: _______________________________________   Date: _____________________")
indented_para("Print Name: _____________________________________")
blank()

para("WARNING: Petitioner/applicant is cautioned to avoid submitting personal information in "
     "documents filed in a patent application that may contribute to identity theft.  Personal "
     "information such as social security numbers, bank account numbers, or credit card numbers "
     "(other than a deposit account number) should not be included in a patent application.  "
     "If such personal information is inadvertently submitted, applicant or petitioner may "
     "petition the USPTO to expunge the information from the patent application pursuant to "
     "37 C.F.R. § 1.59.", size_pt=11)

# ── Save ──────────────────────────────────────────────────────────────────────
out_path = "patent-filing/applications/02-verigate-unified.docx"
doc.save(out_path)
print(f"Saved: {out_path}")
