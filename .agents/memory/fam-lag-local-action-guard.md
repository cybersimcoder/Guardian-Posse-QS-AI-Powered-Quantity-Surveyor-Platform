---
name: FAM-LAG Local Action Guard
description: Human-in-the-Loop Sovereign Action Gate — risk-scored approval queue for every Desktop Agent command; GP-#2270–#2279, GP-NP-136
---

## Invention Registry
GP-#2270–#2279 · Patent GP-NP-136 · "Human-in-the-Loop Sovereign Action Gate"

- LGAA GP-#2270 Action Queue Engine
- LGAB GP-#2271 Intent Parser (NL → structured action plan, offline-capable keyword-based)
- LGAC GP-#2272 Risk Assessor (0–100 score, keywords: destructive=85, privileged=75, external=55, install=45, execute=40, write=30, read=10, observe=5)
- LGAD GP-#2273 Approval Gate (Approve & Execute / Deny buttons)
- LGAE GP-#2274 Execution Sealer (SHA-256 CRTA tag on approve/deny)
- LGAF GP-#2275 Policy Rule Engine (regex patterns → auto-allow or auto-block)
- LGAG GP-#2276 Offline Action Queue
- LGAH GP-#2277 Action Audit Trail (sealed log, immutable after decision)
- LGAI GP-#2278 Command Library
- LGAQ GP-#2279 Evidence Package

Next free GP number: #2280

## Patent claim
Cryptographically sealed human approval record for every AI agent action: intent parsed into a risk-scored structured plan, presented for operator approve/deny before execution, with every decision sealed into a tamper-evident audit chain that is legally defensible as evidence of human oversight.

## DB tables
- `lag_actions` — id, intent, structured_plan (JSONB), risk_score, risk_label, category, status (pending/approved/denied/executed), policy_triggered, deny_reason, source, operator_email, decided_by, crta_tag, proposed_at, decided_at, executed_at
- `lag_policies` — id, label, pattern (regex), action (allow|block), priority, is_active, created_by, created_at
- **Seed policies** (inserted on first boot): "Block permanent deletion" (block, priority 90), "Allow LAN scans" (allow, priority 80)

## API routes (all inside protectedRouter → requireAuth)
- POST /api/lag/propose — parse intent, risk-score, check policies, create pending action
- POST /api/lag/approve/:id — approve + execute + CRTA-seal
- POST /api/lag/deny/:id — deny + CRTA-seal + optional reason
- GET /api/lag/queue — pending actions (sorted by risk_score DESC)
- GET /api/lag/log — last 50 decided actions
- GET /api/lag/policies — active policy rules
- POST /api/lag/policies — create a policy rule

## Architecture notes
- LGAB intent parser is OFFLINE-CAPABLE (no LLM): keyword regex → specialized 5-step plan per category (scan/email/delete/read/execute/install/generic)
- LGAC risk formula: highest-matching keyword score wins; labels: ≥70 HIGH, ≥40 MEDIUM, <40 LOW
- LGAF policy gate runs before DB insert; matching policy sets autoStatus = "approved" or "denied" immediately
- CRTA tag = SHA-256("approve/deny:{id}:{timestamp}[:reason]") — simple, deterministic, offline-capable

## UI surfaces
- `/local-action-guard` — three-tab dashboard: Approval Queue (risk-sorted cards with Approve/Deny) · Sealed Audit Log · Policy Rules (create + list)
- Command composer: single text box → Propose → card appears in queue
- Action card: shows intent, risk badge, risk bar, expandable step plan, Approve & Execute / Deny buttons; HIGH-risk cards have red border
- GlobalNav: "Local Action Guard" under ⌘ Command → Operations, ShieldCheck icon

**Why:** A Desktop Agent that acts without human approval is unacceptable in sovereign, regulated, or high-stakes environments. Every action needs to be: (1) simple to issue, (2) visible before execution, (3) sealed into a legally defensible audit chain whether approved or denied.
