# Jacob: priority CMMC objective comparisons

**Status: assistant source comparison for review, not substantive human
approval, a finding, a corrected crosswalk, or publication clearance.**

Compare the DoD CIO *CMMC Level 2 Assessment Guide*, v2.13, September 2024
(retained publisher-URL text extraction, not original PDF bytes), with the
official NIST SP 800-171A June 2018 companion CSV. The requirement identifiers
below are section locators; the requirement review queue retains each source's
exact words and labels. Verify the matching authoritative documents before
deciding any row. Under 32 CFR 170.14(c)(3), the Level 2 requirement baseline
is NIST SP 800-171 Revision 2; under 32 CFR 170.24(b)(1) the evidence must
satisfy the applicable objectives. Neither rule authorizes merging or
silently correcting different published objective labels.

## Review first: wording that could change the evidence request

| Guide locator | Observed difference in retained sources | Recommended review treatment |
| --- | --- | --- |
| AC.L2-3.1.4[a]–[c] | The guide asks about defined duties, responsibilities assigned to separate individuals, and privileges granted to separate individuals. The companion adds risk language and frames [c] around separate accounts. | Preserve distinct wording; check duty assignments and privilege grants. Do not assume account separation alone proves separation of duties. |
| AC.L2-3.1.17[a]–[b] | The guide puts authentication under [a] and encryption under [b]; the companion reverses those labels. | Cite the publication with each letter. Keep separate evidence for authentication and encryption, and do not join records on objective letter alone. |
| AC.L2-3.1.21[a]–[c] | The companion says “organizational portable storage devices”; the retained guide passages do not repeat “organizational.” | Check canonical requirement text and applicable scope before giving advice about owner or device categories. Do not infer a device exemption from one source's wording. |
| CM.L2-3.4.4[a]; IA.L2-3.5.4[a] | The sole companion objectives include “each organizational system” and “all network account access,” respectively. The guide phrases the objectives without those quantifiers. | Verify actual in-scope change and account populations. Do not represent sampling as proof of coverage of an entire population. |
| MA.L2-3.7.5[a] | The guide describes MFA being “used” for nonlocal maintenance sessions over external connections; the companion says it is “required.” | Check both enforcement configuration and representative operating evidence. A policy requirement alone is not evidence of use. |
| MP.L2-3.8.7[a]; PS.L2-3.9.1[a] | The companion specifies components “containing CUI” for removable media; the guide text shown does not. For screening, the guide specifies systems “containing CUI,” while the companion objective text shown does not. | Check canonical requirement, the actual Level 2 boundary, and asset categorization under 32 CFR 170.19(c). Do not assume the visible objective fragment independently sets or narrows scope. |
| RA.L2-3.11.2[a]–[e] | The companion expressly refers to systems or applications containing or handling CUI in several objectives; the guide wording shown is shorter. | Confirm the in-scope system and application inventory, defined scan frequency, and evidence of scans at that frequency and when new vulnerabilities are identified. Do not infer scope exclusions from the shorter wording. |

## Next: editorial and other wording differences

The flagged guide entries at 3.1.1[c], 3.1.3[c], 3.1.18[b],
3.1.20[b,d,f], 3.1.22[c,d], 3.2.2[c], 3.5.8[a], 3.9.2[a] and
3.10.2[a–d] include differences in articles, sentence construction,
singular/plural, terms such as “authorization,” and apparent extraction or
companion presentation artifacts. Leave the quoted text unchanged. Check the
surrounding publication rather than assuming the differences are harmless or
changing the literal wording to make the sources match. 3.5.8[a] in particular
ends with “and” in the retained guide extraction; preserve the published
context for the adjoining objective rather than treating it as missing.

For sole objectives, keep the companion's unlettered identifier and the
guide's `[a]` identifier separate. For 3.12.4[h], retain the companion's
published `3.12.4.[h]` as source text, distinct from its indexing alias.

Use these priorities to review the flagged rows first; then check the
remaining objectives, requirement guidance, methods and applicability
separately. No current target observations, evidence of implementation,
contract applicability decisions, or assessor findings are inferred.
