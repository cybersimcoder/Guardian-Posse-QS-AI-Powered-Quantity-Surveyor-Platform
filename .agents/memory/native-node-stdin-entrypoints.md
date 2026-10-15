---
name: Native Node stdin entry points
description: Embedded legacy CLI utilities can execute during a nominal library load.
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
