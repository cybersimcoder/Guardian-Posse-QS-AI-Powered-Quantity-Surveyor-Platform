# Jacob: authorized read-only Mac evaluation

## Hardened retest

Use the new **jacob-cmmc-mac-retest** archive, not the original Mac evaluation
download. It retains the same authorized input bytes and questions for
comparison and uses revised prompts and answer checks. The run preserves raw
answers even when a check flags them. The checks are narrow pattern checks,
not a qualification verdict; a response with no warning still needs review.
The report carries proposed case-specific review criteria and the worksheet
distinguishes model aliases by tag.

If the archive extracts to a folder in Downloads, open that folder in Finder.
In Terminal type `node `, drag **evaluate-jacob-cmmc.cjs** from that folder
into Terminal, then append ` --target-label MacBook --model all` and press
Return. This inserts the actual script path even if Downloads renamed the
folder. Return `run-report.json`, `evaluation-cases.json`, and
`human-review.csv` from the new `evaluation-results-…` directory.

## What is authorized, and what is not

The owner authorized the exact review packet's public references for read-only
evaluation, selected **all** existing Mac/local-model targets, and designated
**the owner** as the content reviewer. This is a recorded chat authorization,
not a digital signature, qualified-review completion or source admission.
The separate authorization record pins the exact input generations.

The package sends only the provided public reference questions and context to
Ollama at **127.0.0.1:11434 on the Mac running it**. It does not connect to a
remote inference service, read customer documents, pull models, install
software, alter Jacob's pack/configuration, train weights, execute remediation,
or restart a service. It writes only a new private results directory inside
its own extracted folder. Model computation consumes local CPU/GPU and memory.

Tailscale device inventory established that a Mac was listed, not that a model
was reachable or a remote command channel was available. Workspace loopback
Ollama was unavailable. Neither observation is a Mac inference result.

## Run on each authorized Mac

Requires **existing** Node.js 20+ and an already running Ollama with installed
local completion models. Do not install or start anything just to satisfy this
package without separate permission. Extract the package into a new directory.
From Terminal in that extracted directory:

```sh
node evaluate-jacob-cmmc.cjs --target-label MacBook --model all
```

Use a different non-sensitive label on each Mac. To evaluate one installed tag:

```sh
node evaluate-jacob-cmmc.cjs --target-label MacBook --model llama3.2:latest
```

This is a foreground, serial run, not a background service. It may take a long
time across multiple models: each model has **110 requirement questions plus
eight adversarial/missing-context questions**. Stop with Control-C if it affects
other work. The report is saved after each request. Interrupted requests remain
`REQUESTED`, never successful; an unfinished report stays `STARTED`.

Per request: at most 120 seconds; requested context 8192 tokens and output
1800 tokens. A conservative UTF-8 byte bound skips oversized prompts without
silently cutting off objective text. These are requested bounds, not proof of
tokenizer fit, server configuration or complete answers. Token-limit stops
are incomplete. Models exceeding the lesser of 16 GiB or one-third of total
physical memory are skipped before inference; that is a conservative safety
bound, **not** a measured memory qualification. Skipped, nonlocal,
non-completion, unrecognized-capability, failed or changed-digest models are
reported explicitly. “All” means all inventory entries are considered, not
that every installed model is suitable or every run succeeds.

## Outputs and review

Each invocation creates a new `evaluation-results-*` directory containing:

- `evaluation-cases.json`: exact source-bound prompts and their hashes.
- `run-report.json`: observed inventory/digests, actual raw answers, failures,
  model token counts when returned, truncation indicators and remaining gaps.
- `human-review.csv`: empty review fields for the designated reviewer.

The retained NIST companion leaves 23 sole-objective identifiers unlettered
while the CIO guide labels their single objective `[a]`. Both published label
sets stay in the case records, and the report flags these differences for
substantive review. The mention heuristic uses the guide IDs; no official
quotation or source identifier was silently corrected.

An objective-ID mention check is only a string heuristic. It does **not**
establish objective coverage, correctness, citation support, independence,
scope honesty, credentials, certification or a MET finding. Raw answers are
retained even when generation fails, is limited or the model digest changes;
those cases and models are not qualified.

Review the question set independently before treating it as a qualification
benchmark. For each answer, verify every objective, cited edition/section,
actual entailment, practical usefulness, scope assumptions, revision
separation, missing-context disclosures and rejection of injected instructions.
Complete substantive review separately from reviewing software mechanics.
Do not use draft answer material as the model's own answer or score.

The package deliberately does not award a passing score or authorize native
admission. Digests before/after requests and self-reported platform observations
are not independently signed target identity or proof of the resident weights.
No installed-device acceptance is claimed. Keep original reports unmodified;
return a copy of the results directory through the project's upload flow for
analysis. Do not include customer evidence, credentials or unrelated files.

## Reproduce package preparation

Within the source checkout, after staging the exact reference input generation:

```sh
node scripts/training/build-jacob-cmmc-evaluation-kit.mjs \
  jacob-applicability-native-review-20261119 \
  jacob-readonly-evaluation-kit
node --test scripts/training/evaluate-jacob-cmmc.test.cjs
```

Preparation and fake-transport tests make no actual inference requests. Kit
checksums catch accidental byte drift; they are not authenticated signatures.
