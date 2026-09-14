---
name: MARSSIM adjusted-reference WRS guidance
description: Regulatory-status and statistical-method guardrails for the MARSSIM/DCGL calculators.
---

For MARSSIM WRS calculations, retain raw reference-background measurements and create the ranked comparison population by adding the applicable DCGL_W to **each** reference value: `R_adj,i = R_raw,i + DCGL_W`. Do not rank raw reference values against survey measurements, and do not pool rank populations across radionuclides with different DCGLs or measurement distributions. Run the adjusted-reference WRS per radionuclide and keep any mixture/sum-of-fractions decision separate under the approved site model.

**Why:** The calculator previously displayed DCGL as an optional EMC-only field, meaning it did not influence the WRS statistic. That makes the statistical comparison inconsistent with the adjusted-reference-background method and hides the transformation reviewers need to audit.

**How to apply:** Preserve raw and adjusted reference values in UI exports and printed reports. Treat ProUCL/VSP support as a visible import mapping unless a tested vendor integration exists. Do not derive dose, label a single measurement as release clearance, or treat an EMC planning multiplier as an automatic corrective-action rule; those depend on the approved site FSS/LTP.

Regulatory citations must not conflate the two manuals: NUREG-1757 Volume 2 Revision 2 is finalized NRC consolidated decommissioning guidance (July 2022), while NUREG-1575 / MARSSIM Revision 2 must be described as draft guidance unless and until an official final publication is verified.

**Why:** Treating an unfinalized manual revision as binding, or presenting generic DCGL constants as universally approved limits, would overstate the calculator's regulatory authority.

**How to apply:** Recheck NRC primary sources when updating the library. Cite NUREG-1575 Revision 1 as the published MARSSIM statistical method and label any Rev. 2 material accurately.

Evidence displays must distinguish unknown, missing, invalid, and measured-zero values; they are not interchangeable readiness states. Keep a reviewable measurement-level trail for WRS ranks/tie groups, Sign Test ties, screening ratios, and radionuclide-specific mixtures. Sign Test ties are excluded from `n_eff`; require at least four non-tied values before presenting a statistical decision. Do not show spatial coverage unless source coordinates were actually imported, and do not pool results into a cross-radionuclide clearance verdict.

**Why:** A polished aggregate result can conceal data readiness gaps, turn a measured zero into an omitted value, or overstate what a calculator can approve. Exact Sign Test ties carry useful evidence but are excluded from the effective binomial sample size; a low effective sample must not be mislabeled PASS or FAIL.

**How to apply:** Treat calculator evidence as advisory review material, never as a release authorization, dose determination, or mandatory corrective-action trigger. Surface non-spatial status prominently when coordinate evidence is absent. Coordinate imports must use an explicit, validated mapping contract: one unique row for every current measurement ID, `id,latitude,longitude` or `id,x,y`, finite values, and geographic bounds when latitude/longitude is used. Keep spatial coverage withheld for partial, duplicate, unknown, invalid, or out-of-range rows.

When `W_s` is the sum of **survey** ranks in the adjusted-reference combined population, the favorable decision is the lower tail: use `Z_critical = -1.645`, `W_critical = μ_W + Z_criticalσ_W`, and pass only when `W_s ≤ W_critical`. Use the lower-tail p-value. A zero-variance/all-tie population is indeterminate and must not pass.

**Why:** Applying the upper-tail boundary while summing survey ranks reverses the conservative decision direction and can make elevated survey data look favorable.

**How to apply:** Test at least one clearly clean fixture, one elevated fixture, and one all-tied fixture whenever WRS math changes. Label each WRS result as radionuclide-specific.

Approval-review readiness must remain separate from WRS statistics. It requires complete passing per-radionuclide WRS results, a complete mixture sum not greater than 1, no duplicate radionuclide identities, no unresolved EMC exceedance, and explicit confirmation that each effective isotope/DCGL pair is accepted under the approved site basis. Changing isotope identity, override mode, or effective DCGL invalidates that confirmation.

**Why:** A confirmation checkbox detached from the value it approved can remain true after the governing isotope or DCGL changes, falsely presenting an unreviewed basis as accepted.

**How to apply:** Bind or reset site-basis confirmation on every identity/value mutation. Persist all isotope rows and aggregate controls together; never reconstruct a multi-isotope assessment from primary-row-only evidence.