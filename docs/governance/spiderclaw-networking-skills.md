# SpiderClaw Networking Agent — Layer 3 skills baseline

**Purpose:** Help a U.S. CMMC evidence owner answer three practical questions:
What routing evidence do we have, how does it differ from the approved
baseline, and can a human reviewer trace the result to its source?
These are draft skill contracts, not installed capabilities. The
[Operations Manual](../offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sc-01--check-install-through-the-approved-path-then-verify)
holds the installation procedure.

| Skill | Approved input | Output and stop conditions |
| --- | --- | --- |
| L3-01 · Inventory routing evidence | Operator-supplied, dated route or boundary-policy export; source identity, approved purpose, owner and CMMC scope | Evidence index with source reference, digest, collection date, routing domain and freshness. Flag unknown scope, missing approval, or missing IPv4/IPv6 coverage; do not fill gaps with guesses. |
| L3-02 · Compare the approved baseline | Inventory plus the exact approved, versioned routing baseline for the same workspace and routing domain | Added, removed, and changed route records by routing domain and address family. Show provenance, plausible impact as advisory, and items needing human review. Do not interpret route presence as actual reachability or policy enforcement. No comparison verdict if the baseline or context is missing. |
| L3-03 · Review evidence custody | Approved evidence reference, local verification result, and receiving acknowledgment if one exists | Separate local observation, local verification, queued transfer and receiver acceptance. Preserve the original record. Escalate missing or mismatched custody; never infer delivery. |
| [L3-04 · Review with Hub SIEM](spiderclaw-hub-siem-skill.md) | Authorized, sanitized Hub audit observation and Layer 3 evidence reference | Show exact reference links or possible associations and gaps. Never grant access to the global audit feed or send an export. |

## First evaluation case

Use two operator-prepared **synthetic** route records in an isolated workspace.
Both include `192.0.2.0/24` (documentation use only), but the observed record
has a different routing-domain label from the baseline. The expected result is
**scope mismatch, comparison withheld**, not a route change or enforcement
finding. Retest with matching scope and changed route metadata; the expected
result is a reviewable difference tied to both source digests. A queued
handoff with no valid receiver acknowledgment must remain **queued**.

## CMMC and authority

Access Control and System and Communications Protection are candidate
evidence relationships. A human reviewer selects the exact CMMC Level 2
requirement and applicable assessment objective using the contract-specific
basis and official DoD guidance. A route export alone cannot establish
segmentation effectiveness, monitored boundaries, or a requirement being
MET. Treat network exports as potentially sensitive; keep originals in
approved custody and do not relay them by default.

No active discovery, live scans, packet capture, privileged collection,
routing/firewall changes, device login, remediation or certification is part
of this baseline. Review and activate any future collector separately on the
intended target. The Linux download is an evaluation kit; Windows requires
approved native service media; macOS uses the existing Apple Silicon Hub.
