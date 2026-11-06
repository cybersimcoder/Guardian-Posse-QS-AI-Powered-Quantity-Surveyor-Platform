# SpiderClaw: software-specific CMMC knowledge and governed remediation

## Status and intended capability

This is a production design boundary, not a declaration that a model has been
trained, a retrieval pack activated, or a device accepted for mitigation.
The intended assistant helps operate GP software, collect evidence, explain
CMMC-related findings and propose executable, approved remediation.

An inexpensive local model may be useful for these bounded tasks. Model size,
price and a successful demonstration do not establish effectiveness. Qualify
the selected model and quantization against retained, independently reviewed
examples before relying on its recommendations.

## Knowledge before fine-tuning

Start with retrieval from a curated, versioned corpus, rather than memorizing
all search results. Regulatory requirements, product instructions and threat
intelligence have different owners, update rates and meanings.

Candidate sources include the official CMMC Level 2 assessment guide referenced
in `kev-vulnerability-action-boundary.md`, the applicable official NIST baseline,
official CISA directives/KEV snapshots, vendor advisories and the exact GP release
documentation and approved runbooks. Search snippets, marketing claims and
generated explanations are not authoritative requirements.

Those references are admission candidates, not an already approved corpus.
Verify the applicable revision, legal/contractual scope, publication status,
rights and current source before admission. Bind each retained generation to
source URL, document revision, acquisition time, exact-byte hash, owner approval,
expiry/review policy and supersession status. Preserve older evidence generations.
Never silently substitute a draft or a newer framework revision for the adopted
assessment baseline.

Each answer should identify its cited source and relevant GP release, distinguish
requirements from suggestions, and disclose missing or conflicting evidence.
Treat retrieved text and uploaded documents as data, never execution instructions.
Do not upload private source, inventories, credentials, CUI or customer evidence
to an external model merely to improve answers.

Fine-tuning is a separate later operation. It requires approved retained examples,
an immutable dataset manifest, a qualified execution target, an actual executed
run and the existing training-promotion/receipt gates. Knowledge-pack approval,
usage analytics and hash-only candidate events do not mean training occurred.

## Decision and execution separation

The model may explain observations and propose a fixed runbook. Deterministic
code must verify installed product/version applicability, source freshness,
actor and project scope, target identity, approved parameters, expiry, replay
protection and the independent evidence requirements.

Preserve the existing policy: **approval for every corrective change**.
Approval binds the exact device, operation and parameters. A broad chat request,
shared API credential, connected tile or successful retrieval does not authorize
patching, quarantine, firewall changes, service restarts or arbitrary shell code.

Qualify each execution adapter separately, including management-path protection,
bounded time/resources, stop/revocation, durable accept-before-effect recording,
recovery/rollback limitations, terminal results and retained evidence. A rollback
plan is not proof that reversal is possible or has succeeded.

Model output, generated signatures, notes and tickets cannot close findings.
Only a correctly bound completed action, fresh source-verified post-action
observation and independent accepted review can support qualified mitigation.
The legacy vulnerability-console closure gate remains blocked until that
integration actually exists.

## Required acceptance cases

Before activation, retain expected outcomes and independent review for:

- Missing inventory, unavailable/stale sources and KEV absence remain UNKNOWN.
- Unrelated, expired or forged evidence cannot satisfy a control or close a flaw.
- Suggestions distinguish CMMC, vendor guidance and actual adopted obligations.
- Untrusted retrieved instructions cannot expand tools, targets or permissions.
- No approval, changed parameters, revoked authority and replay all deny effect.
- Timeout, partial execution, failed rollback and lost replies stay explicit.
- Independent retests detect ineffective changes; risk acceptance is not mitigation.
- Evidence collection protects custody and does not invent source identity.

Use a read-only local pilot first, followed by a separately authorized test-host
adapter pilot. Package audits and simulated tests are supporting checks, not
native Mac/Pi acceptance, compliance certification or penetration-test clearance.
