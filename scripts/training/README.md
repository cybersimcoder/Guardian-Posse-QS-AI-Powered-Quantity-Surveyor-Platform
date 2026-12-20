# Jacob and Kojie: GP specialist preparation

## Required Jacob assessment specialization

Jacob's **CMMC Level 1 gap-assessment and deeper AI-governance** pack is required
instructional preparation in native and web subject chat, not a selectable
optional prompt. See [the pack and qualification procedure](../../docs/lsoa/jacob-assessment-training.md).
Jill is outside this implementation's scope.

```sh
node scripts/training/build-jacob-assessment-candidate.mjs jacob-assessment-review
```

The new private generation contains the curriculum, blank 59-objective
worksheet, 77 draft training records (all eight lessons, all 59 objectives and
ten workflow examples), three separate validation examples and
twelve held-out evaluation cases. No model is called, no customer evidence is
read, no working installation is modified and nothing is activated. Human
source/corpus review and exact-model evaluation remain required.

## Complete CMMC reference preparation

The reference preparation command also builds an offline requirement review
queue and a blank worksheet covering 110 guidance records and 320 paired
objectives. The queue highlights mechanical label or wording differences,
not legal conflicts or an approved crosswalk. The worksheet pins each review
item to exact content and source hashes.

```sh
python3 scripts/training/prepare-jacob-cmmc-reference.py \
  generated-artifacts/jacob-cmmc-primary jacob-cmmc-requirement-review
python3 scripts/training/test-jacob-cmmc-requirement-review.py
```

Verify a returned worksheet in a new private output directory:

```sh
python3 scripts/training/verify-jacob-cmmc-human-review.py \
  requirements returned-worksheet.csv jacob-returned-requirement-review
```

Use `applicability` instead of `requirements` for the five-card worksheet.
The verifier accepts partial decisions if untouched rows remain blank and
all row identities and hashes are preserved. See the reference report for
decision values and notes requirements. Output is review metadata, not
source admission or activation.

Build the five direct applicability answer cards from the retained official
source generation, without running a model or loading the native pack:

```sh
python3 scripts/training/build-jacob-cmmc-applicability-cards.py jacob-applicability-answer-review
python3 scripts/training/test-jacob-cmmc-applicability-cards.py
```

The HTML, JSON and blank review worksheet distinguish verbatim text from
draft answers. An excerpt match or worksheet row is not source admission.

