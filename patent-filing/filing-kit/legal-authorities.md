# Controlling legal authorities (verbatim) — §§ 101 / 102 / 103 / 112 / 119(e)

Single source of truth for the law quoted in each packet's **PART D**. Quote from here so the
wording is identical across all 12 applications. **Honesty / accuracy rule:** every quotation
below is reproduced from the controlling statute or opinion to the best of our ability;
**before filing, re-verify each quote and pin-cite against the official source** (uscode.house.gov
for Title 35; the U.S. Reports / Federal Reporter for cases; MPEP on USPTO.gov). These are the
*controlling* authorities — they belong in **PART D (prosecution support) and in office-action
responses, NOT in the filed specification (PART A)**, because conceding what is "well known"
or "prior art" inside the spec can become a binding admission.

> Note on method: these authorities are quoted from the United States Code and the published
> Supreme Court / Federal Circuit opinions directly, not paraphrased by a language model, so the
> filed record stays accurate. The Verified Legal AI is a research aid; a patent filing carries a
> duty of candor (37 CFR 1.56), so statutory text and holdings are taken from primary sources.

---

## 35 U.S.C. § 101 — Inventions patentable
> "Whoever invents or discovers any new and useful process, machine, manufacture, or composition
> of matter, or any new and useful improvement thereof, may obtain a patent therefor, subject to
> the conditions and requirements of this title."

The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract
ideas are not patentable."

## 35 U.S.C. § 102(a) — Novelty; prior art
> "A person shall be entitled to a patent unless— (1) the claimed invention was patented,
> described in a printed publication, or in public use, on sale, or otherwise available to the
> public before the effective filing date of the claimed invention; or (2) the claimed invention
> was described in a patent issued under section 151, or in an application for patent published or
> deemed published under section 122(b), in which the patent or application, as the case may be,
> names another inventor and was effectively filed before the effective filing date of the
> claimed invention."

## 35 U.S.C. § 102(b)(1) — Inventor's own-disclosure grace period (1 year)
> "A disclosure made 1 year or less before the effective filing date of a claimed invention shall
> not be prior art to the claimed invention under subsection (a)(1) if— (A) the disclosure was
> made by the inventor or joint inventor or by another who obtained the subject matter disclosed
> directly or indirectly from the inventor or a joint inventor; or (B) the subject matter
> disclosed had, before such disclosure, been publicly disclosed by the inventor or a joint
> inventor or another who obtained the subject matter disclosed directly or indirectly from the
> inventor or a joint inventor."

**Why this matters here:** the inventor's own public deployments (kojie.works and the public
demos) are within 12 months of these filings, so § 102(b)(1)(A) shields them from being used as
§ 102(a)(1) prior art — **but they must still be disclosed in the IDS** (see
`ids-and-duty-of-candor.md`). The grace period is not a license to omit the disclosure.

## 35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter
> "A patent for a claimed invention may not be obtained, notwithstanding that the claimed
> invention is not identically disclosed as set forth in section 102, if the differences between
> the claimed invention and the prior art are such that the claimed invention as a whole would
> have been obvious before the effective filing date of the claimed invention to a person having
> ordinary skill in the art to which the claimed invention pertains. Patentability shall not be
> negated by the manner in which the invention was made."

## 35 U.S.C. § 112(a) — Written description / enablement / best mode
> "The specification shall contain a written description of the invention, and of the manner and
> process of making and using it, in such full, clear, concise, and exact terms as to enable any
> person skilled in the art to which it pertains, or with which it is most nearly connected, to
> make and use the same, and shall set forth the best mode contemplated by the inventor or joint
> inventor of carrying out the invention."

## 35 U.S.C. § 112(b) — Claims / definiteness
> "The specification shall conclude with one or more claims particularly pointing out and
> distinctly claiming the subject matter which the inventor or a joint inventor regards as the
> invention."

## 35 U.S.C. § 119(e)(1) — Benefit of a provisional application
> "An application for patent filed under section 111(a) or section 363 for an invention disclosed
> in the manner provided in section 112(a) (other than the requirement to disclose the best mode)
> in a provisional application filed under section 111(b), by an inventor or inventors named in
> the provisional application, shall have the same effect, as to such invention, as though filed
> on the date of the provisional application filed under section 111(b), if the application for
> patent filed under section 111(a) or section 363 is filed not later than 12 months after the
> date on which the provisional application was filed …"

