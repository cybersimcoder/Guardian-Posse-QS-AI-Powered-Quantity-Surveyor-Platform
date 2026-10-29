---
name: Engineering hazards
description: Focused runtime, dependency, serialization and source-validation lessons.
---

- [Vitest mock and hook scoping](vitest-mock-hoisting-scoping.md) — hoisted factories and returned cleanup callbacks.
- [API date-time transport](api-wire-datetime-validation.md) — generated Date validators can reject valid HTTP ISO strings; validate the actual wire representation.
- [GHN embedded-script escaping](ghn-script-embedding-pitfall.md) — nested TS/bash/JS templates and runtime heredocs.
- [pdf-parse import](pdf-parse-import.md) — callable v1 versus class-based v2.
- [Nix packaging qualification](nix-packaging-qualification.md) — closure content and managed-install support differ.
- [Python dependency validation](python-dependency-validation.md) — wheel resolution does not prove Nix installation.
- [PDFKit explicit layout](pdfkit-explicit-layout.md) — fixed coordinates can create unexpected overflow pages.
- [Scoped source validation](scoped-source-validation.md) — slice success does not prove a full application build.
- [API date validation](api-date-validation-boundary.md) — PostgreSQL timestamp text and generated Date validators.
- [Drizzle disjunctions](drizzle-raw-disjunction-boundary.md) — group raw OR predicates and retain tenant/state tests.
- [Read-only Git execution](read-only-git-execution-boundary.md) — worktree filters may execute during no-mutation checks.
- [Drizzle BigInt defaults](drizzle-bigint-defaults.md) — raw BigInt can break schema diffing.
- [Structured AI output](structured-ai-output-boundary.md) — HTTP success does not establish usable structured output.
- [Excel leading-equals text](excel-leading-equals-text.md) — force string type for explanatory text starting with an equals sign.
- [Native staging capacity tests](native-staging-capacity-tests.md) — temporary and workspace filesystems have independent space budgets; preserve installation capacity checks.
- [Browser verification boundary](browser-verification-boundary.md) — do not rely on tree shaking to isolate native signature verification from web clients.
