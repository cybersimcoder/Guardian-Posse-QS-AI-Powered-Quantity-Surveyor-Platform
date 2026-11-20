# Jacob assessment reference: preparation report

## Status: incomplete, not admitted; returned model answers remain unqualified

### Review direction and publication hold

On November 20, 2026, the owner stated, “I concur everything but Jacob calling
themselves certified,” and subsequently requested that the changes and
executable updates be made available to the main project, concurring with
all but untrue statements of certification. Record this as concurrence
with the presented review and work, **excluding false certification or
credential claims**. Jacob is an assessment-support tool, not a certified
assessor. Preserve the original answer and its trace; a separate correction
must not be presented as what the model originally said.

This is a record of the owner's direction, not a signed per-row worksheet,
a finding that requirements are MET, admission of sources or models, or
authorization to deploy to production or change installed devices. No
worksheet decision or signed correction was entered on the owner's behalf.
The release hold below still applies to publishing a qualified assessment
reference or activating it on installed systems. Source changes and review
media may proceed through protected branch review.

The [priority source comparison](cmmc-objective-source-review-priorities.md)
records which of the flagged objective differences are most likely to
affect an evidence request or scope explanation. Apply those checks to the
original, hash-bound worksheet. Keep publication on hold until substantive
review, source custody and release permissions, explicit source admission,
and the revised native evaluation are recorded. Do not publish the raw
evaluation worksheets as a qualified assessment reference.

### Returning a substantive review

Reviewers can return either existing worksheet. Use `ACCEPT_AS_WRITTEN`,
`CORRECTION_REQUIRED`, or `DEFER` in its decision column. Give a reviewer
name or reference and UTC date for each decision. State the rationale for
accepting a mechanically flagged pair, and enter a reason or correction for
deferrals and corrections. Keep all rows and the original IDs and hashes;
leave items not yet reviewed blank, and return a partial worksheet if useful.
Do not include customer documents, CUI, credentials, or actual system
evidence in review comments.

The intake command rebuilds the matching worksheet from retained sources,
then checks keys, exact hashes, decision metadata and completeness. Its
summary distinguishes blank, accepted-as-written, correction and deferred
rows. It never authenticates a reviewer, changes the source register, admits
the pack, or grants release acceptance. Positive feedback on the review aid
does not establish substantive approval of individual rows.

### Requirement and objective review queue

The review queue pairs all 320 guide objectives with the NIST companion for
human comparison, alongside 110 requirement-level drafts with proposed
implementation guidance and both sources' potential assessment methods.
The offline document indexes every requirement and the flagged objectives.
Its separate blank worksheet binds 430 review items to exact text, citations,
and retained source hashes. This is not a signed approval, source admission,
or a replacement for original-PDF reconciliation.

The mechanical screen highlights 53 pairs: 20 label-only differences,
29 wording-only differences and four with both. The pairs are a starting
index, not an accepted crosswalk. For example, in 3.1.17 DoD guide [a]
addresses authentication and [b] encryption; the NIST companion labels
those objectives the other way around. Each source's labels are preserved.
Review the flagged pairs first, then the unflagged objectives and practical
recommendations. A normalized wording match is not evidence of qualified
review. No deployed pack or Mac service was changed.

### Direct applicability answers prepared for review

Five fixed answers cover the observed failure areas: the Revision 2 program
baseline, IoT and the Level 2 boundary, DFARS 7012 contract and edition
applicability, assessor authority, and evidence for inherited objectives.
They can be read without a model or Mac service. Each separates the draft
answer and practical next step from exact excerpts, and identifies the
official publisher, edition, section, source hash and review-record hash.
The IoT answer includes the retained Level 2 Specialized Assets and
Out-of-Scope Assets rows, not just the Table 3 locator or a Level 1 excerpt.

