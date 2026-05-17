# Gilbert's *Human Competence* → Talent Scout

Mapping Thomas F. Gilbert (1978) *Human Competence: Engineering Worthy Performance* onto Kojie Talent Scout so every feature we ship is judged by accomplishment value, not by how busy the recruiter looks while using it.

---

## 1. The Performer

**Primary:** in-house or boutique recruiter sourcing for nuclear D&D, reactor engineering, ICS-cybersecurity, instrumentation, and adjacent regulated-engineering roles.
**Secondary:** the same recruiter being asked to staff non-nuclear engineering reqs when the bench is dry.

This is who the platform engineers performance for. Candidates are inputs, not the performer.

## 2. Worthy Performance — W = A / B

Gilbert defines worthy performance as the ratio of valuable **Accomplishment** to **Behavior cost**. The platform's job is to push A up and B down for the same recruiter. Both must be expressed in units the user can see.

### A — Accomplishments (durable outputs left behind after the behavior stops)

| Accomplishment | Unit | Where produced today |
|---|---|---|
| Sourcing brief defined and scored | scout count | `/app/scouts` (Scout create + BEM rubric) |
| Verified contact (email + employer + role) | contact count, email-confidence ≥ 70 | `/app/finder` (Apollo / Hunter enrichment) |
| Candidate added to a stage of a real req | pipeline row | `/app/pipeline` |
| Candidate moved to interview / hired | terminal-stage row | `/app/pipeline` |
| Public job posting that pulls applicants | posted job | `/jobs` |
| Learned weight that steers the next batch | weight row | `/app/scouts` → Weights |
| Drafted outreach reviewed and sent | sent draft | `/app/inbox` (scaffold) |
| Audit trail entry the recruiter can show a client | command-log row | API command-log |

### B — Behavior cost (effort and money consumed to produce A)

| Cost | Unit | Source today |
|---|---|---|
| Apollo / Hunter credits spent | API call count | recruiter-agent + recruiting routes |
| Scout runs triggered | run count | `/api/recruiter/sequences/:id/runs` |
| Manual searches and form-fills | UI session count (proxy) | client-side counter |
| Reject decisions made on irrelevant leads | rejected-row count | feedback log |
| Time-to-first-verified-contact | seconds, p50 | derived from run timestamps |

### W — what to show the recruiter

`W = (weighted accomplishments) / (weighted behavior units)`

Rendered as: "**This week you produced 14 staged candidates and 22 verified contacts at a cost of 1 scout run + 187 Apollo credits + ~42 minutes of clicks. W = 0.31 accomplishments per credit-minute.**"

A number alone is useless; show the ratio with both halves visible so the user can attack whichever side moves the gauge.

## 3. The BEM (Behavior Engineering Model) → Talent Scout cells

Gilbert splits performance into six cells. Two rows (Environment, Person), three columns (Information / Instrumentation / Motivation). The platform owns the Environment row completely and assists the Person row.

| Cell | Question | Talent Scout instrument |
|---|---|---|
| **Data** (env · information) | Does the performer get clear, timely feedback on what they did? | Scorecard ratio updated live; per-Scout PIP table; weight deltas on every feedback click |
| **Instruments** (env · tools) | Are the tools fit for the job? | Lead Finder (Apollo/Hunter), Pipeline kanban, Scout briefs, Job aggregator, CSV export |
| **Incentives** (env · motivation) | Are valued outcomes rewarded? | Surfaced as $ saved, hours reclaimed, "exemplary scout" badge, share-card export |
| **Knowledge** (person · information) | Does the performer know how to do it? | In-context tooltips, BEM rubric on every scout, audit replay, llms.txt |
| **Capacity** (person · tools) | Can the performer physically do it? | One-click bulk-reveal, keyboard shortcuts, paste-and-go domain search |
| **Motives** (person · motivation) | Does the performer want to? | Visible win/loss feedback, learned-weights ledger, public board posts that attract applicants |

