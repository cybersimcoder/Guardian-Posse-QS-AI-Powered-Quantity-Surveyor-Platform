---
name: Deployment image size (8 GiB limit)
description: Why this repo's autoscale publish can fail on image size, and the only safe place to slim it.
---

# Deployment image > 8 GiB failures

Autoscale (Cloud Run) publishes fail at the final step with `error: image size is over the limit of 8 GiB`. This is NOT a build/code error — all Vite/api-server builds succeed first; only the final image-size check fails. Diagnose via `getDeploymentBuild({buildId})`; the cause is the very last log line.

## Dominant contributor
`pkgs.isabelle` in `replit.nix` (the formal-proofs honesty gate's theorem prover) bundles its own JRE + ML compiler and is typically **~1.5–2 GB** — the single biggest item and the reason the image crosses 8 GiB. It is dev/CI-only (the `proofs` workflow); production runtime (`node artifacts/api-server/dist/index.mjs`) never needs it. The project's whole identity is formal-proof honesty, so **removing Isabelle is a user decision** (it makes the proofs kernel build auto-skip; source `sorry`-audit still runs). Don't remove it unilaterally.

## Slimming levers (in order of safety, keeping Isabelle)
1. **Strip dev deps + drop `attached_assets` from the published image** — no feature loss. `attached_assets` (~121 MB) is read only by the one-off seed script `ingest-jd-knowledge.ts`, never the runtime server. Dev `dependencies` (sharp, pg, express, drizzle-orm…) stay; only devDeps (vite, vitest, esbuild, tsx, jsdom, @types) and assets leave the image.
2. **Reserved VM** — no image-size limit at all; keeps everything incl. Isabelle. Trade-off: always-on cost. User switches the type in the Publish pane (not editable in code).
3. **Remove Isabelle** — biggest single win, but degrades the proofs gate. User consent required.

## Where dev-dep pruning MUST go (and why agent is blocked)
Pruning must run **after all seven artifact builds finish** — the only such point is the root `[deployment.postBuild]` hook in `.replit`:
```
args = ["bash", "-lc", "pnpm prune --prod || true; rm -rf attached_assets; pnpm store prune"]
```
- **Do NOT** put `pnpm prune --prod` in a per-artifact `production.build` (artifact.toml): build order across artifacts isn't guaranteed, so pruning before another artifact builds deletes `vite`/build tooling and turns a size-only failure into a hard build failure.
- The agent **cannot** edit this: direct `.replit` edits are blocked, and there is no agent callback for the root `[deployment.postBuild]` hook (deployment config callbacks only cover per-artifact `artifact.toml` via `verifyAndReplaceArtifactToml`). The **user** must hand-edit `.replit` (reveal it via Files panel ⋮ → "Show hidden files").

**Why:** keeps the publish on cheaper Autoscale while preserving Isabelle/proofs/RTOS; pruning at the wrong stage is worse than not pruning.