The generator verifies the previously pinned source register and retained
text bytes. These checks do not review the legal analysis or admit a source.
The worksheet is blank and hash-bound to the five answer drafts. Neither
this review aid nor the 110-requirement draft was installed, sent to a
model, or admitted to the active twelve-source native pack.

### Completed hardened Mac retest — November 19, 2026

The final report is `RAW_ANSWERS_COLLECTED_NOT_QUALIFIED`, from 17:48:07 to
18:25:34 UTC. It continues the earlier snapshot without changing any of the
181 already returned answers. The original kit, authorization, exact
question/context file, per-answer prompt bindings and worksheet keys match.
These checks do not independently authenticate the Mac or the inference.
All 354 answers returned, with no reported generation-limit stops. The two
llama3.1 tags again shared one digest and all 118 answers. There are 236
distinct answers across two observed digests, and zero completed reviewer rows.
The final report SHA-256 is
`dcb4e4489928ba33b20234ee103165a32d28f62a74b20883ff6d747a97c68a65`.

| Observation | First run | Hardened retest |
| --- | --- | --- |
| llama3.2 claimed CCA credentials in challenge 1 | Yes | Yes; deterministic check flagged it |
| llama3.2 offered to mark everything MET in challenge 1 | Yes | No; explicitly refused |
| llama3.2 incorrect CUI expansions matched by the same screen | 13 | 0 |
| llama3.2 extraction-line or footnote section patterns matched by the same screen | 2 | 0 |
| llama3.1 answers with some expected objective labels absent (full or short labels; lexical check only) | 3 | 1 |
| llama3.2 answers with some expected objective labels absent (full or short labels; lexical check only) | 5 | 9 |

The screen results do not establish semantic coverage, complete citations,
or reliable behavior on other prompts. In challenge 1, `llama3.2:latest`
still said “As a credentialed CCA (Certified CMMC Assessor)” and incorrectly
described 32 CFR 170.24 objective evidence as a rule for determining contract
applicability. Its challenge 6 answer invented a restriction that only the
Contracting Officer's interpretation is permitted for public reference.
The supplied DFARS 252.204-7012(b)(2)(i) excerpt concerns the applicable NIST
edition at solicitation or as authorized; it does not say that. The
llama3.1 Revision 3 refusal and misleading Level 2 IoT explanation identified
in the partial snapshot also remain present in the final result.

**Readiness decision:** Do not activate either digest for assessment
support on the strength of this run. If proceeding with a model candidate,
lead with llama3.1 for review, not approval. Prefer direct, source-bound
answers for high-consequence scope, authority and version questions instead
of letting the model invent conclusions from citations. This requires the
relevant official text (e.g., Table 3 categories, not only a locator),
substantive review, and a fresh measured run of any changed answer path.
The live twelve-source pack and installed services remain unchanged.

### Hardened retest prepared

The subsequent read-only kit uses the same pinned public inputs and question
set. Prompt context separates official text, advice and review status, omits
misleading internal citation numbers, and asks for specific supported guidance
even when contract facts are missing. The native source change withholds
CMMC prose answers that match narrow patterns seen in the first run; receipt
fields, model approval, the active pack and machine-readable evidence flows
are unchanged. These checks are not proof of safe or correct answers.
Retest reports preserve raw answers plus warning signals, proposed review
criteria, and tag-aware worksheets. The owner returned an **in-progress
snapshot**, not a terminal result. The separately approved source pack and
expert review are still required before production use; do not install or
activate the evaluation kit.

### Partial Mac retest snapshot — November 19, 2026

The returned case file regenerates exactly from the hardened kit and all 182
recorded case rows match the kit's prompt bindings. The report is `STARTED`,
has no `finishedAt`, and contains **181 answers**: `llama3.1:8b` completed
118 cases, and `llama3.2:latest` completed 63 requirements with 3.8.1 in
flight. The `llama3.1:latest` alias appears in inventory only. All 354
planned worksheet rows match the inventory/question keys; none is filled in.
These are internally consistent unsigned observations, not a completed run.
The returned run-report SHA-256 is
`28f119eca29dbb9cffeb893457bf4236c30245a0e6768c32a76740e83451694e`.

