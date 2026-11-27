---
name: Windows installer evidence
description: Why installer regressions must exercise maintained code and real consumers, with target qualification kept separate.
---

Installer tests must exercise the maintained helpers and entry points, with
only external host effects mocked. Cross-language output must be consumed by
the actual downstream reader, not checked only as a matching string.

**Why:** Earlier Windows checks used copied environment/URL helpers and
forced-success stubs. They could pass while real installation had encoding,
authentication and failure-propagation problems. PowerShell Core alone also
cannot establish Windows PowerShell 5.1 compatibility.

**How to apply:** Cover failed commands, unchanged configuration after failure,
literal value preservation, actual JSON reading, and both PowerShell families.
Keep synthetic source regressions separate from witnessed Windows package,
ACL/firewall, reboot and full application-shutdown qualification.
