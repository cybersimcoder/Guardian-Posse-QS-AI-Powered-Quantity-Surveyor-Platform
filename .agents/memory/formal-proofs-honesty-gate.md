---
name: Formal proofs honesty gate
description: How the "machine-checked, sorry-free" claim is auto-enforced across both sorry-free sessions, plus the Isabelle2025 traps that surface when a never-kernel-checked theory is first built.
---

## Sorry-free sessions are gated; LeapA/LeapB are not
`formal/ROOT` separates the honesty-critical sorry-free sessions from the research frontier:
- `LegalVerify_Compliance` (LCRA_Properties, Calibration_Properties, Compliance_Bundle_Properties, Assurance_Case_Properties, Calibration_Certification) — Verified Legal AI proofs the product publicly calls "machine-checked". Sorry-free, gated.
- `VeriGate_Trust` (VeriGate/VTS_Properties) — the VTS combiner "machine-checked" claim, split into its OWN sorry-free session so it can be gated WITHOUT pulling in LeapA/LeapB. Also sorry-free, gated.
- LeapA/LeapB — **intentionally** carry `sorry` markers (the funded research frontier). Do NOT gate these on sorry.

The `proofs` gate kernel-builds BOTH sorry-free sessions (its banner reads "Sessions LegalVerify_Compliance, VeriGate_Trust — 6 honesty-critical theories"). HONESTY_THEORIES in the script lists all 6.

**Why split:** the public "machine-checked" claim is only about those two sorry-free sets. A sorry-fail gate over the whole ROOT would false-fail on the deliberate LeapA/LeapB sorrys.

## The gate: `proofs` validation → `scripts/src/check-formal-proofs.ts`
Registered validation command `proofs` = `pnpm --filter @workspace/scripts run proofs:check`.
Two layers:
1. **Source audit (always, no toolchain):** strips Isabelle `(* *)` comments (nested) + cartouches `‹›`/`\<open>\<close>`, then fails on any `sorry`/`oops` token or a `quick_and_dirty` toggle. This is what catches "someone swapped a real proof for sorry while still claiming machine-checked". Comment-stripping is essential — every honesty theory literally contains the prose "No sorry in this file".
2. **Kernel build (fail-closed by default; runs only when Isabelle is present):** `isabelle build -d formal -o quick_and_dirty=false LegalVerify_Compliance VeriGate_Trust`; fails on compile error or remaining sorry oracle. The session imports `Complex_Main` (not HOL-Analysis) to stay light enough for a per-change gate (~30s).

### Isabelle removed from the Nix env (deployment image size)
Isabelle (~1.5–2 GB) was the dominant contributor to the >8 GiB deploy-image failure, so it was **removed from `replit.nix`** (via package-management `uninstallSystemDependencies`). Consequences for the gate:
- The kernel build's default remains **fail-closed** (missing toolchain = error, NOT silent pass) — a first code review REJECTED a silent skip, and that default is preserved in the code.
- The project's `proofs:check` now exports **`PROOFS_ALLOW_MISSING_ISABELLE=1`**, which downgrades the absent-Isabelle case to **PASS (source-audit only)** while LOUDLY printing that the kernel check was SKIPPED — it never reports the proofs as machine-checked when they weren't. The strict default still applies to anyone running the raw script without the flag.
- **Why honest:** the public claims (Certification.tsx etc.) say the `.thy` files are "sorry-free" and "machine-checkable by any standard Isabelle/HOL installation" — claims about the published artifacts, not about running Isabelle in prod. Removing the toolchain from the env does not falsify them. The source audit still runs continuously so a `sorry` can't creep in.
- For renewed kernel checks, prefer a separately verified build-only toolchain staged outside published images and checkpoints. Do not restore Isabelle as a global deployment dependency merely to run proofs.

