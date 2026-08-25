---
name: Ollama model customization boundary
description: Accurate product and installer language for using local Ollama models with LSOA.
---

`ollama pull` downloads a base model; it does not train or fine-tune that model.
Use an Ollama Modelfile for local behavior and prompt customization. For actual model
adaptation, maintain a reviewed instruction dataset, perform LoRA or QLoRA training in
an appropriate external workflow, then import the resulting model artifact through Ollama.

**Why:** Calling a model download "training" is inaccurate and obscures the provenance,
data-governance, evaluation, and reproducibility work that fine-tuning requires.

**How to apply:** Installer output and product documentation should label downloads,
Modelfile customization, and fine-tuning as distinct steps. Fine-tuning instructions
must caution against using credentials, customer records, or regulated data without
approved data governance.