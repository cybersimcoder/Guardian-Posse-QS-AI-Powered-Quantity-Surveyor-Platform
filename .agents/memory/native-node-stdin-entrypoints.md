---
name: Native field bundle execution
description: Embedded CLI entry points and default OS lookups need execution-path coverage.
---

Node stdin execution supplies an argument vector containing only the executable.
Legacy CommonJS utilities may interpret that shape as permission to run their
standalone CLI, even when loaded inside a module wrapper.

**Why:** A metadata-only field bundle can otherwise activate a configuration
reader or an additional database diagnostic before its intended binding gates.
Wrapping a module does not neutralize a fallback CLI entry condition.

**How to apply:** Give self-contained field bundles an explicit library-loading
contract before loading their dependencies. Test the actual stdin execution
path, including unsupported-host refusal, and require exactly one sanitized
result with no premature configuration or native-command access.

Metadata-only bundles can consume packaging modules solely for passive constants
and schema helpers. Keep native verification dependencies behind their action
entry points, rather than making them new import-time requirements.

**Why:** Strengthening the packaging signature gate broke existing embedded
read-only handoffs when a newly imported validation module was absent from those
otherwise complete bundles.

**How to apply:** Exercise the existing delivered loaders after packaging changes,
not just the new CLI. Keep passive imports usable with native-action modules
unavailable, while requiring the full validation dependency at the guarded action.

Prefer a pure parser/module when an existing native CLI has no safe library
contract; a caller's approval guard cannot contain effects triggered by imports.
Include direct `node -e` and stdin loading in the import-purity check, with
subprocess access denied and no unexpected stdout/stderr. Do not patch a frozen
approved source stage merely to make the legacy entrypoint importable.

Test the normal OS-default path in addition to dependency-injected fixtures,
and exercise the successful diagnostic path through the delivered loader.

**Why:** An injected home directory can conceal a defect in the real OS lookup.
Unsupported-host and syntax checks do not enter the native-success branch.

**How to apply:** Mock the OS lookup's actual return contract without supplying
the optional home override. Run the same guarded inspection through both the
maintained module and its self-contained delivery, keeping native effects mocked.

Native-success fixtures must model target OS filesystem boundaries without
weakening the production ancestry guards.

**Why:** The Linux sandbox can expose a writable root directory even though the
target Mac's root is trusted and non-writable. Using the sandbox's permissions
unchanged can stop every simulated Mac success before the behavior being tested.

**How to apply:** Mock only the foreign OS boundary, retain real test-directory
ownership/mode checks and real metadata changes, and keep unsafe-ancestry refusal
tests separate. Never make an installer accept weaker target ancestry just to
make cloud fixtures pass.

ESM CLI entry detection must account for symlinked launch paths.

**Why:** macOS aliases `/tmp` to `/private/tmp`. Node resolves the ESM module's
URL to the real path but retains the invoked spelling in the argument vector.
A textual URL comparison can silently skip the CLI and exit successfully
without producing its diagnostic report.

**How to apply:** Canonicalize the invoked filename before comparing it with
the module URL. Test a real subprocess launched through a symlinked directory,
not just imported functions, and assert both structured stdout and exit status.

Native parser instrumentation must demonstrate that each relied-on guard actually
ran; a success status cannot override an impossible zero guard counter.

**Why:** A Mac archive review returned populated member observations but a zero
header-guard count, despite passing source-side fixtures. The available evidence
does not establish why the target bypassed the instrumentation.

**How to apply:** Preserve the historical report, distinguish useful byte/header
observations from unproven parsing bounds, and fail closed before extraction or
execution approval. Require a tested counter invariant and target-runtime evidence;
do not attribute the anomaly to a particular Python version without proof.
