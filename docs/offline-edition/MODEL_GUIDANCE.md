# Model & Hardware Guidance — 48GB Unified Memory (Apple Silicon)

This is guidance for choosing an open-weight model to run locally against
this codebase's regulatory-document drafting workload (long system prompts,
structured JSON output, 2–6 paragraph technical narrative). It is not a
benchmark run on your specific hardware — treat the numbers as ballpark
planning figures, not guarantees.

## Memory budget math

Unified memory has to hold: the OS + apps (~4–8GB), the model weights, the
KV cache for context, and headroom so the Mac doesn't start swapping (swap
kills latency badly on these workloads). A safe rule of thumb for a 48GB
machine used interactively (browser, IDE, etc. open alongside):

```
usable-for-model ≈ 48GB - 10GB (OS/apps) ≈ 38GB
```

Quantized model file size roughly maps to RAM needed to run it (plus ~10–20%
overhead for KV cache and framework runtime):

| Quantization | Bits/weight | ~Size multiplier vs FP16 |
|---|---|---|
| Q8 / 8-bit   | 8   | ~0.5×  |
| Q5_K_M       | ~5  | ~0.35× |
| Q4_K_M       | ~4.5 | ~0.3× |

## Recommended tiers

**Best balance for this workload — 8B–14B instruct models, Q5/Q8 quant**
(e.g. Llama 3.1 8B Instruct, Qwen2.5 14B Instruct, Mistral Small). These
comfortably fit with room for a large context window (the document-assist
prompts include site data + knowledge-bank excerpts — budget 4K–8K tokens
of context per request) and run fast enough on Apple Silicon's unified
memory + Metal/MLX acceleration for interactive use (single-digit seconds
per draft, not minutes).

**Higher quality, still comfortable — 30–34B models, Q4_K_M quant**
(e.g. Qwen2.5 32B Instruct). Noticeably better structured-JSON reliability
and regulatory-register writing than the 8–14B tier. Fits in 38GB usable
with a 4-bit quant, but leaves less headroom for a big context window or
running anything else memory-hungry at the same time.

**Do not attempt on 48GB for interactive use** — 70B+ models even at 4-bit
quant (~40GB+) leave no room for KV cache or the rest of the system; expect
swapping and multi-minute latency per request. Reserve 70B-class models for
a machine with substantially more unified memory (96GB+) or for batch/
offline generation where latency doesn't matter.

## Framework recommendation for Apple Silicon

Prefer **MLX** (Apple's own framework) or **Ollama** (which now uses
MLX/Metal acceleration paths on macOS) over generic llama.cpp CPU builds —
both get meaningfully better tokens/sec on M-series unified memory than a
CPU-only path. `mlx_lm.server` is the most direct way to run an
MLX-converted model with an OpenAI-compatible endpoint; Ollama is simpler to
install and manage day-to-day (`ollama pull llama3.1`, `ollama serve`).

## Honest quality expectations vs. the hosted GPT-5 path

- **Regulatory citation precision**: hosted GPT-5 is noticeably more
  reliable at citing the *specific* correct 10 CFR / NUREG / RG section.
  Local 8–14B models will sometimes cite a plausible-sounding but wrong
  section number — always have a qualified reviewer check citations, same
  as the hosted product already recommends, but expect a higher correction
  rate locally.
- **Structured JSON compliance**: the document-assist route requires a
  strict `{draft, confidence, dataUsed, missingData}` JSON object. GPT-5's
  native `response_format: json_object` mode is very reliable; smaller
  local models occasionally emit malformed JSON or wrap it in prose. If you
  see parse failures, try a model explicitly tuned for tool-use/JSON output
  (e.g. Qwen2.5-Instruct family tends to do well here), or add a repair
  step before trusting drafts.
- **Latency**: local first-token latency is typically higher than the
  hosted proxy for the first request after a model load (cold start), then
  comparable-to-slower per token depending on model size and quant. This is
  usually fine for a single interactive user; it will not scale to many
  concurrent users the way the hosted deployment does.
