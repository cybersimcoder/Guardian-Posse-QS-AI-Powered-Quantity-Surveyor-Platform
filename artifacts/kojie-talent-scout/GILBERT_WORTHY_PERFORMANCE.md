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
| Next | "Copy from exemplary Scout" action on under-performing Scouts | Knowledge + Capacity |
| Next | Approve-and-send outreach loop (Inbox + Resend wired) | Instruments |
| Later | Cross-recruiter PIP banding | Incentives |
| Later | Auto-suggest weight changes from feedback patterns | Knowledge |

## 8. Personality & management styles — adapting the Motives cell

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

## 9. Definition of done for any Talent Scout feature

A feature ships only when it can answer:

1. **Which accomplishment does it produce?** (named noun)
2. **Which BEM cell does it engineer?** (one of six)
3. **What's the W delta we expect for a typical recruiter?** (rough A and B estimate)
4. **How does the user see the change?** (Data cell — feedback in the UI)

If any answer is "engagement," "delight," or "more usage" — reject the feature.

---

*Source: Gilbert, T. F. (1978). Human Competence: Engineering Worthy Performance. McGraw-Hill. Tribute edition published by HRD Press / Pfeiffer, 1996/2007.*
