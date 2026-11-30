---
name: Launcher recovery pins
description: Separate current launcher source reconciliation from retained Mac diagnostic and recovery authority.
---

Keep historical installed/candidate launcher byte pins unchanged during narrowly
scoped source reconciliation. Put new optional behavior outside credential setup
when retained recovery tools bind that setup's exact bytes.

**Why:** Earlier Mac recovery handoffs describe specific installed and edited
states. Repinning them to current source would silently change what those
historically authorized operations accept. Source support alone does not grant
activation, delivery or retained receiver-readback acceptance.

**How to apply:** Review the diagnostic, edit, post-edit, backup and restart
dependency closure before launcher changes. Verify drift still causes rejection.
Require separately reviewed target inputs and authority for any later handoff;
never broaden historical pins just to make a new source candidate pass.