**Design heuristic:** Gilbert's data is unambiguous — fixing the environment row delivers ~75% of the performance gain, vs ~25% from training the person. Therefore: every new feature must justify itself first against Data / Instruments / Incentives. Person-row work (Knowledge / Capacity / Motives) is added only when the environment-row fix is in place.

## 4. PIP — Potential for Improving Performance

PIP = exemplary performer / typical performer.

In the scorecard we compute per-Scout PIP:

- For each Scout, compute its W ratio over the trailing 30 days.
- Identify the highest-W Scout = exemplary.
- For every other Scout, show `PIP = W_exemplary / W_this_scout`.
- A PIP of 3.0 on "Senior Reactor Engineer" means another of the recruiter's Scouts is producing 3× the accomplishments per unit of effort. That gap is the next product improvement — either copy the exemplary Scout's structure or fix the failing one's BEM cells.

Cross-recruiter PIP (when we have multiple accounts): exemplary recruiter / typical recruiter for the same role family. That data feeds Incentives ("you're in the top 10%") and Data ("the top performer at this role uses these three Scout patterns").

## 5. Accomplishment vocabulary (replace activity verbs in all surface copy)

| Don't say | Say |
|---|---|
| "Source candidates" | "Produce verified contacts" |
| "Run a search" | "Generate a sourcing brief" |
| "Enrich a contact" | "Lock in a verified lead" |
| "Move card to interview" | "Stage a qualified candidate" |
| "Send draft" | "Open a reviewed conversation" |
| "Give feedback" | "Capture a learned weight" |
| "Use the platform" | "Engineer your sourcing performance" |

Gilbert's test: name the noun that is left after the verb stops. If you can't, the verb describes activity, not accomplishment.

## 6. Six Leisurely Theorems — applied

1. **Human competence is a function of worthy performance, W = A / B.** → Score every release on whether it changed the ratio for a real Scout.
2. **Worthy performance is not the same as being busy.** → No "engagement" metrics anywhere in the product or marketing.
3. **The greatest waste is the performance gap between exemplary and typical.** → PIP table is a permanent feature, not a dashboard add-on.
4. **The environment is responsible for the majority of performance.** → Don't add training material before fixing the BEM environment cells.
5. **Look for opportunities, not problems.** → The Scorecard frames every gap as a copyable exemplary pattern, never as a deficiency rating.
6. **Information about performance is the largest, cheapest, and least-used environmental lever.** → Data cell first on every screen: ratio top-left, deltas visible, no hidden state.

## 7. What ships when

| Phase | Deliverable | Engineers which BEM cell |
|---|---|---|
| Now | Scorecard page (`/app/scorecard`) showing live A, B, W, PIP per Scout | Data + Incentives |
| Now | Landing-page copy reframed in accomplishment language | Motives |
| Now | Style selector on the Scorecard — Operator / Hunter / Closer / Curator re-weights A and swaps the headline metric | Motives + Incentives |
| Now | PIP ratio headline (exemplar ÷ median W) and per-Scout Stakes column on the Scorecard | Data + Incentives |
| Now | ACORN attestation on Scout brief creation — five checkboxes, all required to save | Knowledge + Motives |
| Now | LLM outreach drafter governed by 7-rule Gilbert system prompt; top-N parallel with template fallback | Knowledge + Instruments |
| Next | "Copy from exemplary Scout" action on under-performing Scouts | Knowledge + Capacity |
| Next | Approve-and-send outreach loop (Inbox + Resend wired) | Instruments |
| Later | Cross-recruiter PIP banding | Incentives |
| Later | Auto-suggest weight changes from feedback patterns | Knowledge |

## 8. PIP ratio and Stakes — closing the loop Gilbert demanded

Gilbert's central diagnostic isn't W in isolation; it's the **PIP ratio** — exemplary performance divided by typical performance — and the **stakes**, the value of closing that gap. A scoreboard that shows W per Scout but doesn't compute the ratio or quantify the prize leaves the recruiter staring at numbers with no call to action.

