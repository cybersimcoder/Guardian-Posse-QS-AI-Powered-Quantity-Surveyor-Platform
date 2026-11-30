# Jacob Evidence: preserved records and guided preparation

Jacob Evidence is the existing AI Governance Evidence application at
`/ai-governance-evidence/`, not a new database or a migration of customer evidence.
No customer artifacts, notes, project history, routes, or stored evidence are deleted
by this consolidation.

## Navigation and workflow

- **Workspace**: select an authorized project and pilot using the existing scope controls.
- **CMMC**: existing Level 2 collection and evidence-backed self-assessment tools.
- **FedRAMP**: pathway-aware preparation links and explicitly retained Rev5 reference mappings.
- **Ask Jacob**: public, source-linked Level 1, Level 2 and FedRAMP preparation guidance.
- **Reference**: collection/documents, governance review, restricted custody,
  protected connections, evidence workspace, packages and the existing supporting tools.

The guide helps a user draft requests, gather their own evidence and distinguish
what an assessor might examine, interview about, or test. It does not perform an
assessment or confer a CCA credential. Its downloadable request/checklist is a
**draft preparation aid**, not customer evidence. The 110-entry Level 2 catalog is
searchable without presenting its canned platform statuses as customer findings.

## Source coverage and freshness

The shared catalog identifies publisher URLs, editions, selective content-check
dates, locator-only references and legacy material. The checked date is **not**
a complete document review, original-file custody, an immutable admission
receipt, live-law monitoring or model qualification.

Reference areas include the DoD CMMC resource index, Level 1/2 assessment and
scoping guides, applicable FAR/DFARS locators, DoDI 5200.48, hashing guidance and
FedRAMP publisher rules/transition material. Confirm the operative contract,
boundary, edition, objective text and assessment instructions. Guidance cannot
promise exhaustive knowledge of all current regulations.

The November 30, 2026 publisher review found that FedRAMP labels older templates
as legacy and points to its 2026 Consolidated Rules. Do not silently convert an
existing Rev5 package, assume a single mandatory date for every rule, or
substitute CMMC results for a FedRAMP program decision.

## Optional AI questions

`POST /api/evidence/jacob/ask` is authenticated and rate-limited. It validates an
explicit public-question confirmation, framework, topic and optional public
catalog requirement. Unknown/private-context fields are rejected.

Only the typed general question and curated public reference summaries are sent
to the configured OpenAI-compatible provider. No customer project/evidence query,
file attachment, conversation persistence, assessment status write or automatic
provider fallback is added. The existing local-provider resolver remains in
control for installed deployments. Hosted AI usage consumes provider credits.
Users must not paste CUI, FCI, credentials or private material into general chat;
the confirmation is **not** an automated sensitive-data classifier or CUI boundary.

Responses are bounded structured preparation advice with Gather/Examine/
Interview/Test prompts, gaps and source IDs restricted to the supplied catalog.
Unknown citations and malformed outputs fail explicitly. Known source IDs alone
do not prove that an answer is substantively supported. Accuracy, applicability,
exact objective coverage and formal conclusions still require human review.

## Retained FedRAMP exports

The existing control arrays, notes and schedules remain in place. Recorded MET
and other legacy labels are reference values, not accepted customer evidence.
New reference-only Word exports retain the mapping text and notes but omit the
normal implementation/attestation boilerplate. Excel exports preserve existing
cells and add an opening **Reference limits** worksheet. Export generation is not
a fresh assessment, source review, signature or program decision.

## Verification

Frontend tests cover navigation, preserved collection tabs, guide search, all
110 catalog entries, FedRAMP deep linking, draft downloads, public-question
confirmation, selected public context, unavailable responses, actor changes and
request cancellation. Word tests inspect generated document XML to ensure
reference limits survive export.

Backend tests cover strict request shape, complete catalog reference links,
exclusion of canned platform statuses from AI context, unknown citation/authority
claims, structured answers, local-provider handling and explicit failure without
fallback. Workbook tests ensure original mapping cells and notes are unchanged.

No customer evidence is used in these tests. Passing software checks does not
qualify Jacob as a CCA or certify either framework. Signed-in visual review and
real customer workflow acceptance remain distinct from public-page verification.
