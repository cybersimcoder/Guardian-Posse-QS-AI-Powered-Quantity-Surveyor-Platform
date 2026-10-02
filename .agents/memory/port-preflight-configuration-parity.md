---
name: Port preflight configuration parity
description: Why host diagnostics require the same literal configuration contract as startup and must preserve unknown probe states.
---

Read-only host preflights must resolve topology/profile settings under the same precedence and literal-value contract as the actual launcher. Reject unsupported executable shell expressions instead of evaluating them or silently inspecting defaults.

**Why:** A dotenv inspection can disagree with subsequent shell sourcing: an `export` assignment may be missed, and an explicitly empty profile setting may clear an inherited value. That can inspect a different set of listeners from the services actually launched. Supporting arbitrary shell evaluation in a diagnostic would also widen its authority.

**How to apply:** Keep inspection and startup configuration parsing aligned, including empty values, caller overrides, quoting, and unknown command-line flags. Test config parity independently of listener probes. Empty probe output is not proof of a free port when the probe failed or timed out. Missing LAN evidence must remain unknown rather than silently become successful loopback evidence.

Structured listener diagnostics must be parsed as JSON in tests, with exactly
one record per selected service; substring checks for a PID/name are insufficient.
Keep serialized arrays in a separately assigned, quoted shell argument.

**Why:** Physical Mac output contained malformed, duplicated listener records
even though the collision gate remained closed and Linux substring fixtures
passed. Readable-looking diagnostics did not establish a valid data contract.

**How to apply:** Validate complete records, record counts, multiple IPv4/IPv6
owners, and nondefault configured ports. Linux tests with a Darwin probe fixture
are synthetic; retain a separate native-shell acceptance step.