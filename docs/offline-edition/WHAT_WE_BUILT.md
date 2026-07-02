# Offline Edition — What We Just Built

## The problem this solves

The hosted product only works for people on an access whitelist. Nuclear
professionals who aren't on that list couldn't use it at all, even though
they'd benefit from it. This gives you a second way to run the same
software: **entirely on your own Mac, with your own local AI model,
disconnected from Replit's hosted services.**

This is a parallel option, not a change to how the hosted app works or who's
allowed on the whitelist. Nothing about the live, hosted product changed.

## What you can now do

1. **Run the whole app on your Mac.** Clone the code, run your own local
   Postgres database, and start the app — no Replit account or hosted
   database required.
2. **Swap in a local AI model.** Instead of calling OpenAI/Gemini/OpenRouter
   over the internet, the app can send its AI requests to a model running
   on your own machine via Ollama, LM Studio, or MLX (Apple's tool for
   Apple Silicon Macs). One environment variable (`AI_PROVIDER_DEFAULT=local`)
   makes the switch — no other setup needed on the app side.
3. **Get sized model recommendations for your hardware.** With 48GB of
   memory on an M-series Mac, there's guidance on which model sizes will run
   comfortably (roughly 8–14B models) versus which are too large
   (70B+ models won't fit well).
4. **Pull your own data out for fine-tuning.** A script exports the real
   documents your team has uploaded (from the Knowledge Bank) plus the
   prompt templates the "AI Draft" feature uses, so you have a starting
   point if you want to teach a local model your organization's style.
5. **Follow a fine-tuning recipe.** There's a step-by-step guide and a
   ready-to-run script for doing a LoRA fine-tune (a lightweight, laptop-
   friendly way to specialize an open model) using Apple's MLX toolkit.

## What's NOT done yet — please read this before relying on it

- **Every AI-powered feature that speaks the OpenAI chat-completions shape
  has now been switched over** (not just "AI Draft" — all ~24 routes plus
  the vision/tiling/prediction lib helpers now resolve through
  `resolveOpenAICompatEndpoint()`, so `AI_PROVIDER_DEFAULT=local` covers the
  whole app). Two Gemini-SDK-specific pieces are a documented exception:
  the vision-consensus "DataWizard" agent and the RTOS-check advisory
  guidance both call Gemini directly (not the OpenAI-compat shape a local
  server exposes) and already degrade honestly — they mark themselves
  offline/`null` rather than silently failing — when Gemini isn't
  configured, and they behave the same way under local mode. See
  `docs/offline-edition/README.md` for the exact list.
- **The local-model connection has not been tested against a real running
  model.** I don't have a Mac or a model server available in this
  environment, so I verified the code is correct and wired up properly, but
  I have not clicked through it against an actual Ollama/LM Studio
  instance. There's a real chance something small needs adjusting the first
  time you try it (timeout settings, a model-specific quirk). I've also
  filed this as a follow-up: *"Prove the local-model mode actually works
  end-to-end."*
- **There's no ready-made training dataset.** The app doesn't save the text
  of AI drafts anywhere (only that a draft happened, not what it said) —
  that's intentional, since every draft is supposed to be reviewed by a
  human before it's used. So the export script gives you real reference
  documents and prompt templates, but *not* finished example answers. If
  you want to fine-tune, you'll need to supply your own reviewed
  examples — the guide explains exactly how.
- **Fine-tuning itself was not run.** That has to happen on your Mac, using
  its GPU/memory — nothing in this environment can do that.
- **This isn't a double-click Mac app yet.** It's a developer-style local
  setup (run a couple of commands in Terminal), not a packaged, signed
  application you install like normal Mac software.
- **A few features will never work fully offline regardless of the AI
  model**, because they depend on other outside services: voice features,
  phone/SMS integration, and live regulatory data lookups (like nuclear
  data or chemistry reference lookups) still need internet access to those
  specific providers.

## Where to find things

- `docs/offline-edition/README.md` — full setup instructions
- `docs/offline-edition/MODEL_GUIDANCE.md` — which local models fit your Mac
- `docs/offline-edition/FINE_TUNING.md` — the fine-tuning walkthrough