For provisionals filed 2026-06-22, the 12-month bar falls on **2027-06-22** (#11/#12 had no
provisional, so no benefit claim — their PART A cross-reference reads "Not applicable.").

---

## Case law for the §101 argument (Alice/Mayo two-step) — legal argument, NOT IDS prior art

**Alice Corp. v. CLS Bank Int'l, 573 U.S. 208 (2014)** — the two-step framework (at 217-18,
quoting Mayo):
> "First, we determine whether the claims at issue are directed to one of those patent-ineligible
> concepts. … If so, we then ask, '[w]hat else is there in the claims before us?' … We have
> described step two of this analysis as a search for an 'inventive concept'—i.e., an element or
> combination of elements that is 'sufficient to ensure that the patent in practice amounts to
> significantly more than a patent upon the [ineligible concept] itself.'"

**Mayo Collaborative Servs. v. Prometheus Labs., Inc., 566 U.S. 66 (2012)** (at 72):
> "to transform an unpatentable law of nature into a patent-eligible application of such a law,
> one must do more than simply state the law of nature while adding the words 'apply it.'"

**Enfish, LLC v. Microsoft Corp., 822 F.3d 1327 (Fed. Cir. 2016)** (at 1335-36) — improvements to
computer functionality are not abstract at step one:
> "the first step in the Alice inquiry … asks whether the focus of the claims is on the specific
> asserted improvement in computer capabilities … or, instead, on a process that qualifies as an
> 'abstract idea' for which computers are invoked merely as a tool."

**DDR Holdings, LLC v. Hotels.com, L.P., 773 F.3d 1245 (Fed. Cir. 2014)** (at 1257) — eligibility
where the claimed solution is:
> "necessarily rooted in computer technology in order to overcome a problem specifically arising
> in the realm of computer networks."

**How to apply (all packets):** argue at Alice step one (Enfish) that the claims are directed to a
*specific technical improvement* — detecting a structurally-valid-but-wrong decode, making run
deletion detectable, enabling selective disclosure without revealing privileged content — not to
the underlying math/idea; and at step two (Alice/Mayo) that the *specific applied combination* is
the inventive concept that is "significantly more." For **#03, #08, #10** (highest §101 risk),
PART D must say honestly that the **formula alone is not patentable** — the system that computes,
asserts, attests, and acts on it is the claimed invention (DDR "rooted in computer technology").

## Case law for the §103 argument (Graham/KSR) — legal argument, NOT IDS prior art

**Graham v. John Deere Co., 383 U.S. 1 (1966)** (at 17-18) — the factual inquiries:
> "Under § 103, the scope and content of the prior art are to be determined; differences between
> the prior art and the claims at issue are to be ascertained; and the level of ordinary skill in
> the pertinent art resolved. Against this background, the obviousness or nonobviousness of the
> subject matter is determined. Such secondary considerations as commercial success, long felt but
> unsolved needs, failure of others, etc., might be utilized to give light to the circumstances
> surrounding the origin of the subject matter sought to be patented."

**KSR Int'l Co. v. Teleflex Inc., 550 U.S. 398 (2007)**:
> (at 416) "The combination of familiar elements according to known methods is likely to be
> obvious when it does no more than yield predictable results."
> (at 421) "A person of ordinary skill is also a person of ordinary creativity, not an automaton."

**How to apply (all packets):** under KSR, each invention must identify a **specific,
non-predictable technical reason** the combination is more than the sum of its parts — namely that
it binds elements the art kept separate so as to close a **specific failure mode** the separate
elements do not address. On Graham factor 4, **only assert secondary considerations you can
evidence**; where none exists, say "none established to date," and raise long-felt-need solely as
the unaddressed technical gap, never as market success (see
`eligibility-and-nonobviousness-strategy.md`).

---

## MPEP cross-references (for office-action responses)
- **MPEP 2106** — patent subject-matter eligibility (the full Alice/Mayo flowchart + 2019 PEG).
- **MPEP 2106.04 / 2106.04(d)** — judicial exceptions; integration into a practical application.
- **MPEP 2106.05** — "significantly more" / the inventive-concept inquiry.
- **MPEP 2141–2143** — the Graham inquiries and the KSR rationales for an obviousness rejection.
- **MPEP 2152–2155** — AIA § 102, including the § 102(b)(1) grace-period exceptions.
