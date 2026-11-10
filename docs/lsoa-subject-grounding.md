# LSOA subject grounding

This change prepares source code; it does not install or activate a release on a
Mac, change model weights, or establish answer-quality acceptance.

## Current scope

Native LSOA and the web console use the same deterministic lexical retrieval and
subject system instructions. They use the existing curated 12-excerpt pack.
Native pack validation and receipt bindings remain in place; the browser also
checks source and pack SHA-256 values before inference. These checks detect
inconsistent bytes, not publisher identity or regulatory authority.

Queries ignore conversational stop words and match whole terms rather than
substrings. Up to four excerpts are ranked with stable tie-breaking. Unmatched
questions explicitly receive no reference context. System instructions request
source IDs, missing-input disclosure, equations and units, and separation of
guidance from executed or approved actions. These are model instructions, not
proof that hallucination or prompt injection is prevented.

The web console exposes the locally available model choice and displays the
exact retrieved excerpts, revision caveats and hashes under each answer.
“Reference context supplied” does not mean the model used every source or that
the answer's claims were independently verified.

No customer documents are ingested or retained by this feature. No cloud
inference fallback is added. Browser inference uses loopback Ollama and refuses
redirects; native inference retains its existing loopback and approved-model
checks. Browser access to Ollama still depends on local browser/Ollama policy.

## Qualification still required

Measure answers on the actual intended model and target hardware, using reviewed
questions and expected source-backed answers. Include nuclear calculations,
CMMC control/evidence distinctions, project controls, GP capabilities, questions
outside the pack, and malicious instructions inside reference material.
Do not score a correct source selection as a correct model answer.

Expand reference material only through explicit source review and provenance
checks. Prepare a Modelfile only for a deliberately selected base model; creating
it is behavior customization, not fine-tuning. Actual weight changes require the
separate governed training and evaluation process.

## Expansion review (no new admissions)

The [source-review guide](lsoa/source-review.md) and
[machine-readable candidate manifest](lsoa/source-review-manifest.json) inventory
specific GP software, CMMC, nuclear and project-controls references for explicit
owner selection. None is added to the runtime pack by this inventory. Existing
source/pack hashes, native receipt bindings, loopback inference and missing-context
instructions remain unchanged. A repository candidate or another product's
approved corpus does not confer LSOA distribution or inference-reference approval.
