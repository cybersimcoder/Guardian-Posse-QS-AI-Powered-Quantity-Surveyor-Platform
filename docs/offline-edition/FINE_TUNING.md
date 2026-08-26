# Fine-Tuning an Open Model on Your Own Mac (MLX-LM)

This describes the tooling this task ships so you can adapt an open-weight
model to this platform's regulatory-document domain. **It does not run a
training job for you.** Fine-tuning needs your own Mac's GPU/unified memory
and your own judgment about training data — both have to happen on your
machine, by you.

## Grounding is not a trained adapter

The LSOA desktop agent's versioned local regulation pack is retrieved at
inference time and placed into a bounded prompt with source identifiers. It
does **not** train, modify, or attest an Ollama model or LoRA adapter. Treat
the displayed excerpts as reference aids, not complete or authoritative text.

Before deploying an actual LoRA adapter, use approved curated training data,
document evaluation results, assign a signed adapter identity, register that
identity in the deployment inventory, and retain a tested rollback path to the
previous approved adapter/base model.

## What's provided

1. `artifacts/api-server/scripts/export-offline-training-data.ts` — pulls
   two datasets out of your local database:
   - `corpus.jsonl` — real regulatory-document text from the Knowledge Bank
     (documents your team has already uploaded).
   - `prompts.jsonl` — every document-type/section prompt template the
     Document Assist feature currently uses (system + user message, **no
     completion** — see the honesty note below).
2. `scripts/offline/mlx-lora-finetune.sh` — a thin wrapper around MLX-LM's
   LoRA fine-tune CLI with sane defaults for an 8–14B base model on 48GB
   unified memory. You run this yourself, locally, once you have training
   data you're confident in.

## Step 1 — Export what the database actually has

```bash
pnpm --filter @workspace/api-server run export:offline-training-data -- --out ./export
```

This writes `./export/corpus.jsonl` and `./export/prompts.jsonl`.

## Step 2 — Understand the honesty boundary before training

**`prompts.jsonl` has no labeled answers.** This codebase does not persist
AI-drafted section text anywhere durable — by design, a human reviews and
edits every AI draft before it becomes part of a real submittal, and only
draft *metadata* (confidence, doc type, section, timestamp) is written to
the audit log, not the draft text itself. So there is no ready-made
"prompt → ideal completion" dataset sitting in the database to export.

To build a real supervised fine-tuning set, you need to pair these prompts
(or your own similar prompts) with completions **you trust** — for example:

- Final, reviewed sections from real submittals your organization has
  already produced (redact anything sensitive/site-specific you don't want
  memorized by the model).
- A batch of drafts you've generated with the hosted GPT-5 path and then
  manually reviewed and corrected — this is a legitimate way to distill a
  larger model's writing style into a smaller local one, as long as a human
  actually reviewed each one before it goes in the training set.

Format each pair as one line of JSON in the same `messages` shape as
`prompts.jsonl`, adding the assistant turn:

```json
{"messages": [
  {"role": "system", "content": "...same SYSTEM prompt..."},
  {"role": "user", "content": "...same user prompt..."},
  {"role": "assistant", "content": "{\"draft\": \"...your reviewed text...\", \"confidence\": \"high\", \"dataUsed\": [...], \"missingData\": [...]}"}
]}
```

`corpus.jsonl` (real Knowledge Bank text) is safe to use directly for
unsupervised continued pre-training / domain adaptation — no synthetic
labels involved, just exposing the model to more real regulatory-document
text so it "sounds like" the domain.

## Step 3 — Install MLX-LM

```bash
pip install mlx-lm
```

## Step 4 — Run the fine-tune

```bash
chmod +x scripts/offline/mlx-lora-finetune.sh
./scripts/offline/mlx-lora-finetune.sh \
  --model mlx-community/Meta-Llama-3.1-8B-Instruct-4bit \
  --data ./export/finetune \
  --iters 600
```

(`--data` should point at a directory containing `train.jsonl` and
`valid.jsonl` — see the script's `--help` for the full option list and how
it splits/validates your JSONL files before handing them to `mlx_lm.lora`.)

This is a **LoRA** fine-tune (trains a small set of adapter weights, not the
full model) — it's the practical choice on a laptop: faster, needs far less
memory than full fine-tuning, and produces a small adapter file you can
apply on top of the base model.

## Step 5 — Use the fine-tuned adapter

```bash
mlx_lm.server --model mlx-community/Meta-Llama-3.1-8B-Instruct-4bit \
  --adapter-path ./export/finetune/adapters --port 8080
```

Then point this edition at it:

```bash
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:8080/v1
AI_LOCAL_MODEL=mlx-community/Meta-Llama-3.1-8B-Instruct-4bit
```

## What this task did NOT do (explicitly out of scope)

- Did not run a fine-tune. There's no GPU/unified memory available in this
  Replit environment representative of your Mac, and the task's own
  clarified scope excludes it — the training run has to happen on your own
  hardware.
- Did not verify the LoRA script end-to-end on real MLX-LM output, since
  that also requires running it locally. Treat it as a documented starting
  point; the `mlx_lm.lora` CLI flags it wraps are current as of MLX-LM's
  published docs at the time of writing, but MLX-LM moves fast — check
  `mlx_lm.lora --help` against the script if something doesn't match.
- Did not fabricate a "training dataset" of AI-drafted completions. See the
  honesty boundary above.
