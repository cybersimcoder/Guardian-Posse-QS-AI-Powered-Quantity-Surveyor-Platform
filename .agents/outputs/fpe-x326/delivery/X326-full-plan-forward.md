# X-326 full plan forward — source-bound demonstration

**Program:** X326DEMO_202509 · **Status:** 2025-09-30 · **Backup created:** 20261001153224Z · **Source SHA-256:** 4991f7abafc36353bc97daed20f91521562309e1a83de52bb40bacc79074fcbf

## Decision in one line
Treat this as a completed historical cost case with a finish-date discrepancy, not as an approved live forward schedule. The favorable $9,969,266.07 recorded cost variance does not establish verified savings. CPM and P50/P80 are unavailable because the backup contains no dependency or milestone rows.

## Financial basis
Program BAC $126,138,589.55; EV $126,138,589.55; AC $116,169,323.48; CV $9,969,266.07; CPI 1.086. Program SPI 1.000 is a final-period ratio, not proof there were no earlier schedule problems. All figures use the source $ symbol; a currency code was not independently verified. Program totals reconcile to 20 control accounts; adding their 685 work packages again doubles the budget. Actual cost stays at control-account grain.

## Staged plan
### 0. Establish custody of the demonstration (D0–D2)
**Accountable role:** Project sponsor + records custodian

**Work:** Retain the original BKCP under owner control; confirm program identity, scope, the September 2025 status date and the October 2026 backup timestamp. Inventory excluded access/configuration tables separately; do not treat the SHA-256 as a signature.

**Acceptance gate:** Approved source identity and custody record, exact original-file SHA-256, owner approval to reuse historical metrics. No database restore, site data mutation or public upload.

### 1. Close the financial hierarchy (D1–D5)
**Accountable role:** Cost lead + control-account managers

**Work:** Reconcile program to all 20 control accounts and the 685 work-package budgets; preserve control-account actual cost and earned values. Review zero-budget actual-bearing accounts and material negative variances; reconcile the 0.003560 estimated-actual adjustment.

**Acceptance gate:** Signed period/control-account reconciliation with unit/currency confirmation, baseline change order history, accruals and paid invoices. Do not report favorable variance as net savings.

### 2. Challenge the schedule history (D1–D10)
**Accountable role:** Scheduler + project controls lead

**Work:** Investigate the single work-package actual finish after the program actual finish, 629 stored later-than-planned package finishes, and the 2024–2025 closeout sequence. Validate revised baselines and calendar/date semantics before using slip as causation.

**Acceptance gate:** Approved as-built logic and milestone history, schedule data dates, working calendars, predecessor/successor links and dated explanation of the program header conflict.

### 3. Build a lessons-based successor baseline (D5–D15)
**Accountable role:** Estimator + WBS owners

**Work:** Group the actual control-account costs and package durations by scope: demolition, loadout, field management, air monitoring and closeout. Confirm physical quantities, escalation, rate year and comparability to any new scope. Reconcile planned control-account budgets to units without allocating historical actuals to leaf packages.

**Acceptance gate:** Human-reviewed estimate basis, scope exclusions, quantity takeoffs, assumptions and independent rate/supporting-record review. An historical X-326 number is not automatically a successor price.

### 4. Qualify forward-plan inputs and scenarios (D10–D25)
**Accountable role:** Scheduler + risk lead

**Work:** Obtain the successor P6 XER/MSP schedule with complete WBS, logic links, milestones and calendars; obtain a cost-loaded forecast with actual/planned values at matching grain. Map through the existing FPE import and baseline tools only after owner-authorized source reconciliation. Define evidenced optimistic/most-likely/pessimistic duration assumptions and distinct, documented scenarios.

**Acceptance gate:** Coverage report for every activity and cost owner; no unlinked open ends; reviewed durations/distributions. Only then run CPM and Monte Carlo; P50/P80 and a critical path remain unavailable for this backup.

### 5. Review governance and approval boundaries (D20–D30)
**Accountable role:** Independent reviewer + project sponsor

**Work:** Separate measured source facts from recommendations. Have the safety, QA, permit, waste/disposal and regulatory owners verify their own records before any operational claim. Subject any scenario to approval with explicit identity, assumptions and limitations; hold site actions, Pi/device commands and autonomous agent actions out of this demonstration.

**Acceptance gate:** Reviewed decision memo: approved/rejected assumptions, named accountable owners, evidence links and gates for proceeding. No certification, field completion claim or dispatch from this snapshot.

### 6. Maintain the plan after authorization (Only after gate 5)
**Accountable role:** Project controls lead

**Work:** Create successor versioned baselines and periodic cost/schedule snapshots; reconcile exceptions, track missing source links and human decisions. Refresh ratios from actual status each period and rerun simulations only when source, dependencies and uncertainties are current.

**Acceptance gate:** Controlled version history and dated variance log. No automatic promotion from uploaded history to project authority.

## Priority action register
- **Priority 1 · Demolition / size reduction / loadout · Cost lead:** Resolve $-2,842,072.22 control-account variance (negative is overrun) against invoices, quantities and approved change scope. **Evidence:** CA source row + invoice / approved baseline
- **Priority 1 · Loadout field management · CAM + cost lead:** Review $-2,642,616.28 cost variance and time-phased staffing support; distinguish overhead, scope changes and accounting allocation. **Evidence:** Control-account actuals + staffing/accounting records
- **Priority 1 · Project closeout WP · Project sponsor:** Explain $-1,673,388.79 variance and header/leaf actual-finish inconsistency before saying the project was fully closed. **Evidence:** Closeout record, milestone and as-built schedule
- **Priority 1 · Air monitoring · Safety lead:** Investigate the zero-budget account with recorded actuals; do not infer monitoring adequacy or radiological acceptance from costs. **Evidence:** Approved scope, instrumentation and independent safety records
- **Priority 2 · Historical data quality · Data steward:** Reconcile 4,738 historical rows with no current CAWP identity before treating archived charts as complete project-wide EVM. **Evidence:** Archive key crosswalk or documented omissions
- **Priority 2 · Successor network · Scheduler:** Request predecessor, successor and milestone exports; the backup contains zero rows in both LINK and MILESTN. **Evidence:** Approved network and calendar extract

## Stop conditions
- Do not import this BKCP directly as a native FPE activity schedule: recorded leaf ACWP is zero although control accounts carry actual cost, and no predecessor/float/criticality evidence exists.
- Do not claim achieved net savings, a verified current finish, critical path, P50/P80, site readiness, certification, regulatory release or human approval from this backup.
- Do not modify a current database, production site, native device, project baseline or live mission based on this demonstration.

## Reproduce
Use `python3 scripts/fpe-backup/cobra.py <original.bkcp> --output <private-normalized.json>` and `python3 scripts/fpe-backup/analyze.py <private-normalized.json> --output-dir <private-delivery-dir>`. Original source is read-only; excluded access/configuration tables are inventoried but not included in the shareable analysis. Detailed source caveats and all 685 work packages are in the companion report and CSV evidence files.
