---
name: pdf-parse version + import pattern
description: How to safely import pdf-parse v1 in a tsx/ESM context without ENOENT or "not a function" errors
---

## Rule
Pin to `pdf-parse@1.1.1`. Import via `createRequire(import.meta.url)` pointing at the lib entry point — **not** the package root.

```typescript
const { createRequire } = await import("node:module");
const req = createRequire(import.meta.url);
const pdfParse = req("pdf-parse/lib/pdf-parse.js") as (
  buf: Buffer, opts?: object
) => Promise<{ text: string }>;
const result = await pdfParse(buffer, { max: 0 });
```

**Why:**
- `pdf-parse@2.x` exports a class `PDFParse` (not a callable) — completely different API, requires a browser-like environment.
- `pdf-parse@1.1.1` main `index.js` runs a self-test on import that tries to open `./test/data/05-versions-space.pdf` and throws ENOENT in production/container environments.
- `pdf-parse/lib/pdf-parse.js` is the actual callable — no self-test, no class, works cleanly.
- `createRequire(import.meta.url)` is needed because the api-server uses ESM syntax (`import`), so plain `require()` is not in scope.

**How to apply:**
Any route in `artifacts/api-server/src/routes/` that needs PDF text extraction. The pattern is in `contractor-forensics.ts` — copy it verbatim.
