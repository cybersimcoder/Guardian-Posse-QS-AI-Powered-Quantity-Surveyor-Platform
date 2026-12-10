# Evidence route and state matrix

Owner: AI Governance Evidence (`artifacts/ai-governance-evidence`). Base path `/ai-governance-evidence`.
Baseline: CMMC Level 2 = 110 requirements of NIST SP 800-171 Revision 2 (source: https://dodcio.defense.gov/CMMC/About/).
Route metadata in the app lives in `src/lib/evidenceRoutes.ts` (`EVIDENCE_ROUTES`), so each page's guide and this matrix should match.

Status: confidentiality is **not fully verified**. The backend inventory is now scoped by `owner_email`, and legacy rows with no owner are inaccessible. The broader registry still has administrator bypasses that are under investigation. The platform is not qualified or authorized for CUI.

## AI Governance Evidence routes

| Route | Access | Workflow step | Purpose | Data source | Next action |
|---|---|---|---|---|---|
| `/evidence` | Public | Orientation | Explains the workflow, labeled sample, collection methods and CUI notice. Shows no private data. | Static | `/evidence/workspace` |
| `/evidence/workspace` | Signed in | All five steps | Picks a project and shows retained inventory counts, but only after a successful scoped query | `GET /api/projects`, `GET /api/cmmc-hub/evidence/artifacts?projectId=` | `/dashboard` |
| `/dashboard` | Signed in | 1 Scope | Project and pilot (assessment) selection, pilot setup, host collector, sources, posture | `/api/otcomply/intelligence/posture`, `/api/projects` | `/evidence-collection-center` |
| `/evidence-collection-center` | Signed in | 2 Collect | Collection directory, upload, signed-receipt intake, custody, connections | cmmc-hub evidence APIs | `/project-governance` |
| `/collect` | Signed in | 2 Collect | Scoped cybersecurity sources | cyber sources API | `/project-governance` |
| `/cmmc-l2` | Signed in | 2 Collect | Practice-specific artifacts | Level 2 catalogue + registry | `/nuclear-compliance` |
| `/project-governance` | Signed in | 3 Verify | Re-check digests and provenance | project governance API | `/nuclear-compliance` |
| `/nuclear-compliance` | Signed in | 4 Review, 5 Export | Qualification, proposals, independent review, pilot export | `/api/nuclear-evidence-broker/*`, `/api/compliance-foundation/*` | export |
| `/evidence-hub` | Signed in | Reference | Framework catalogue workbooks. Figures are **catalogue mapping status**, not evidence posture. | `/api/{hub}/status` (computed from static catalogue) | `/evidence/workspace` |
| `/platform-readiness` | Public | Operator guidance | Operator evidence areas and shared responsibility. Kept separate from customer records. | Static | `/evidence/workspace` |
| `/cmmc-monitor` | Public shell | Compatibility | Target of the QS posture link | catalogue | `/evidence/workspace` |
| `/packages` | Public | Compatibility | Canonical package description | Static | `/evidence/workspace` |
| `/ai-governor` | Signed in | Unchanged | Governor (out of scope; not modified) | Governor APIs | n/a |
| `/score/:token` | Public token | Legacy | Shared scorecard. Review before keeping public share links. | token API | n/a |

All other framework pages (`/fedramp`, `/hipaa`, `/nerc-cip`, `/soc2`, `/pci-dss`, `/iso-27001`, `/nist-800-171`, `/nist-ai-rmf`) are public reference catalogues. They are not collected evidence.

## Count states (UI)

Signed out, no scope, loading, no access (403), unavailable (error or missing field), and a value. Zero appears only after a successful scoped response returns 0. The workspace keeps four counts separate: retained records, mappings pending review, reviewer-accepted mappings, and records without an accepted mapping. The API's legacy `stale` summary field counts the latter, not freshness. Assessed results come only from assessment records.

## Cross-app handoffs (compatibility links, keep)

| From | File | Target |
|---|---|---|
| Guardian QS sidebar | `guardian-qs/src/components/layout/Sidebar.tsx:284` | `/ai-governance-evidence/cmmc-monitor` |
| QS Audit evidence | `guardian-qs/src/pages/AuditEvidence.tsx:104` | `/ai-governance-evidence/packages` |
| QS CMMC evidence | `guardian-qs/src/pages/CmmcEvidence.tsx:4` | `/ai-governance-evidence/cmmc-l2` |
| QS CMMC monitor | `guardian-qs/src/pages/CmmcMonitor.tsx:8` | `/ai-governance-evidence/cmmc-monitor` |
| QS Compliance automation | `guardian-qs/src/pages/ComplianceAutomation.tsx:328` | `/ai-governance-evidence/evidence-hub` |
| QS Evidence collection | `guardian-qs/src/pages/EvidenceCollectionCenter.tsx:801,856` | `/cmmc-monitor`, `/evidence-collection-center` |
| QS Evidence packages / Services / Settings | `EvidencePackages.tsx:20`, `Services.tsx:738`, `settings.tsx:460` | `/ai-governance-evidence/packages` |
| QS Hub | `guardian-qs/src/pages/hub.tsx:437` | `/ai-governance-evidence/ai-governor` |
| QS legacy redirect | `guardian-qs/src/components/GovernanceLegacyRedirect.tsx:7` | `/ai-governance-evidence/zeroclaw-compliance` |
| White Label sidebar | `sovereign-wl-composer/src/components/layout/sidebar.tsx:54` | `/ai-governance-evidence/collect` |

Suggested follow-up (owned by the QS/WL apps, not this change): point their generic "evidence" entries at `/ai-governance-evidence/evidence` so signed-out users get the orientation first.

## Remaining external prerequisites

- Finish the registry admin-bypass investigation.
- Run an independent assessment.
- Inspect physical sources.
- Obtain an approved CUI deployment and agreement.
- Read back the production build.
