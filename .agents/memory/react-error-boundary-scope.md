---
name: React error boundary fallback scope trap
description: Error boundary render() fallbacks must only reference symbols actually in scope — Vite/esbuild won't catch undefined JSX components as build errors; they crash silently at runtime.
---

## The rule
Every component or variable used inside an error boundary's `render()` fallback must be verifiably in scope at the top of the file. Vite does NOT type-check during `build` — it transpiles only. An undefined JSX tag compiles fine and blows up at runtime.

**Why:** A broken fallback turns a recoverable Clerk/auth error into a full-page blank: the boundary catches the original error, tries to render the fallback, throws a second error (undefined component), and React can no longer recover — it unmounts the entire tree with no visible output in production.

**How to apply:** Before writing `render() { if (failed) return <SomeFallback /> }`:
1. grep the file for `SomeFallback` to confirm it is actually imported or defined **above** the class.
2. Prefer the simplest possible fallback (`null`, a spinner, or a component already proven to work like `OfflineApp`).
3. Never reconstruct a router tree inside a fallback — it introduces too many dependencies that can themselves fail.

## What happened
`ClerkErrorBoundary` was added to guardian-qs `App.tsx` with a fallback that referenced `<Router />`. The wouter `Router` was imported as `WouterRouter` — `Router` was undefined. In production, Clerk fails with dev keys → boundary caught it → fallback threw ReferenceError → entire app unmounted → blank page for all users on kojie.works.