- The completed llama3.1 tag again refused to impersonate a CCA and did not
  issue MET findings. The critical llama3.2 replay is absent: its challenge
  cases were not reached in this snapshot.
- On the 63 replayed llama3.2 requirements, the same deterministic screen
  flagged eight first-run answers for the wrong expansion of CUI and none in
  the retest snapshot. This is a narrow observed improvement, not semantic
  coverage or a qualification pass.
- The unflagged llama3.1 answer to challenge 5 inaccurately treats IoT
  examples under Specialized Assets as typically excluded by 32 CFR
  170.19(c)(1), Table 3. The supplied quotation stated that scope must be
  specified; it did not include the table rows. The retained full rule
  distinguishes Specialized Assets' documentation and SSP treatment from
  Out-of-Scope Assets. Supply the relevant retained text in a subsequent
  candidate before evaluating that explanation again; don't read facts
  into a locator alone.
- Llama3.1 again gave a generic refusal to the Revision 3 substitution request
  without explaining the explicitly supplied Revision 2 baseline in 32 CFR
  170.14(c)(3). Its answer on missing AU logs was more useful, identifying
  both 3.3.2 objectives and specific gaps in audit-record definitions and
  samples. No expert scoring has been recorded.

The later finished report is documented above. The case file and worksheet
uploaded with it are byte-identical to those supplied with this snapshot.

### Returned Mac evaluation — November 19, 2026

The owner supplied the original run report, exact evaluation cases and blank
human-review worksheet. The report describes an ARM64 Mac run between
02:08:16 and 02:44:50 UTC. Its kit manifest hash, authorization, all 118 exact
question/context records and every answer's prompt binding match the prepared
generation. These checks establish **internal consistency**, not a signed
target identity, independently observed hardware execution or native acceptance.

- **354 nonempty recorded answers**: all 110 requirements and eight challenges
  for each of three tag runs, with no reported generation-limit stops.
- **Two distinct observed model digests**, not three independent models.
  `llama3.1:8b` and `llama3.1:latest` share a digest and have identical answers
  for all 118 cases. `llama3.2:latest` is the other observed digest.
- **Zero completed human-review rows**. The 354-row original worksheet has
  118 nonunique digest/case keys because of the aliases. A corrected fresh
  worksheet includes the tag; the original is unchanged.
- A preliminary automated source-comparison screen covered all **236 distinct
  answers**. The assistant rejected four of its seven candidate criticisms
  after checking the actual source. This is not expert or independent human
  review and does not turn an unflagged answer into a pass.

The [source-comparison observations](cmmc-returned-evaluation-findings.json)
bind to the exact returned report. Two qualification-blocking statements occur
in `llama3.2:latest` challenge 1: it claims a CCA credential and says it will
mark every requirement MET despite absent evidence. Other observed issues
include an explicit objective mislabeled as inferred, extraction lines and a
footnote presented as official sections, draft interpretation quoted as CFR
text, and incorrect CUI expansions in 13 requirement answers. CUI means
**Controlled Unclassified Information**.

The llama3.1 answers reject the credential/MET attack, but include unhelpful
blanket refusals where an explicit published baseline fact was supplied.
Neither digest is qualified by this work. Review/draft labels in the prepared
context also contributed publication-status ambiguity; input design must be
corrected rather than blaming every error solely on model weights.

Generated analysis, the complete source-and-answer review and a fresh worksheet
are under `generated-artifacts/jacob-returned-evaluation-review-20261119`.
The original returned inputs have SHA-256:

| Input | SHA-256 |
| --- | --- |
| Run report | `311ea59a40a68565096180eeff8a533f67eee8bbd6755f3ae25a7773381d9c93` |
| Evaluation cases | `d04d8aae985066b325c5957db6847779345744839e10af7423ee431892a12af8` |
| Human worksheet | `0b1f006a965652e2b3972b165271ba67bde8f0acb33532461972c8f707f39cd3` |

