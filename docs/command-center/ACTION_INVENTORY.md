# PCM RTOS command center — action inventory

The PCM RTOS Grid (`artifacts/guardianposse-grid`) is the home for daily work.
Jacob leads the home page. SpiderClaw, compliance and evidence actions are
grouped there, and a plain-English activity log sits underneath them.

## Ground rules

- **Actions are linked, not rewritten.** Each action keeps the route, sign-in,
  approval step and receipts it already had. Grid actions open inside the Grid.
  Evidence-app and QS actions open in their own app, so that app's sign-in and
  approval steps still apply.
- **Moving an action gives it no new authority.** Jacob explains and links. He
  does not run, approve or verify anything.
- **Sample data stays labelled.** Pages that show seeded or demo values carry a
  "Sample data" tag on the home page.
- **No other app is changed or retired here.** Retiring an app is a separate,
  per-app decision, made only after its moved actions pass their tests.

The source of truth for the home-page list is
`artifacts/guardianposse-grid/src/lib/commandCenter.ts`.

## Inventory

| Group | Action | Hosting app · path | API used | Gate today | Receipt / record | Data |
|---|---|---|---|---|---|---|
| SpiderClaw | SpiderClaw platforms | Grid `/spiderclaw-compliance` | `GET /api/zeroclaw/platforms`, `GET /api/zeroclaw/compliance`, `POST /api/zeroclaw/platforms/enroll`, `POST /api/zeroclaw/train` | Reads are open. Enroll requires an active operator session (and enforces owner match on re-enroll, or admin). Training coverage updates require an administrator session. Heartbeats need the platform token. | `zc_receipts` hash chain per platform | Live |
| SpiderClaw | SpiderClaw field checks | Grid `/zeroclaw` | `GET /api/nucleus/c2/pentest/nodes`, `GET …/findings`, `POST …/dispatch` | Dispatch needs the pentest bridge key (`requirePentestBridgeKey`) | Pentest findings records | Live, with demo panels on the page |
| SpiderClaw | SpiderClaw report & POAM | Grid `/spiderclaw-autoreport` | `GET /api/zeroclaw/records`, `GET /api/otcomply/intelligence/posture` | SpiderClaw receipts are read-only; OTComply posture requires a signed-in account and selected project/pilot | `zc_platforms`, `zc_receipts`, OTComply posture | Live (illustrative walkthrough clearly labelled) |
| SpiderClaw | Get SpiderClaw | Grid `/get-spiderclaw` | none | none | none | Guide |
| Compliance | Compliance console | Grid `/compliance` | `GET /api/otcomply/posture` | `requireAuth` (platform session) | OTComply posture records | Live |
| Compliance | Compliance hub | Grid `/compliance-hub` | none | none | none | Guide |
| Compliance | OT managed compliance | Grid `/ot-managed-compliance` | none | none | none | Guide |
| Compliance | OT compliance Level 2 | Grid `/ot-compliance-l2` | none (in-browser) | none | none | Guide |
| Compliance | Compliance agent dashboard | Grid `/bo-agent-dashboard` | `GET /api/zeroclaw/records`, `GET /api/otcomply/intelligence/posture` | SpiderClaw receipts are read-only; OTComply posture requires a signed-in account and selected project/pilot | `zc_platforms`, `zc_receipts`, OTComply posture | Live |
| Evidence | Ask Jacob about evidence | Evidence `/jacob` | `POST /api/evidence/jacob/ask` | `requireAuth`, 6 requests per minute, public-question confirmation | `jacob_evidence_answers` (owner-scoped question fingerprint, cited sources, `needs_human_review`; raw question text is not stored) | Live |
| Evidence | CMMC Level 2 evidence | Evidence `/cmmc-l2` | Evidence-app CMMC routes | Evidence-app sign-in | Evidence records | Live |
| Evidence | FedRAMP evidence | Evidence `/fedramp` | Evidence-app routes | Evidence-app sign-in | Evidence records | Live |
| Evidence | Evidence workspace | Evidence `/evidence/workspace` | Evidence-app routes | Evidence-app sign-in; uploads are owner-scoped | Evidence records | Live |
| Evidence | Your audit trail | QS `/audit-evidence` | `GET /api/audit-evidence/*` | `requireAuth` + verified email; owner-scoped | `qs_audit_logs`, `audit_trail_receipts` | Live |

## Activity log

`GET /api/command-center/activity` (`artifacts/api-server/src/routes/command-center.ts`,
`src/services/commandCenterActivity.ts`).

- **Gate:** the route is read-only and has its own identity check, mounted before the
  global bearer wall so that wall is unchanged for every other route. It accepts:
  - a hosted Grid user's Clerk session, exchanged in the browser at
    `POST /api/auth/clerk-exchange` for an in-memory API session token; and
  - a local Hub account token, but only while that account is still active with
    the same email. Local-operator and owner tokens keep their loopback rule.
  A disabled or changed account gets 403; the page then asks the person to sign in again.
  The page follows same-tab account changes too (switching account, automatic renewal,
  signing out): it listens for the shared sign-in events and also re-reads the stored
  token every 1.5 seconds. The old account's list is hidden at once, and the next request
  uses the current token.
- **Sources, each failing independently:**
  - **Your audit events.** Source: `qs_audit_logs`, filtered to your email. Routine `api_request` and `nav` rows are counted for the last 24 hours but not listed.
  - **Your data-access receipts.** Source: `audit_trail_receipts`, filtered to you as the actor.
  - **SpiderClaw platform receipts.** Source: `zc_receipts`. This source covers the whole deployment. The same data is already public through `/api/ai-governer/governance-feed`.
  - **Jacob evidence answers.** Source: `jacob_evidence_answers`, filtered to your account email. Records timestamp, a SHA-256 fingerprint of the question (never raw question text), cited sources, and `needs_human_review` status. Missing table shows as "Not connected"; read error shows as "Unavailable".
- **Wording:** each entry is one stored row. It shows:
  - the actor: You, Jacob, SpiderClaw, Agent or System;
  - a plain-English sentence;
  - the result: succeeded, failed, rejected or recorded;
  - approval: "requested" only when the stored event type says so, otherwise "No approval step shown in this record";
  - a link to where the record lives.

  An event type with no mapped phrase is shown by its stored name. It is never reworded into a different action.
- **Missing or failing sources:** a missing table is shown as "Not connected". A read error is shown as "Unavailable". The feed never fills the gap with guesses.
  When any source is missing, the page says how many, and an empty list never claims that nothing happened.
- **Verification:** the log does not re-verify receipts. Open the linked record to verify one.

## Resolved findings

1. `POST /api/zeroclaw/platforms/enroll` now requires an active operator session and enforces owner matching on re-enroll (or administrator); `POST /api/zeroclaw/train` requires an administrator session. Signed platform heartbeats continue to authenticate with their platform token.
2. Both `/spiderclaw-autoreport` and `/bo-agent-dashboard` now read stored SpiderClaw platforms/receipts (`GET /api/zeroclaw/records`) and project-scoped OTComply posture (`GET /api/otcomply/intelligence/posture`), showing "Not connected" or "Unavailable" when a source is missing. Remaining illustrative walkthroughs on `/spiderclaw-autoreport` are clearly labelled as sample data.
3. `POST /api/evidence/jacob/ask` now persists owner-scoped metadata rows in `jacob_evidence_answers` (question fingerprint, cited sources, `needs_human_review`) so Jacob's evidence drafts appear in the command center activity log.
