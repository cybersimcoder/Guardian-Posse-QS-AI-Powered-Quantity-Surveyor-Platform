---
name: Generated API declaration refresh
description: Code generation and declaration builds are separate in this workspace.
---

After changing the API contract and generating clients, build library
declarations before checking leaf applications when new exports are unresolved.

**Why:** The installed code-generation command runs Orval and output
normalization, but does not itself build library declarations. Runtime tests can
pass against source while API and frontend typechecks still resolve old exports.
General skill guidance claiming code generation always builds declarations did
not match this workspace.

**How to apply:** Inspect the actual package script rather than assuming an
implicit build. Run `pnpm run typecheck:libs` after generation and before leaf
typechecks. Do not hand-edit generated declarations or duplicate missing types.
