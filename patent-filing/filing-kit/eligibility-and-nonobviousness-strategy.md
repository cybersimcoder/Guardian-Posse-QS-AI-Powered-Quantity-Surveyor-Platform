# Eligibility (§101) and non-obviousness (§103) strategy — shared

This file explains the two rejections these applications are most likely to face and how the
drafts are built to withstand them. Each packet's **PART D** applies this to one invention.

> **Where these arguments live matters.** Put the *positive* technical story (problem,
> technical improvement, how it works) in the **specification (PART A)**. Keep the
> *adversarial* prior-art comparison and the Graham analysis in **PART D (prosecution
> support) — NOT in the filed specification.** Characterizing a reference as "prior art" or
> conceding what was "well known" inside the spec can become a binding **admission** that
> hurts you later. The spec should describe *your* system and the problem; save the
> point-by-point distinctions for an office-action response.

---

## § 101 — subject-matter eligibility (Alice/Mayo two-step)

Software, math, and "mental process" inventions draw abstract-idea rejections. The two-step
test (Alice Corp. v. CLS Bank; Mayo v. Prometheus; USPTO 2019 PEG):

- **Step 2A prong 1:** Is a claim *directed to* an abstract idea (a mathematical concept, a
  mental process, or a method of organizing human activity)?
- **Step 2A prong 2:** If so, does the claim **integrate it into a practical application**?
- **Step 2B:** If not, does it add an **inventive concept / significantly more** than the
  abstract idea?

**How these drafts survive it:**
1. **Claim a concrete technical improvement, not the math.** Recite the specific cryptographic
   operations (keyed HMAC over a named tuple, domain-separated Merkle commitment with
   promote-odd, a prevRoot→chainedHead transparency chain), the specific data structures, and
   the *technical effect* (detecting a structurally-valid-but-wrong decode; making run
   deletion detectable; enabling selective disclosure without revealing privileged artifacts).
2. **Tie to a machine/technical environment** where real: edge verifier, content-addressable
   receipt, browser re-verification trusting no server.
3. **Never claim the bare formula.** The drafts explicitly disclaim the classical primitives
   (HMAC, SHA-256, Merkle trees, weighted geometric mean, GSN/SACM notation). The claimed
   matter is always the *specific applied combination*, which is where the practical
   application / inventive concept lives.

**Highest § 101 risk in this portfolio** (flag in each PART D): **#03 (BEM matching —
arguably organizing human activity / mental scoring)**, **#08 (Platt calibration bounds —
mathematical)**, **#10 (Truth Sequence Ω metric — a formula)**. For these, the claims must
foreground the concrete system/technical implementation, and PART D states honestly that the
formula *alone* is not patentable — the system that computes, asserts, and attests it is the
invention. **Lower § 101 risk:** the cryptographic-attestation inventions (#01, #04, #07,
#11, #12) and the runtime-assertion inventions (#05, #06), which recite concrete operations
and effects.

---

## § 103 — non-obviousness (Graham v. John Deere; KSR v. Teleflex)

The Graham factual inquiries:
1. **Scope and content of the prior art.**
2. **Differences** between the prior art and the claims.
3. **Level of ordinary skill** in the art.
4. **Secondary considerations** (objective indicia of non-obviousness).

KSR warns against rigid formalism: a combination of known elements is obvious if it does no
more than yield predictable results. So the non-obviousness story for each invention must
identify a **specific, non-predictable technical reason** the combination is more than the
sum of its parts.

**The recurring non-obviousness theme in this portfolio:** each invention binds together
elements that the art kept *separate*, and the binding closes a **specific failure mode the
separate elements do not address**:
- #01: binding *codebook identity+version+bits* as keyed associated data **at the decode
  boundary** catches a substituted/drifted codebook that still decodes to a structurally
  valid payload — a fault payload-layer signatures and AEAD-of-the-payload do not catch.
- #05/#06: asserting a **machine-proved** theorem at **every runtime computation** and
  embedding the assertion result in a **cryptographically attested** receipt — not a generic
  runtime assertion, and not a static proof divorced from runtime.
- #11/#12: a **fixed compliance-leaf schema** / **per-node grounding ladder** bound by a
  crypto fold to live run evidence — selective disclosure and transplant-detection that
  generic Merkle trees / generic assurance-case tools do not provide.

**Secondary considerations — honesty rule:** only assert objective indicia you can actually
support with evidence. Do **not** fabricate commercial success, industry praise, licensing,
or long-felt-need claims. Where none is yet established, PART D says "none established to
date; may be supported later by [evidence type]." A long-felt-but-unsolved-need argument is
available where the failure mode (e.g. confident-but-wrong edge decode) is genuinely
unaddressed by existing checks — state it as the technical gap, not as market hype.

---

## Practical posture for a pro se applicant

- Expect a first office action with § 101 and/or § 103 rejections; that is normal, not failure.
- Keep **independent claims to 1–2** and **total claims ≤ 20** to avoid excess-claim fees and
  to keep the examination focused.
- Your strongest asset is the **enabling, specific specification** with real source-grounded
  detail — it lets you amend claims to recite concrete technical features when responding.