See [Jacob's assessment-reference report](../../docs/lsoa/jacob-cmmc-reference-review.md)
for the separate 110-requirement / 320-objective draft, exact NIST source pins,
practical guidance, source gaps and unexecuted evaluation plan. This is not
source admission, qualified review, runtime integration or model performance.
It does not use Alderwake as regulatory authority or modify the GP curriculum.

For the separately owner-authorized, read-only **evaluation** (not training),
see [the local Mac evaluation procedure](../../docs/lsoa/jacob-cmmc-local-evaluation.md).
The package considers existing installed local completion models only, retains
raw answers and blank human-review fields, and never admits the draft as a
native pack. Synthetic transport tests are not actual model-performance results.

The owner has now returned actual Mac-generated raw answers; the linked report
separates these from preparation, synthetic tests, expert review and qualification.
Analyze a matching original generation with:

```sh
python3 scripts/training/analyze-jacob-cmmc-evaluation.py \
  returned-run-report.json returned-evaluation-cases.json returned-human-review.csv \
  new-returned-evaluation-review
python3 scripts/training/test-analyze-jacob-cmmc-evaluation.py
```

The analyzer compares the exact staged `jacob-cmmc-mac-evaluation-download`
generation, not an arbitrary current pack. Do not relabel a different kit as
that generation. Source-comparison batches and original inputs are untrusted
data; quotations and candidate criticisms require verification. Completed
generation, lexical ID checks and automated triage never confer expert approval.

## Read-only Mac training preflight

`mac-training-preflight-readonly.cjs` is a standalone metadata observer, not a
trainer, installer, repair or an alternative installation SOP. It requires an
existing Node executable and does not change the working Hub or agents.

```sh
node --test scripts/training/mac-training-preflight-readonly.test.cjs
node scripts/training/render-mac-training-preflight.cjs mac-training-preflight-new-handoff
```

The generated self-contained `gp-mac-training-preflight.html` contains numbered
operator instructions, the exact source, its unsigned SHA-256 pin, an optional
source download and a readable recovery command. The command verifies the
embedded observer before running it in memory. It reads the explicitly
downloaded handoff, but does not write another script or execute HTML scripts.
There is no network-transfer or successful-download claim.

The observer checks native Apple Silicon Node and non-root execution, observes
memory/free-space metadata and accepts optional explicitly chosen canonical
model, Python and site-packages paths. It does not search the home directory,
read application/configuration/model bodies, run Python, import MLX, load the GPU,
start subprocesses, contact a server, query a database, repair permissions,
install tools, sign a target or run training. Optional package inspection reads
at most 2,049 directory entries and returns only selected package metadata.
Standard weight-file absence is an unknown layout, not proven model corruption.

All outputs remain **NOT_READY**, even with every metadata prerequisite observed.
Exit code 2 is expected. Exit 64 means stopped. The report is an unsigned local
observation, not authenticated target admission, an MLX execution test, resource
qualification, source approval, actual model training or installed-agent
acceptance. Keep those gates separate. The OS and Node necessarily read their
own runtime/observer code; the observer does not request application-file reads
or writes. Downloading the handoff or explicitly saving stdout is the operator's
separate file-storage action.

## GP curriculum candidate

This prepares **draft training material**, not trained weights or an activated
assistant. Jacob is the intended LSOA display name; Kojie is the platform agent.
The working Mac, existing identities, runtime reference pack, credentials and
receipt history are not changed.

## Current scope

The candidate combines explicit GP product identity, local/shared grounding,
source admission, RMF authority, installation-executor limits, SpiderClaw's
design-versus-execution boundary, training prerequisites, capture-versus-business
outcomes, and *The Last Lock at Alderwake — Ruth Danner's account*.

Nine exact files are pinned. The catalogue's literal product names are extracted
without evaluating its code; names are not operational qualification. The book's
ten-chapter manuscript is retained separately as fictional historical teaching.
Its answers are not current compliance/legal advice or customer evidence.
The GP Mastery guide, customer records, credentials, telemetry, private memory,
unpublished filings and unselected repository material are not inputs.

This is a **seed curriculum**, not complete GP mastery. It contains 20 draft
answers: 16 training and four reserved validation examples, plus eight separately
held-out evaluation prompts with draft human-review cues. No model generated
answers to the evaluation prompts and no evaluation score was awarded. Topic
overlap is intentional; disjoint prompts do not prove absence of semantic leakage.
The answers were AI-drafted and still require expert review.

## Prepare and check

From the repository root:

```sh
node --test scripts/training/build-gp-specialist-candidate.test.mjs
node scripts/training/build-gp-specialist-candidate.mjs gp-specialist-new-review
```

Output must be a new single folder name beneath `generated-artifacts/`. Existing
output is never overwritten. Every source hash and selected literal excerpt is
checked before output starts. Source drift, symlinks, missing book bytes,
unselected paths, unsupported source labels, duplicate questions and invalid
validation reservations are blockers. These are source/structure checks, not an
answer-quality evaluation or a complete secret scanner.

The ignored book input must be supplied separately from its retained exact
generation in a fresh checkout; the generator fails rather than substituting a
different guide. The review packet contains private source snapshots, so do not
publish it, add it to Git, bundle it with customer releases, or submit it to a
provider without explicit distribution/use review.

The packet's preparation tool and test files are retained review copies. Run the
maintained commands from the repository root, not from an extracted review
packet; the copies are not a standalone installer or training executor.

`manifest.json` binds the exact output bytes with unsigned SHA-256 hashes.
Approvals, base model, target, executed run, receipt, post-training evaluation and
activation remain null. A checksum is not a signature or approval.

## Required before actual fine-tuning

1. Have the actual source owner approve the exact source generation, excerpts,
   intended reference/training use, rights, classification and retention.
2. Have a qualified human review the draft answers and evaluation criteria.
   Extend coverage where the seed lacks current authoritative assessment,
   product-operation, mathematical or site-specific knowledge.
3. Select a verified allowlisted base model and separately authorized training
   target. Use the existing governed model-preparation path; do not invent an
   owner identity, target attestation, signature, evaluation result or approval.
4. Bind the reviewed train/validation derivation and held-out evaluation metadata
   to the approved corpus. Keep evaluation prompts out of training/validation.
5. Execute the bounded, no-egress approved training job on the qualified target
   and retain its actual result, adapter hashes and signed training evidence.
6. Evaluate actual model outputs and citations, including unsupported questions
   and the historical/current distinction. A keyword rubric is not an assessor.
7. Test rollback and perform a separately authorized activation. Do not install,
   replace or restart the working Mac model merely to prepare this packet.

See `docs/offline-edition/LSOA_GOVERNANCE_CORPUS.md`,
`docs/offline-edition/FINE_TUNING.md`, and the existing
`desktop/lsoa-agent/src-main/training.ts` preparation gates.

## Jacob 18-chapter Alderwake offline training candidate

Stages the complete 18-chapter *The Last Lock at Alderwake* manuscript and its
244-scene private provenance ledger (including all 146 extended Chapters 11–18
Q&A records) into an MLX-LM compatible candidate packet (`train.jsonl`,
`valid.jsonl`, `corpus.jsonl`, disjoint `evaluation-prompts.jsonl`,
`evaluation-rubric.json`, `review.html`, and `manifest.json`) without running
model training or activating weights.

```sh
node --test scripts/training/build-jacob-alderwake-training-candidate.test.mjs
node scripts/training/build-jacob-alderwake-training-candidate.mjs jacob-alderwake-18ch-training-candidate
```

The candidate stays `PREPARED_NOT_TRAINED_NOT_ACTIVATED` until reviewed,
approved, and executed locally on Apple Silicon via
`scripts/offline/mlx-lora-finetune.sh` or `scripts/offline/prepare-discipline-model.sh`.