**PIP ratio headline.** We compute it as `exemplar_W / median_W` across all active Scouts (median, not mean, so a single dead Scout doesn't deflate the denominator). A 3.2× headline tells the recruiter: *your best Scout is over three times more efficient than your typical Scout — and the gap is closable, because at least one Scout has already done it*. This is Gilbert's "stalking the wild competence" — the exemplar is not a theoretical ideal, it is a sitting fact in your own ledger.

Edge cases:
- Fewer than two active Scouts → no ratio (need at least an exemplar and a comparison point).
- Median W ≤ 0 → no ratio (all comparison Scouts have produced nothing).
- Sample size shown as `n=…` so the recruiter can judge the ratio's stability.

**Stakes per Scout.** For every non-exemplar Scout, we display the **credit-minutes reclaimed** if that Scout produced its current A at exemplar W: `stakes = currentB − A/exemplar_W`, floored at zero. The Scorecard also rolls these up into a total — *"X credit-min reclaimed by closing the gap on the Scouts below"*. This is the line that turns a ratio into a decision.

Units: B is denominated in credit-minutes (Apollo credits + estimated recruiter minutes, 1:1 weighted, as defined in §2). One credit ≈ one minute is a deliberately coarse equivalence — it's not a finance figure, it's a "what could I have done with this time" figure.

**Per-Scout B is "attributable B" only.** The Scorecard's headline B (the denominator of the global W) includes manual-search minutes and pipeline-change overhead that can't be cleanly attributed to a specific Scout. The per-Scout B used in the PIP and Stakes columns is therefore narrower: Apollo reveal credits for that Scout's runs, plus a flat 2-minute orchestration cost per run. This understates the absolute Stakes number a little, but it's the honest cost the recruiter could actually shift by intervening on that Scout — Gilbert's "control" criterion from the ACORN test (§9 candidate).

**Per-Scout verification.** The per-Scout endpoint doesn't expose email confidence per candidate. To avoid letting a noisy high-volume Scout beat a careful low-volume Scout on W, we discount each Scout's raw `found` count by the global verification rate (`verifiedContacts / totalContacts`) before weighting it as a verified contact. This is an approximation — it assumes verification rate is roughly uniform across Scouts. The day we want a sharper number, we add a `verifiedFound` field to the run-summary endpoint.

**Why median, not mean:** Gilbert is explicit that the typical performer is the *typical* performer, not the average. The mean is pulled up by exemplars and pulled down by Scouts that haven't run yet. The median is the honest middle.

## 9. Personality & management styles — adapting the Motives cell

Gilbert's BEM places **Motives** as the person · motivation cell. The bare fact: incentives only work when they match what the performer actually values. A scoreboard that celebrates "advances to interview" demotivates a recruiter whose job is pure top-of-funnel sourcing — and vice versa. The Scorecard therefore lets the recruiter pick one of four working styles, which re-weights A, swaps the headline metric, and highlights the BEM cell that style's exemplar leans on hardest.

| Style | Motive | Headline metric (formula) | A-weight emphasis | BEM lever |
|---|---|---|---|---|
| **Operator** *(default)* | Engineer the ratio itself. Drive B down for any A. | W = A / B | Balanced — verified ×3, staged ×2, advanced ×5 | Data |
| **Hunter** | Net-new doors opened per credit spent. | Contacts per credit = verified / Apollo-credits | Verified ×5 (everything else low) | Instruments |
| **Closer** | Advance rate from staged to interview-or-better. | Advance rate = advanced / staged | Advanced ×8, drafts ×2 | Incentives |
| **Curator** | Signal density — share of contacts that clear the bar. | Signal density = verified / total contacts | Staged ×5, advanced ×6, scout ×3 | Knowledge |

**Why per-recruiter, not per-team:** in a boutique or in-house nuclear practice the same person plays all four roles across a week. The style switcher is therefore a one-click control on the Scorecard, persisted per-browser, no admin involvement.

**Why styles, not free-form weights:** Gilbert's First Leisurely Theorem warns that performance gets gamed when the metric is opaque. Four named styles with visible weight tables keep the recruiter honest about which accomplishment they're optimizing today, and let them name the trade-off out loud.

**Cross-style PIP:** because A is re-weighted, the per-Scout W in the PIP table changes when the recruiter switches style. The exemplary Scout for a Hunter is rarely the exemplary Scout for a Closer — and that fact, surfaced on screen, *is the insight*. Don't suppress it; let the recruiter learn from the rotation.

**What this does NOT do (yet):**
- No team-level rollup that compares styles across recruiters.
- No automatic style-detection from observed behavior — the recruiter picks.
- No per-Scout style override — global per-account for now.

These are Phase 2 once we have multi-recruiter accounts.

## 10. ACORN test — discipline on what counts as an accomplishment

Gilbert (1978) ch. 6 sets out five necessary properties of any *well-stated* accomplishment. The Scorecard's whole math collapses if the things in the A-ledger aren't really accomplishments — they're just activity dressed up. We therefore gate Scout brief creation on a five-checkbox attestation. The recruiter must tick each box before the **Create scout** button enables.

| Letter | Test | Concretely, for a Scout brief |
|---|---|---|
| **A** | **Accomplishment** is a noun, not a verb | "hired RPS at Sellafield" or "verified shortlist of cleared Mechanical Engineers", not "source candidates" |
| **C** | **Control** — performer can move the needle | A reasonable recruiter with this brief can plausibly produce the accomplishment — no unicorn-hunt briefs |
| **O** | **Overall objective** — serves the mission | Ties to the nuclear / decommissioning portfolio (or a deliberate adjacent placement), not a drive-by role |
| **R** | **Reconciled** with other accomplishments | Doesn't poach from or duplicate another active scout in a way that would burn the same contact pool |
| **N** | **Numbers** — accomplishment is countable | You can state in advance what completion looks like as a count: "3 verified shortlists" or "1 hire", not "feel like we made progress" |

**Why client-side only, not stored on the server:** the attestation is a *discipline gate*, not an audit trail. Gilbert's point in ch. 6 is that the act of thinking through ACORN is what changes the brief — not the record that you ticked the boxes. Persisting the answers would shift the gate from "did you think?" to "did you click yes?". If the recruiter sets ACORN aside today, tomorrow they'll re-encounter it on the next brief.

**Why all five required, not "soft warning":** Gilbert is unambiguous that an accomplishment failing *any* of the five is not an accomplishment. A soft warning lets the recruiter ship a brief that will distort the entire Scorecard math. The cost of one extra moment of thought per brief is trivial against the cost of an entire downstream ledger built on activity dressed as outcome.

**What this does NOT do (yet):**
- Doesn't apply ACORN to *existing* scouts — only the create flow. A future audit screen could let the recruiter retro-attest existing briefs.
- Doesn't help the recruiter *write* an ACORN-compliant brief — only forces them to confirm they did. A "rewrite this brief to pass ACORN" copilot is a Phase 2 candidate.
- Doesn't tag which check failed when a brief later under-performs. The connection between an unticked ACORN box and a flat PIP is left to the recruiter's own reflection.

## 11. Agent training — the Gilbert-grounded outreach prompt

Until now the "agent" was a hardcoded mail-merge: it scored candidates with the learned weights + BEM model, then threw all of that intelligence away and wrote `Hi {first_name}, I came across your background…` to everyone. The scoring was Gilbert; the output was generic.

The outreach drafter is now LLM-powered, governed by a system prompt that encodes seven Gilbert rules and is grounded in the per-candidate context we already compute (matched tags, learned-weight tags, top BEM cells).

### What the agent is trained on (system prompt)

Codified in `artifacts/api-server/src/services/scoutDraftPrompt.ts`. Each rule cites the chapter it's lifted from so the contract is auditable, not folklore:

| # | Rule | Gilbert source |
|---|---|---|
| 1 | **Accomplishment-noun framing** — lead with the outcome the candidate would produce, not the activity they'd perform | ch. 3, Worthy Performance |
| 2 | **Exemplar mirroring** — cite one concrete signal from the profile that maps to a matched tag; never invent specifics | ch. 2, exemplar method |
| 3 | **No exhortation** — banned: "exciting opportunity", "passionate", "rockstar", "world-class", "would love to chat", etc. | ch. 1, engineering not exhortation |
| 4 | **Cost-of-behavior respect** — body ≤110 words, one ask, one-line out so declining is cheap | ch. 1, behavior cost vs value |
| 5 | **BEM-grounded justification** — anchor "why I reached out" in a matched tag or top BEM cell from the structured context | ch. 3, Behavior Engineering Model |
| 6 | **No reconciliation failure** — don't promise compensation/timelines/decisions; don't invent project names | ch. 6, ACORN (R) |
| 7 | **Honest weak match** — if `matchedTags` is empty, say so in the body; never fake confidence | data discipline, applied to outreach |

### What the agent learns (active loop)

The structured user-message slot pipes in three things the agent could not otherwise know:

1. **`matchedTags`** — the intersection of brief tags and candidate tags. The prompt requires the model to cite one of these by name in its justification. This is the auditability lever: a recruiter reading the draft can point at the tag and agree (or disagree).
2. **`topLearnedTags`** — tags this scout's recruiter has up-weighted from past thumbs-up/down feedback (`weight > 1`, top 5). This is where the "active learning" happens: every approve-and-send call into `/recruiter/feedback` reshapes what the prompt tells the model to prefer for THIS scout next time. The model itself doesn't fine-tune; the *prompt's context for it* does.
3. **`topBemCells`** — the candidate's strongest BEM cells against this scout's classification, by weighted score, with match counts. The model knows whether to lean on Capacity (track record) or Knowledge (certifications) when justifying.

### Budget cap and template fallback

The `search-apollo` loop processes up to 25 Apollo people per run; that's 25 sequential LLM calls in the worst case, which would blow Replit's ~60 s edge-proxy budget. So:

- The loop scores all candidates deterministically first (Phase 1) — no LLM, no risk.
- It picks the **top N by score** (env `RECRUITER_LLM_DRAFTS_PER_RUN_MAX`, default 6) and runs those LLM drafts **in parallel** via `Promise.allSettled` with a 12 s per-call timeout.
- Everything else — and every LLM call that errors or times out — gets the deterministic template. The recruiter never sees a blank draft. The audit log (`draft.score`) records `draftSource: "llm" | "template"` and the LLM provider per draft, and `run.draft_mix` rolls up the counts.

Why top-N by score and not all-N: Gilbert's cost-of-behavior again — applied to the recruiter, not the candidate. The recruiter's *behavior* is reviewing drafts. We spend LLM tokens where the recruiter will spend attention.

### What this does NOT do (yet)
- **Not fine-tuning.** The model weights don't change; only the structured context the prompt hands it does. A future Phase 2 candidate is a per-scout few-shot exemplar list — last 3 approved drafts get embedded as `assistant` turns.
- **Not closed-loop on outcomes.** Today's feedback signal is thumbs-up/down on the candidate's *match*, not on the *reply rate of the draft we wrote*. Wiring reply tracking back into per-scout weights belongs in the same Phase 2 as the approve-and-send-with-Resend loop.
- **Not multi-model A/B.** The two providers (OpenAI primary, Grok-fast fallback) are not held side-by-side and the recruiter never sees both — fallback only fires on primary failure. A Phase 3 evaluation harness would generate two drafts per top candidate and let the recruiter pick.

## 12. Definition of done for any Talent Scout feature

A feature ships only when it can answer:

1. **Which accomplishment does it produce?** (named noun)
2. **Which BEM cell does it engineer?** (one of six)
3. **What's the W delta we expect for a typical recruiter?** (rough A and B estimate)
4. **How does the user see the change?** (Data cell — feedback in the UI)

If any answer is "engagement," "delight," or "more usage" — reject the feature.

---

*Source: Gilbert, T. F. (1978). Human Competence: Engineering Worthy Performance. McGraw-Hill. Tribute edition published by HRD Press / Pfeiffer, 1996/2007.*