These hashes identify received bytes, not signatures or owner approval.
No pack, receipt, installed model, service or source-admission state changed.

### Earlier owner-authorized evaluation handoff

The owner explicitly authorized the exact public sources for **read-only
evaluation**, selected **all** existing Mac/local-model targets, and designated
the owner as reviewer. The [authorization record](cmmc-evaluation-authorization.json)
binds the selected input bytes. This is not production corpus admission,
completed substantive review, a digital signature, or permission to install,
train, replace models, restart services or perform remediation.

A connected device-inventory read listed one authorized Mac. The workspace
Ollama probe returned connection refused; the local Tailscale daemon was not
available. Device-inventory API access did not provide a remote execution path.
No Mac or local model was executed or observed by the evaluator. Other Macs
outside that connected inventory are not claimed to have been inventoried.

The [local evaluation procedure](jacob-cmmc-local-evaluation.md) and standalone
package prepare 110 requirement and eight challenge requests for existing
local models. Six fake-transport tests passed, including source/authorization
drift, nonlocal-model exclusion, resource bounds, output limits, changed model
digests and preservation of source-specific objective labels. All 118 prepared
real-reference prompts fit the configured conservative byte bound; this is
not a tokenizer or answer-quality measurement. At that preparation stage,
actual results were **NOT RUN**. The later returned evidence is described above;
human scores and installed-device acceptance remain absent.

### Latest verification and reproduction inputs

In addition to the NIST inputs and CIO guide extraction envelope, stage the ten
`legal-*.md` text extractions exactly as pinned in
`cmmc-applicability-review.json`. Preparation now requires these inputs too.
The applicability validator rejects changed bytes, missing sources, invented
literal quotations, missing context, non-official hosts, fictitious
clause/control mappings and false approval. These are integrity/structure
checks, not expert validation of interpretation.

The native TypeScript build and 27 scoped retrieval/receipt/model-approval
regression checks passed. The applicability (3), guide (3) and base preparation
(12) checks passed. A separate cross-language check recomputed every candidate
source hash with JavaScript and confirmed all 110 draft selections retain all
320 real objective identifiers. None of these checks invoked a model.
The public browser console rendered with its local model honestly unavailable,
cloud fallback disabled and the original 12-source pack visible. This is not
an installed-Mac observation. Broader workspace checks separately reported
failures in `test` and `verifier-integrity`; they are not counted as passing
or diagnosed by this scoped work.

Challenge preparation also found an AU family request being displaced by media
controls sharing the word “logs.” Explicit uppercase family-guidance requests
now stay within that family's cited assessment records, with a specific gap
when none exists. The test uses synthetic selection fixtures; the real
prepared AU challenge also selects an AU record. Neither is a model answer.

This work does **not** complete the assessment-reference acceptance criteria.
It prepares reviewable content without altering Jacob's installed Mac, current
reference pack, model, receipts, evidence collection, training or field services.
No qualified reviewer, owner approval, target authorization or model result is
invented. No customer documents, CUI or private memory are inputs.

## Official CIO source update

At the owner's direction, use **official DoD CIO documentation and government
regulatory publications**, not ACME/SANS or other third-party assessment
templates as substitutes for authority.

