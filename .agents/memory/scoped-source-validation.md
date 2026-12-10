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

Build-dependent validation must prepare matching development outputs in the
execution context that will consume them. Do not weaken a freshness refusal or
reuse a historical direct-run pass as current completion evidence.

**Why:** Runtime and dependency context can invalidate a historical local pass,
and a concurrent producer can replace output bytes while a check reads them.

**How to apply:** Coordinate producers with consumers, keep freshness guards
intact, and distinguish stale outputs from checker failures. Use the package's
declared runner. Unsigned inventories never establish signed release or hardware
acceptance.

Preserve a checker's exit-code contract through the actual command launcher.

**Why:** A filtered package-manager execution collapsed a distinct stale-evidence
status into a generic failure; stubbed-runner tests did not expose the change.

**How to apply:** Test status propagation through the installed launcher before
using return codes to authorize preparation. Missing tooling must fail explicitly,
not become permission to rebuild or a successful freshness result.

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

Use raw Node HTTP requests for hostile-Host negative controls, and verify the
request actually delivered the intended authority.

**Why:** In this environment, native fetch normalized an explicitly supplied
Host header back to the URL authority. A rebinding test therefore exercised a
valid local request instead of the intended denial.

**How to apply:** Preserve the endpoint's Host check. Change the fixture's
transport, not its expected denial, and keep browser-origin refusal separate
from socket and Host authorization.