## In-code math symbols MUST be ASCII `\<...>` notation, not literal Unicode
The biggest trap: literal Unicode math symbols in **code** (types/terms — ⇒ ≤ ⟹ ∧ ∈ ≥ ≠ ∀ ∃ ↔) fail the batch build's lexer with "Inner lexical error at ⇒". Convert every in-code symbol to pure-ASCII bracket notation (`\<Rightarrow>`, `\<le>`, `\<Longrightarrow>`, `\<and>`, `\<in>`, `\<ge>`, `\<noteq>`, `\<forall>`, `\<exists>`, `\<longleftrightarrow>` — note U+2194 ↔ has NO HOL operator, use `\<longleftrightarrow>`). Comments (box-art, Greek, em-dash) can stay Unicode — they're comment-safe. This is NOT a locale issue (env overrides don't fix it; JVM defaults UTF-8 under JEP 400) — only ASCII conversion works.

## These proofs were never kernel-checked before this gate
Making the build mandatory surfaced latent proof bugs (the source-audit-only era never ran the kernel). Lessons when fixing: in `Complex_Main` use `exp_gt_zero` not `exp_pos`; pin numeric literals like `(0::real)`/`(1::real)` so sort inference picks `real` not bare `ord`; `divide_pos_pos`/`zero_less_divide_1_iff`/`divide_less_eq_1_pos` are already `[simp]` (use `by simp`); a theorem with free vars touched only by `\<le>` is sort `ord` (not `preorder`) so `order_trans`/`meson order_trans` fails — add `fixes x :: real` then `by linarith`; for `sum_list (map f xs) \<ge> 0` use `rule sum_list_nonneg` (Groups_List.thy), never `induct` on a compound term.

## Isabelle2025 traps when a never-kernel-checked theory is first built
A theory authored against an older Isabelle (or never kernel-checked) hides three classes of failure until you actually build it; Isabelle ABORTS after a few errors so fix ALL instances of each class, not just the first reported line:
- **Fact-name drift.** Many lemmas were renamed: `exp_le_exp→exp_le_cancel_iff`, `exp_less_exp→exp_less_cancel_iff`, `ln_lt_zero→ln_less_zero`, `ln_le_zero→ln_le_zero_iff`, `ln_le_iff_le_exp→ln_mono`, `exp_lt_one_iff→exp_less_one_iff`; and `le_divide_iff` does NOT exist — use `pos_le_divide_eq` (`0<c ⟹ (a ≤ b/c) = (a*c ≤ b)`). A missing name shows as "Undefined fact"; grep the file for old names before rebuilding.
- **Polymorphic `ln`/`exp`.** A standalone lemma whose vars are touched ONLY by `ln`/`exp` stays sort-polymorphic `'a`, so real-only library lemmas fail with "Cannot generate coercion from 'a to real" (or simp/rule "Failed to apply"). Fix by pinning ONE literal/assumption to real, e.g. `r \<le> (1::real)`, `0 < (eps::real)`, `eps < (1::real)` — that propagates real across the whole statement. Lemmas that use the data type (here `wr_pair = real × real` via list pairs `(w,eps)#rest`) are already pinned; only the abstract helpers need it.
- **`vts_def` if-then-else glue.** When the conclusion is `vts wr = exp(...)`, give the `w_total wr = …` equation to simp as a RULE (`by (simp add: wt_total)`), do NOT `unfolding wt_total`. `unfolding` rewrites the goal but leaves chained positivity facts (`wt_pos : 0 < w_total wr`) in the un-rewritten form, so simp can't refute the `else` branch. As a simp rule both goal and chained facts normalise together. Reuse existing positivity lemmas (e.g. prove `wr_valid wr 1` then `by (rule w_total_pos)`) instead of re-deriving tail-sum nonneg.

## Running the gate under a loaded box
Run via the `proofs` workflow (`restart_workflow("proofs")`), then WAIT for it to reach FINISHED/FAILED before reading — the tsx/node stdout is block-buffered, so a mid-build `refresh_all_logs` shows only the prefix ("2. Isabelle kernel build (mandatory)") with no errors. Do NOT launch a manual `isabelle build` in bash alongside the workflow: two concurrent `poly` builds contend on the same heap and BOTH stall (and a `pkill -f VeriGate_Trust` will match and kill your own build command). With 7 web dev-server workflows also running, a clean VeriGate_Trust build takes ~25-30s but the wrapper-visible wall time is ~3 min.

**How to apply:** adding a new honesty-critical theory means adding it to BOTH the `LegalVerify_Compliance` session in `formal/ROOT` AND the `HONESTY_THEORIES` list in the script. Keep `formal/compliance-manifest.json` `isabelle.honestySession`/`honestyBuild` in sync. Any new symbol typed into code must be ASCII `\<...>` notation.

## Isabelle machine-check PROVENANCE — who may honestly say "machine-checked in Isabelle/HOL"
Historical kernel-check provenance is not derivable from the current source alone. The mandatory kernel build WAS actually run while Isabelle was installed globally. All six original honesty theories were created on/before 2026-06-23; Isabelle was removed from the Nix env on 2026-06-24. On 2026-11-04, an isolated Isabelle2024 build completed all four selected sessions: legal compliance, VeriGate trust, GP_RTOS properties and PCM compositions. A fresh workspace kernel check on 2026-11-06 again completed those same four sessions using the retained build-only Isabelle2024 installation. The new Pi 1 NC2 implementation is not formally verified by those model proofs. The offline evaluation entrypoint also completed the selected kernel and SMT gates end-to-end on 2026-11-04. Proof-step repairs did not weaken theorem statements or add assumptions. These observations exclude the research and attestation-algebra sessions and do not qualify hardware or all patent claims.
- **QUALIFY (say "machine-checked in Isabelle/HOL 2025, sorry-free"):** the 6 gated honesty theories — LCRA_Properties, Calibration_Properties, Compliance_Bundle_Properties (#11), Assurance_Case_Properties (#12), Calibration_Certification, VTS_Properties (#06). They were kernel-built green while Isabelle was present and their proof BODIES are frozen since (only comment edits after). Patent copy for these legitimately says machine-checked; scope it to the collision-resistance/idealization stated in each locale (proves structural binding, NOT SHA-256 hardness), and keep the "Isabelle later removed for 8 GiB deploy limit; not re-runnable in-env but source re-verifiable" note.
- **DO NOT relabel:** AttestationAlgebra_Properties (#28) was created 2026-07-01, AFTER Isabelle's removal → NEVER kernel-checked → stays "machine-checked by SMT (Z3) only". LeapA/LeapB carry deliberate `sorry` → never "machine-checked".
- **Why this matters:** a prior session over-softened #11 to "not kernel-checked / pending independent kernel confirmation" on the mistaken assumption it was never kernel-run. It WAS. Do not re-soften #11 (or the other 5) back to "never kernel-checked". The honest residual gap is an INDEPENDENT (third-party) re-check, not the existence of a kernel check.

## Repeatable installation and hardware evidence

The user requires repeatable hardware-rooted governance and a secured Pi 2.
Treat that as an installation-acceptance requirement, not as a consequence of
formal model proofs. Preserve the working Hub and independent Pi identities.

**Why:** Kernel checking proves modeled statements, not secure boot, measured
execution, private-key custody, live containment, or trustworthy target state.
A source-only pass also cannot demonstrate that an untested proof actually
closes. Never weaken theorem statements or introduce assumptions solely to
obtain a green installation result.

**How to apply:** Keep verified platform-specific proof toolchains separate
from published application images. Require actual kernel results when the
operator requests full verification, and retain a visible failure otherwise.
Qualify Mac/ARM hardware independently; an x86_64 Linux check is not their
acceptance. Preserve patent packets and disclosure records when repairing
executable proof tooling.

## Isabelle session directories and child-process cleanup

Isabelle2024 requires unique declared session directories, even when a build
selects only some sessions. Merely pointing a new session at theories in
another session's directory also fails the parser. A separate evaluation copy
may normalize directory ownership while preserving theory bytes and recording
the exact source inputs.

**Why:** Initial recovery failed before any proof ran because several
sessions shared a directory. Moving only the session declaration exposed an
implicit-directory-use error instead. These are parser/layout failures, not
failed logical statements.

**How to apply:** Use explicit, byte-verified evaluation staging rather than
rewriting disclosure records. Run the Isabelle process manager in its own
process group: otherwise cleanup can terminate the calling shell/checker and
leave only a partial log, without a recorded verdict. Missing final output is
unknown, never success.

## Draft archive provenance

An authorized GitHub draft release may appear in authenticated release
listings but return 404 through the published-tag endpoint.

**Why:** Archive recovery encountered exactly this difference. Digest matching
established consistency with that draft asset, not publisher-signature
verification or an approved production release.

**How to apply:** Retrieve authorized draft assets through the asset API,
validate redirects, do not forward credentials to redirected hosts, and verify
size and digest before extraction. Keep draft archive integrity, supported
native architecture, publisher authenticity, and installed acceptance distinct.

The recovered Linux archive digest was independently matched against the
publisher's archived HTTPS distribution index on 2026-11-04. That index also
supplied the distinct macOS and ARM Linux archive metadata. This is
publisher-HTTPS checksum provenance, not detached-signature verification.

**Why:** The index was accessible while both full and bounded ranged native
archive transfers terminated before completion in this environment. Successful
metadata retrieval therefore cannot stand in for possession of verified bytes.

**How to apply:** Require the complete archive's exact length and digest,
preserve failed preparation as NOT_READY, and keep physical Mac/Pi execution
and hardware-root evidence separate. Never infer delivery from a URL, HTTP
header, partial archive, or a successful simulated downloader test.

## Passing models are not verified code

A green kernel gate covers only the sessions it selects, and those models are
abstract: there is no refinement link to the C harness, which does not itself
enforce the modeled deadline or fail-closed epoch-seal rules. Theories outside
`formal/ROOT` may never have been compiled at all.

**Why:** A trial build found most research-frontier theories fail at parse level.

**How to apply:** Before saying "verified", check that the theory is in a built
session and that the running code enforces the property under a negative test.

**Since then:** the strict kernel gate includes every theory, and the harness
enforces the gate rules under negative tests. Compiling is not the same as
matching patent text: proof labels in an application packet may describe a
stronger property than the theorem of that name. Compare statement by statement
before repeating "proved". Model finite machine values (float32 words) as
finite types; an injective map from reals to strings is inconsistent.

**C harness proofs:** Frama-C/WP and CBMC run through ephemeral nix-shell, not
project dependencies (image size limit). Run the combined runner before
claiming success: per-function runs miss functions with no contract. Heavy
prover runs alongside all project checks have restarted the container.
