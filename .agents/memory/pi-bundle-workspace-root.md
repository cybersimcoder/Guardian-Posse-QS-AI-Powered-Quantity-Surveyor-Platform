---
name: Pi bundle _WORKSPACE_ROOT calculation
description: Why process.cwd()+"../.." is correct for the dist-bundle route, and the diagnostic trap that makes it look wrong.
---

## Rule
`_WORKSPACE_ROOT = path.resolve(process.cwd(), "../..")` is correct and must NOT be simplified to just `process.cwd()`.

## Why
pnpm changes CWD to the package directory before running any script. So when the API server runs via `pnpm --filter @workspace/api-server run dev`, `process.cwd()` inside the Node process = `/home/runner/workspace/artifacts/api-server/`. Walking up two levels reaches the monorepo workspace root `/home/runner/workspace/`.

## The diagnostic trap
Running `node -e "process.cwd()"` directly from the shell at workspace root gives `/home/runner/workspace`, making `"../.."` look wrong (it resolves to `/home`). But that test does NOT reflect what the running server sees — pnpm has already changed CWD to the package dir before this code runs.

## How to apply
- Never change `_WORKSPACE_ROOT` without verifying from INSIDE the running server process (e.g. add a temp `console.log(process.cwd())` to the route and check the workflow logs).
- The bundle route is at `artifacts/api-server/src/routes/kojie-hub.ts` near the `_buildPiBundle` function.
- After any change to `_WORKSPACE_ROOT`, test by hitting `GET /api/kojie/pi/dist-bundle` with the `KOJIE_API_KEY` and confirming HTTP 200 + `application/gzip` + size ≥ 20 MB.
