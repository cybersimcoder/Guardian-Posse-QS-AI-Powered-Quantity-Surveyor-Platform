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

Validation must run in the workspace execution environment, not assume the
connector sandbox shares its executable paths.

**Why:** A sandbox subprocess returned no exit status or test output while the
same Node tests completed normally through the workspace shell. No status is
not a successful check.

**How to apply:** Use the workspace shell or its documented callback for tests.
For a narrow external source transfer, also compare the transferred file hashes
with the exact bytes tested; sandbox API success alone does not validate code.

Source-derived inventories must be regenerated with every inventoried product's
source present, even when the patch itself touches only a few products.

**Why:** A sparse canonical checkout produced a self-consistent catalogue and a
passing freshness check while silently dropping unrelated destinations from
omitted products.

**How to apply:** Expand the checkout first, then compare stable inventory IDs
before and after regeneration. A passing drift check alone does not establish
complete source coverage.

Read Vite environment variables through direct `import.meta.env.NAME` accesses
when testing configurable native navigation.

**Why:** Whole-object environment access with a TypeScript cast was transformed
into static hosted values in this toolchain and ignored `vi.stubEnv` overrides;
direct property access preserved the intended test behavior.

**How to apply:** Test both launcher configuration and missing-address recovery,
and distinguish the transform's behavior from an application logic failure.