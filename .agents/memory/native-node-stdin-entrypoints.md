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

Test the normal OS-default path in addition to dependency-injected fixtures,
and exercise the successful diagnostic path through the delivered loader.

**Why:** An injected home directory can conceal a defect in the real OS lookup.
Unsupported-host and syntax checks do not enter the native-success branch.

**How to apply:** Mock the OS lookup's actual return contract without supplying
the optional home override. Run the same guarded inspection through both the
maintained module and its self-contained delivery, keeping native effects mocked.
