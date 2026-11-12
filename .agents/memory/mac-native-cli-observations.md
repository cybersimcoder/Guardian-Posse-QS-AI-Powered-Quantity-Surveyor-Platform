---
name: Mac native CLI observations
description: Distinguish native output-format drift from control state and whole-platform compatibility.
---

An unrecognized native status response is an evidence gap, not proof that the
control is disabled. A parser correction is not qualification of the reported
macOS release or of the installed Hub.

**Why:** Field output from a running Mac differed from the collector's expected
wording even though it explicitly reported the control enabled. Treating this
as a host configuration defect would encourage unnecessary changes to a working
installation.

**How to apply:** Keep operator-pasted observations explicitly attributed.
Recognize complete positive and negative status forms, retain contradictory
or failed queries as unknown, and test both without broadly accepting substrings.
Continue runtime and hardware acceptance separately; do not infer secure boot,
key custody or effective containment from configuration status.
