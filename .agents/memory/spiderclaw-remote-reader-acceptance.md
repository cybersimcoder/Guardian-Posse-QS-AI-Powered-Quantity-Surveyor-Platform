---
name: SpiderClaw remote reader acceptance
description: Optional VPN-reader source work does not authorize changing the approved local-first installation or claiming live acceptance.
---

Treat remote SpiderClaw observation pairing as an optional extension, not a
replacement for the currently approved local-first setup. Implementing and
synthetically testing that extension does not authorize activating it on an
installed Hub, changing an existing VPN/gateway, or claiming real readback.

**Why:** The requested acceptance explicitly separates synthetic tenant
isolation from a separately approved real VPN/Hub readback. Network access
alone is not owner authorization, command authority, or CUI admission.

**How to apply:** Obtain the exact approved desktop, Hub, owner subject,
HTTPS destination and non-CUI test window before live qualification. Preserve
the existing installation and loopback route. If the installed sign-in or TLS
ingress cannot satisfy the reader protocol, report that boundary explicitly;
do not copy session keys, infer ownership from email, or relax certificate or
proxy checks to obtain a passing status.
