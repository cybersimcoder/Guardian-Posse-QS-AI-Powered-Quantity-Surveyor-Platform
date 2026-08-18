---
name: FAM-IRM, FAM-ACM, FAM-NCM, FAM-AVM — cyber security management families
description: Four new FAM families (GP-#2525–GP-#2564) covering incident response, access control, network config monitoring, and asset+vuln management.
---

## FAM-IRM — Incident Response Management (GP-#2525–#2534 · GP-NP-159)
Routes: irmRouter via `/irm/*` (protectedRouter)
Tables: `irm_incidents`, `irm_actions`, `irm_assignments`
Key exports: `irmTableReady`
12 NIST SP 800-61r2 playbooks seeded in-memory `PLAYBOOKS` map.
Phase workflow: triage → contained (IRMC) → eradicated (IRMD) → recovered (IRME) → post_review (IRMF).
MTTC/MTTR auto-calculated in minutes from detection_ts.
Dashboard: `/irm-dashboard` (IncidentResponseManagement.tsx)

## FAM-ACM — Access Control Management (GP-#2535–#2544 · GP-NP-160)
Routes: acmRouter via `/acm/*` (protectedRouter)
Tables: `acm_roles`, `acm_assignments`, `acm_pam_sessions`, `acm_jit_requests`, `acm_accounts`, `acm_reviews`
Key exports: `acmTableReady`
10 default roles seeded on first boot (admin, auditor, analyst, developer, prod_deploy, finance, approver, security, viewer, pentest).
SoD conflict pairs: 6 hardcoded in `SOD_CONFLICTS`.
JIT PATCH approval endpoint: PATCH /acm/jit/:id with status=approved|denied.
Dashboard: `/acm-dashboard` (AccessControlManagement.tsx)

## FAM-NCM — Network Configuration Monitor (GP-#2545–#2554 · GP-NP-161)
Routes: ncmRouter via `/ncm/*` (protectedRouter)
Tables: `ncm_devices`, `ncm_baselines`, `ncm_changes`, `ncm_drift_events`, `ncm_stig_results`
Key exports: `ncmTableReady`
20 STIG checks in `STIG_CHECKS` array (V-220505 through V-220524).
Drift detection: SHA-256 hash compare + line-set diff (added/removed lines).
Baseline versioning: `is_current=FALSE` on prior baseline before inserting new.
6 firewall rule risk patterns in `RULE_RISKS`.
Dashboard: `/ncm-dashboard` (NetworkConfigMonitor.tsx)

## FAM-AVM — Asset & Vulnerability Manager (GP-#2555–#2564 · GP-NP-162)
Routes: avmRouter via `/avm/*` (protectedRouter)
Tables: `avm_assets`, `avm_vulns`, `avm_sbom_links`
Key exports: `avmTableReady`
Patch SLA: critical=15d (CISA KEV), high=30d, medium=90d, low=180d.
Risk score auto-recalculates on vuln map/patch via `recalcAssetRisk()`.
Priority queue: `ROUND(cvss × criticality_weight + KEV_bonus(20) + overdue_penalty(15), 1)`.
Dashboard: `/avm-dashboard` (AssetVulnerabilityManager.tsx)
