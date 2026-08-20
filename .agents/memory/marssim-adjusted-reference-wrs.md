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