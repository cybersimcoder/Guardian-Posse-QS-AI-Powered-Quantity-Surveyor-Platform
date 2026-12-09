---
name: Windows Jacob QA handoff
description: Preserve exact-package approval and collect missing Windows evidence without repeating operator review.
---

For an unchanged Windows Jacob QA package, preserve the existing operator review
decision and separate-test-account scope. Collect the missing scripted/native
evidence instead of restarting the same approval questions.

**Why:** After selecting an operator-run session, self-review, a separate test
account and approval for isolated testing, the operator said, "I've went through
this already once" when asking to proceed with the evidence collector.

**How to apply:** Bind later collection to the originally approved package
bytes. Reuse retained same-package observations with original times and evidence.
Keep new collection times separate, and never turn recollection, a source fixture,
static hashes or metadata into native acceptance. Rebuilding, re-signing or
expanding authority requires fresh scope; a separate read-only collector does
not by itself require repeating the unchanged app's review.

Cross-version PowerShell JSON parsing can turn timestamp strings into native
date values in newer runtimes while Windows PowerShell retains strings.

**Why:** A valid UTC observation failed source fixtures on PowerShell 7.5 when
the importer assumed JSON date fields were always strings.

**How to apply:** Preserve the hash of the exact input snapshot, compare
timezone-bearing observations as instants, and normalize retained times without
replacing them with collection time. Test on the available runtime and keep
actual Windows PowerShell acceptance separate.
