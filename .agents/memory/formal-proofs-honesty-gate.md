---
name: Formal proofs honesty gate
description: How the "machine-checked, sorry-free" claim is auto-enforced, and why only the LegalVerify session is gated.
---

## Two Isabelle sessions, only one is honesty-gated
`formal/ROOT` defines TWO sessions:
- `NeurPac_Formal` (VeriGate + LeapA + LeapB) — the DARPA research set. LeapA/LeapB **intentionally** carry `sorry` markers (the funded research frontier). Do NOT gate these on sorry.
- `LegalVerify_Compliance` (LCRA_Properties, Calibration_Properties, Compliance_Bundle_Properties, Calibration_Certification) — the honesty-critical Verified Legal AI proofs the product publicly calls "machine-checked". These are sorry-free and ARE gated.

**Why split:** the public claim is only about the LegalVerify trio + Calibration_Certification. Running a sorry-fail gate over the whole ROOT would false-fail on the deliberate LeapA/LeapB sorrys.

## The gate: `proofs` validation → `scripts/src/check-formal-proofs.ts`
Registered validation command `proofs` = `pnpm --filter @workspace/scripts run proofs:check`.
Two layers:
1. **Source audit (always, no toolchain):** strips Isabelle `(* *)` comments (nested) + cartouches `‹›`/`\<open>\<close>`, then fails on any `sorry`/`oops` token or a `quick_and_dirty` toggle. This is what catches "someone swapped a real proof for sorry while still claiming machine-checked". Comment-stripping is essential — every honesty theory literally contains the prose "No sorry in this file".
2. **Kernel build (MANDATORY — actually runs):** `isabelle build -d formal -o quick_and_dirty=false LegalVerify_Compliance`; fails on compile error or remaining sorry oracle. Isabelle IS available in the validation runner, so this is NOT skippable — a first code review REJECTED an optional/skip-on-missing-toolchain version. The session imports `Complex_Main` (not HOL-Analysis) to stay light enough for a per-change gate (~30s).

## In-code math symbols MUST be ASCII `\<...>` notation, not literal Unicode
The biggest trap: literal Unicode math symbols in **code** (types/terms — ⇒ ≤ ⟹ ∧ ∈ ≥ ≠ ∀ ∃ ↔) fail the batch build's lexer with "Inner lexical error at ⇒". Convert every in-code symbol to pure-ASCII bracket notation (`\<Rightarrow>`, `\<le>`, `\<Longrightarrow>`, `\<and>`, `\<in>`, `\<ge>`, `\<noteq>`, `\<forall>`, `\<exists>`, `\<longleftrightarrow>` — note U+2194 ↔ has NO HOL operator, use `\<longleftrightarrow>`). Comments (box-art, Greek, em-dash) can stay Unicode — they're comment-safe. This is NOT a locale issue (env overrides don't fix it; JVM defaults UTF-8 under JEP 400) — only ASCII conversion works.

## These proofs were never kernel-checked before this gate
Making the build mandatory surfaced latent proof bugs (the source-audit-only era never ran the kernel). Lessons when fixing: in `Complex_Main` use `exp_gt_zero` not `exp_pos`; pin numeric literals like `(0::real)`/`(1::real)` so sort inference picks `real` not bare `ord`; `divide_pos_pos`/`zero_less_divide_1_iff`/`divide_less_eq_1_pos` are already `[simp]` (use `by simp`); a theorem with free vars touched only by `\<le>` is sort `ord` (not `preorder`) so `order_trans`/`meson order_trans` fails — add `fixes x :: real` then `by linarith`; for `sum_list (map f xs) \<ge> 0` use `rule sum_list_nonneg` (Groups_List.thy), never `induct` on a compound term.

**Run the gate ONLY via `startValidationRun({commandIds:["proofs"]})`** (~30s). Do NOT run `isabelle build` directly in bash — the process pool holds an fd and bash reports "no output"/hangs.

**How to apply:** adding a new honesty-critical theory means adding it to BOTH the `LegalVerify_Compliance` session in `formal/ROOT` AND the `HONESTY_THEORIES` list in the script. Keep `formal/compliance-manifest.json` `isabelle.honestySession`/`honestyBuild` in sync. Any new symbol typed into code must be ASCII `\<...>` notation.