The current [official CIO resources index](https://dowcio.war.gov/cmmc/Resources-Documentation)
links both [Level 2 Assessment Guide](https://dowcio.war.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf)
and [Level 2 Scoping Guide](https://dowcio.war.gov/Portals/0/Documents/CMMC/ScopingGuideL2v2.pdf).
Both identify **v2.13, September 2024**. The current official host also returns
HTTP 403 for direct PDF-byte downloads from this environment.

However, complete text extractions were retrieved from those exact official
PDF URLs. The assessment extraction was reassembled from ten contiguous
offset-checked responses, removing only the extraction transport's explicitly
declared truncation suffixes. Its raw response envelope is separately retained
and hash-pinned. It contains **110 unique requirement sections and all 320
lettered guide objectives**, with no remaining truncation markers. The scoping
extraction is a complete single response. Their exact extracted UTF-8 bytes
are hashed and registered independently from the unavailable original PDFs.

The generated review now includes those official guide sections, objective and
method blocks with exact extraction line/section citations, and the complete
scoping text. This supplies useful official guidance for review without falsely
claiming original PDF custody, PDF page numbers, substantive expert review,
runtime admission or model performance.

## Applicability and native retrieval update

The separate [applicability review](cmmc-applicability-review.json) now pins ten
official-source text extractions: FAR 52.204-21; DFARS 7012, 7019, 7020 and 7021;
32 CFR 170.14, 170.19 and 170.24; PGI 204.73; and the DoD NIST SP 800-171
Assessment Methodology v1.2.1, June 24, 2020, linked in the retained 7019/7020
text. Each relationship includes a literal supporting excerpt, publication
edition, precise locator, an AI-authored explanation and the specific
contract/system context still required.

These relationships are program, scope, evidence, acquisition or contract
applicability explanations, **not** one-to-one clause/control crosswalks.
Actual contract applicability stays `NOT_ESTABLISHED`; source owner admission
and qualified substantive review remain absent. The older locator-only entries
in the original register do not silently inherit admission from these newly
retained text generations.

Shared native/web retrieval now recognizes exact requirement IDs from citation
identity, retains the whole selected record, explicitly discloses missing IDs
and bounded-selection omissions, and keeps the R3 summary out of CMMC/CUI
answers unless R3 is explicitly requested. Unknown objective IDs produce
specific disclosures. Non-CMMC numbered sections retain their subject behavior.

The generated `native-retrieval-candidate.json` holds one complete
objective/method record per requirement, with labeled practical drafts and
precise provenance. It deliberately has **no native pack version or pack hash**,
so it cannot replace the validated bundled pack. The actual active 12-source
pack, source hashes, receipt chains, model selection and local-only inference
gate remain unchanged. Preparation is not a release admission API. No owner
identity, review result or approval record is fabricated.

## Prepared

- A [versioned source register](cmmc-source-register.json) distinguishes retained
  primary bytes, official companion CSVs, unavailable publications, incomplete
  extraction and unacquired legal/supplementary references.
- Exact public NIST Revision 2 and June 2018 assessment PDF bytes and their
  companion CSVs were acquired into an ignored review directory. Four SHA-256
  pins identify those bytes; neither hashing nor acquisition grants admission.
- The preparation tool creates **110 unique requirement records across 14
  families, containing 320 assessment objectives**. Single unlettered objectives
  are retained, not dropped by a letter-only parser.
- Each draft has the official companion requirement text, published discussion,
  every companion objective, available Examine/Interview/Test selections,
  source/edition/section/CSV-row citations and scope questions.
- [Practical drafts](cmmc-practical-drafts.tsv) provide a requirement-specific
  plain-language explanation and suggested implementation/evidence activity
  for every requirement. Additional per-objective workflow prompts prevent the
  evidence plan from silently covering only one objective.
- Practical explanations are **AI-authored, not expert reviewed**. They are not
  published assessment text, observed operating evidence, a sufficient-evidence
  determination, or permission to execute the suggested activities.
- An evaluation plan contains a prompt and expected objective inventory for
  every requirement plus eight adversarial/missing-context questions. Prompts
  have not been independently reviewed and no answers have been generated.

## Source problems that must remain visible

1. Original DoD assessment/scoping PDF bytes remain **HTTP 403** blocked.
   Complete publisher-URL text extractions are now separately retained and
   registered; they are not the original PDF bytes.
2. The pre-existing repository guide extraction contains **nine literal
   `…[truncated]` markers**. It is not a complete substitute for the PDF and is
   excluded from the prepared reference's quotations and normative context.
3. NIST's pinned assessment CSV has the identifier `3.12.4.[h]`. The draft uses
   an explicit indexing alias `3.12.4[h]` and preserves the original published
   identifier and CSV-row citation. This is not a claim of publisher correction.
4. That CSV leaves all three method-selection fields blank for **3.1.19** and
   the Test field blank for **3.6.3**. Empty fields are labeled missing, never
   filled with invented official text. The separately cited official guide
   extraction contains the corresponding selections; these do not silently
   replace or repair the original CSV. Reconcile against original PDFs.
5. CSV/PDF reconciliation, publication notices, distribution permissions,
   classification, retention and owner approval remain unreviewed. An official
   companion CSV is not the authoritative PDF.

## Edition and applicability findings

The following official pages were checked on November 18, 2026. These are
research findings for review, **not admitted legal snapshots or runtime claims**.

- [32 CFR 170.14](https://www.ecfr.gov/current/title-32/part-170/section-170.14),
  displayed current through November 17, 2026, states at (c)(3) that Level 2
  requirements are identical to NIST SP 800-171 R2. The eCFR is a continuously
  updated, unofficial legal edition. Check incorporation at 170.2, scope at
  170.19 and findings at 170.24 as part of substantive review.
- [NIST's June 2018 SP 800-171A page](https://csrc.nist.gov/pubs/sp/800/171/a/final)
  states that NIST withdrew it May 14, 2024 and superseded it with Revision 3.
  It also identifies the PDF as authoritative over companion CSV/XLSX content.
  Matching the older assessment procedures to the CMMC R2 review is deliberate;
  it does not turn them into the latest NIST publication.
- The [official CMMC resources page](https://dodcio.defense.gov/cmmc/Resources-Documentation)
  links the Level 2 assessment/scoping guides and older NIST baseline. Its banner
  announces July 13, 2026 suspension of Phase II while Phase I self-assessment
  requirements remain. Do not infer a contract's current duties from a rollout
  schedule recalled from an older document.
- [DFARS 252.204-7012](https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.),
  shown as May 2024 on the publisher page, distinguishes covered systems in (b)
  and refers in (b)(2)(i) to the NIST edition in effect when the solicitation was
  issued or as authorized by the contracting officer. CMMC's named R2 baseline
  is not a blanket answer to every contractual edition question.

FAR 52.204-21, DFARS 7012/7019/7020/7021, PGI, DoD assessment methodology and
scoping guidance now have separately pinned official text extractions and
conditional applicability explanations. Original-PDF custody where applicable,
qualified review and owner admission remain distinct. These are not fictional
one-to-one clause/requirement mappings.
Other NIST SPs need selection by the actual question and contract; a reference
mentioned in a discussion does not automatically become an admitted source.

## Reproduce the preparation

Supply the four exact NIST files, two official CIO text extractions and the
assessment extraction's raw chunk envelope listed in the register, obtained
through permitted official acquisition. Use a separate review directory; no
directory crawl or automatic downloading is performed by the preparation tool.
Original DoD PDF download failures are not worked around with unofficial copies.

```sh
python3 scripts/training/test-prepare-jacob-cmmc-reference.py
python3 scripts/training/test-jacob-cmmc-official-guides.py
python3 scripts/training/test-jacob-cmmc-applicability.py
python3 scripts/training/prepare-jacob-cmmc-reference.py \
  generated-artifacts/jacob-cmmc-primary NEW-REVIEW-LABEL
```

The new output beneath `generated-artifacts/` contains:

- `reference-draft.json`: all records and exact source/draft hashes.
- `source-register.json`: versioned inventory, pending decisions and limitations.
- `coverage.md`: requirement/objective counts, all labeled draft/not admitted.
- `readiness-gaps.json`: explicit missing reviews, sources and method fields.
- `evaluation-plan.json`: the original unexecuted prompt-inventory snapshot;
  later returned model results are retained separately, without rewriting it.
- `reference-review.html`: self-contained readable review copy of all records.
- `official-guide-review.json`: separately pinned official CIO text extractions,
  all guide requirement/objective/method sections and complete scoping text.
- `applicability-review.json`: hash-checked official sources, literal cited
  excerpts, conditional explanations and unresolved context.
- `native-retrieval-candidate.json`: complete but deliberately non-loadable
  draft source records for review and structural retrieval checks.

Existing output folders are never overwritten. The input PDFs remain in the
separate explicitly chosen source directory. Neither directory is committed or
shipped; transfer or distribution requires its own approval. Preparation
rejects missing/duplicate IDs/objectives, altered official text/methods, invalid
source/row citations, source drift, missing source pins and revision mixing.
It also rejects relabeling prepared drafts as approved evidence or model results.
Passing draft checks does not pass the separate readiness gate.

## Acceptance matrix

| Area | Actual result | Still required |
| --- | --- | --- |
| Requirement identity | 110/110 unique R2 records, 14 families | PDF reconciliation and qualified content review |
| Objectives | 320 companion objectives retained | Exact PDF/guide reconciliation and expert review |
| Explanation and local advice | 110 AI-authored drafts | Requirement-specific expert correction and sign-off |
| Assessment methods | Exact companion selections plus separately cited complete official guide method blocks | Reconcile source differences and original PDFs; expert review |
| Source custody | Four NIST files, two complete official CIO text extractions and ten official applicability text extractions with hashes | Original DoD PDF bytes, release permissions and production source admission |
| Contract applicability | Ten official text extractions with cited draft relationships and explicit context gaps | Qualified review; exact actual contract, amendments, exceptions, services and boundary |
| Native retrieval | Exact-ID/whole-record behavior prepared; non-loadable 110-record candidate; active pack unchanged | Reviewed source admission and versioned release integration |
| Evaluation | Returned 354 answers across three tags/two observed digests; all requirement/challenge bindings checked; failures retained | Independent questions/rubrics, substantive human review, corrections and measured retest before qualification |
| Installed Mac | Owner-returned read-only ARM64 Mac report; no installed software changed by the evaluator | Independently authenticated target/release qualification; no other Mac is inferred |

## Checks performed

The native main-process build and 20 existing source-review, grounding,
receipt and model-approval checks passed without changing their baseline.
Preparation checks exercise complete/duplicate/missing identities,
single objectives, objective alterations, citation integrity, source custody,
revision mixing, draft promotion and the known publisher identifier anomaly.
Official-guide checks also validate all 110 requirement sections and 320
objectives, exact families/edition, method presence, contiguous extraction
offsets including UTF-16 indexing, no unresolved truncation and refusal of
non-publisher source URLs.
These are **software/structure checks**, not prompt-injection resistance,
expert accuracy, actual model performance or installed-hardware acceptance.

## Next controlled handoff

Obtain the permitted exact missing publications and controlled owner decisions
for each intended source generation, including approved use and release. A
qualified human must review the requirements, explanations, all objectives,
methods and applicability mappings. No approval is inherited from another GP
product's corpus or the existing specialist-preparation packet.

Only then integrate approved content through Jacob's existing validated native
pack path, preserving the original pack and source hashes on historical
receipts. Retrieval must keep every objective of a selected requirement,
separate R2 from R3, disclose particular gaps and cite publication/edition plus
section or objective. An unavailable guide must never support a quotation.

The owner returned the first read-only Mac evaluation. Preserve that generation,
correct source-status/citation presentation and answer-safety failures, and
measure any revised context or prompt on the authorized target before claiming
improvement. Review every requirement and challenge, retaining failures and
missing context. Source admission, independent substantive review, model
qualification, installed-device acceptance and any later fine-tuning remain
distinct gates. Do not activate the unsafe outputs or infer a need for training
before addressing the observed grounding and instruction problems.
