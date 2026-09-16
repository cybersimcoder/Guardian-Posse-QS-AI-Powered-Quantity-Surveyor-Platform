---
name: MARSSIM adjusted-reference WRS guidance
description: Regulatory-status and statistical-method guardrails for the MARSSIM/DCGL calculators.
---

For one radionuclide, retain raw reference measurements and add its applicable DCGL_W to each reference result before ranking. For multiple unrelated radionuclides, first calculate a unity-rule value at every location, `T = Σ(C_i/DCGL_i)`, preserve negative and zero analytical results, add 1.0 to each reference T, then rank the adjusted-reference and survey T values together.

**Why:** The calculator previously displayed DCGL as an optional EMC-only field, meaning it did not influence the WRS statistic. That makes the statistical comparison inconsistent with the adjusted-reference-background method and hides the transformation reviewers need to audit.

**How to apply:** Preserve raw concentrations, per-RoC fractions, raw T values, adjusted-reference T values, and combined midranks. Never substitute generic catalog limits for approved site DCGLs. Do not derive dose or treat the statistical result as release authorization.

Regulatory citations must not conflate the two manuals: NUREG-1757 Volume 2 Revision 2 is NRC consolidated decommissioning guidance (July 2022). NUREG-1575 / MARSSIM Revision 2 was finalized in 2026; older “draft for public comment” labels are stale after verification against the 2026 Federal Register notice.

**Why:** Treating an unfinalized manual revision as binding, or presenting generic DCGL constants as universally approved limits, would overstate the calculator's regulatory authority.

**How to apply:** Recheck NRC/EPA primary sources when updating citations and distinguish the final 2026 revision from the May 2020 draft PDF.

Evidence displays must distinguish unknown, missing, invalid, and measured-zero values; they are not interchangeable readiness states. Keep a reviewable measurement-level trail for WRS ranks/tie groups, Sign Test ties, screening ratios, and radionuclide-specific mixtures. Sign Test ties are excluded from `n_eff`; require at least four non-tied values before presenting a statistical decision. Do not show spatial coverage unless source coordinates were actually imported, and do not pool results into a cross-radionuclide clearance verdict.

**Why:** A polished aggregate result can conceal data readiness gaps, turn a measured zero into an omitted value, or overstate what a calculator can approve. Exact Sign Test ties carry useful evidence but are excluded from the effective binomial sample size; a low effective sample must not be mislabeled PASS or FAIL.

**How to apply:** Treat calculator evidence as advisory review material, never as a release authorization, dose determination, or mandatory corrective-action trigger. Surface non-spatial status prominently when coordinate evidence is absent. Coordinate imports must use an explicit, validated mapping contract: one unique row for every current measurement ID, `id,latitude,longitude` or `id,x,y`, finite values, and geographic bounds when latitude/longitude is used. Keep spatial coverage withheld for partial, duplicate, unknown, invalid, or out-of-range rows.

Report both rank sums. `W_r` is the observed sum of adjusted-reference ranks and `W_s` is the survey rank sum; verify `W_r + W_s = N(N+1)/2`. The favorable MARSSIM decision is to reject H0 only when `W_r > W_crit`. A zero-variance population is indeterminate.

**Why:** MARSSIM’s worked multi-radionuclide example compares adjusted-reference ranks to the upper boundary. The large-sample equation display calls its calculated boundary `W_r`; using `W_crit` in software avoids confusing the boundary with the observed rank sum.

**How to apply:** Use Appendix critical values for sample sizes covered by the table. Beyond the table, use Equation I-2 without ties and Equation I-3 with tie correction. Test clean, elevated, tied, and multi-RoC fixtures.

Approval-review readiness must remain separate from WRS statistics. Every included radionuclide needs a positive approved DCGL and a value at every reference and survey location. The one location-level multi-RoC WRS outcome does not itself authorize release.

**Why:** Missing DCGLs or measurements make the unity-rule T values incomplete, while a statistical decision does not establish the remaining site, EMC, dose, or regulator acceptance controls.

**How to apply:** Fail closed on missing or non-positive DCGLs and malformed rows. Keep fixed reference datasets immutable and require each user to supply the unique survey dataset for the evaluated unit.

NUREG-1757 Volume 2 Revision 2 Table H.2 values may be offered as an explicitly qualified surface-soil screening basis, never silently labeled as governing site DCGLs. Its footnote permits NUREG/CR-5512 Volume 3 Table 6.91 (`Pcrit = 0.10`) for additional radionuclides when the screening assumptions are met. Combined assay channels require a disclosed allocation or conservative component rule.

**Why:** DCGL applicability depends on the conceptual site model, medium, exposure scenario, decay-chain assumptions, and approved license basis. A technically sourced screening value can still be inapplicable to a specific survey unit.

**How to apply:** Require explicit confirmation before calculating with the screening preset, identify every source and combined-channel rule in the audit report, and continue to accept user-entered approved DCGLs without describing the software as verifying their approval.

A customer-supplied DCGL/screening table may be loaded as the initial calculation preset when its exact values and units are preserved, but missing regulatory provenance must remain visible. A combined workbook channel may inherit a supplied single-isotope value only when the transcription rule is disclosed.

**Why:** A supplied operational limit can complete the calculation without proving that the limit is regulator-approved or valid for every site scenario.

**How to apply:** Label it “user-supplied fixed screening levels,” retain editable manual fields and qualified NRC alternatives, and carry the provenance limitation into every printed report.