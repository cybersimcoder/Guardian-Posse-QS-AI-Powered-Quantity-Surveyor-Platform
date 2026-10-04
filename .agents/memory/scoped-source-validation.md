---
name: Scoped source validation
description: Keep package-local type resolution when validating a source slice outside its artifact directory
---

A validation config outside an artifact directory must preserve that package's
module and type resolution context, not merely extend its compiler options.
Missing Node/Vite declarations in such a slice do not establish that the app
needs new dependencies.

**Why:** Moving a narrow validation config under `.local` caused declaration
resolution failures despite those declarations being installed for the artifact.
Preserving package-local type roots made the same source compile without changing
packages or the application.

**How to apply:** Check where the validation config resolves declarations before
installing anything. Validate against the actual source/dependency context being
claimed. A passing slice and passing shared-library build do not establish a full
application build, native target build or signed-in visual acceptance.