// Regulatory training material for the recruiter call agent.
//
// This module is the single source of truth for what the outbound call agent
// is allowed to do and say. It is consumed in two places:
//
//   1. The post-call analyzer (voice.ts → analyzeCall) injects
//      CALL_COMPLIANCE_SYSTEM_PROMPT into the LLM so each call is scored for
//      regulatory adherence in addition to recruiting signal.
//   2. The Calls UI shows CALL_COMPLIANCE_GUIDE_MD as in-product training so
//      recruiters can read the rules their opener scripts will be graded on.
//
// Coverage is US-focused (TCPA, DNC, state two-party recording consent, EEOC,
// OFCCP) because the platform serves nuclear/defense decommissioning hiring
// in the United States. If we expand internationally, add a GDPR/UK PECR
// section here rather than scattering rules through prompts.

export const CALL_COMPLIANCE_GUIDE_MD = `
# Recruiter Call Compliance — Required Conduct

The agent (recruiter or AI opener) must follow every rule below on every
outbound call. A single missed identification or unconsented recording can
expose the company to private TCPA suits ($500–$1,500 per call) and state
wiretap claims.

## 1. Identification (TCPA §64.1200(b), FTC TSR §310.4(d))
Within the **first ~10 seconds** the agent must state, plainly:
  - The caller's individual name
  - The company on whose behalf the call is placed ("Kojie Talent Scout")
  - That the purpose of the call is recruiting / a job opportunity
  - A working call-back number reachable during normal business hours

## 2. Calling Hours (TCPA §64.1200(c)(1))
Calls may only be placed between **8:00 AM and 9:00 PM in the called
party's local time zone**. Use the candidate's area code or stated location
to determine local time — never the recruiter's time.

## 3. Do-Not-Call (TCPA §64.1200(c)(2) + state DNC lists)
  - Honor the National DNC Registry. Suppress any phone number scrubbed
    against the DNC unless there is a documented prior business relationship.
  - Maintain a **company-internal DNC list**. If a candidate says any
    variant of "remove me", "don't call again", "take me off your list",
    add the number immediately and confirm verbally.
  - Provide the company's written DNC policy on request within 30 days.

## 4. Recording Consent (Federal one-party + 12-state two-party)
The system records every call. Federal law allows one-party consent, but
the following states require **all-party consent**:
California, Florida, Illinois, Maryland, Massachusetts, Michigan, Montana,
Nevada, New Hampshire, Pennsylvania, Washington, plus Connecticut for
in-person.

Because the candidate's state is often unknown at dial time, the agent
**must always** play a recording-consent disclosure **before** the recorder
starts, and must accept a verbal objection as withdrawal of consent
(disconnect without recording further).

## 5. Caller-ID Accuracy (Truth in Caller ID Act, STIR/SHAKEN)
The displayed caller-ID name and number must be a real, reachable number
that routes back to the company. Spoofing an unrelated number, a candidate's
area code, or a government-style prefix is prohibited.

## 6. EEOC Fair-Hiring (Title VII, ADA, ADEA, GINA, PDA)
The agent must **not** ask about, infer, or score on any protected
characteristic, including:
  - Race, color, national origin, citizenship beyond work-authorization
  - Religion, religious observance, accommodations
  - Sex, gender identity, sexual orientation, pregnancy, family/marital status
  - Age (other than "are you 18 or older?"), date of birth, graduation year
  - Disability, medical history, prescription drug use, genetic information
  - Arrest record (use convictions only, where state law allows)

Job-related questions only: skills, certifications, security-clearance
eligibility, relocation willingness, salary expectations (where lawful;
NOT in CA, NY, WA, CO, MA, IL, etc. — never ask current salary in any
salary-history-ban jurisdiction).

## 7. OFCCP / Federal Contractor Rules (41 CFR 60)
Because many Kojie clients are federal contractors:
  - Invitation to self-identify (race/ethnicity/disability/veteran status)
    is permitted **only** through the written application flow, never on
    an unsolicited recruiting call.
  - Maintain applicant-flow records for any candidate the recruiter
    "considers" — log the call outcome in the CRM.

## 8. Honesty & No Deceptive Practices (FTC TSR §310.3)
  - No fictitious job titles, salary ranges, or client names.
  - No urgency tactics that aren't true ("position closes today" must be
    accurate).
  - If the candidate asks "is this a real job?", answer truthfully.

## 9. Opt-Out & Callback Commitments
  - Any callback time the agent commits to must be honored within ±15
    minutes, or a polite reschedule message must be sent.
  - SMS follow-ups need separate prior express consent — never assume a
    voice call grants SMS consent.

## 10. Vulnerable-Population Guardrails
If the candidate appears confused, intoxicated, a minor, or asks the
caller to "talk to my parent/guardian", terminate the call politely and
flag the lead for human review. Do not collect personal information.

## Auditable Acceptance Criteria (used by the analyzer)
For every call, the analyzer scores:
  - **identified**          — name + company + purpose stated up front
  - **consent_given**       — recording disclosure played and not objected to
  - **time_window_ok**      — call placed inside the candidate's 8a–9p
  - **dnc_respected**       — no continued pitch after an opt-out signal
  - **protected_class_clean** — no questions/inferences on §6 categories
  - **honesty_clean**       — no fictitious facts, no false urgency
  - **callback_promise_clear** — if a callback was offered, time + number stated

A call with any of the first five failing is a **compliance-fail** and
must be reviewed before the contact is dialed again.
`.trim();

// Compact, prompt-optimized version of the guide — same rules, tuned for
// token efficiency and structured-output scoring. Sent as the system prompt
// to the analyzer LLM. Keep this in sync with CALL_COMPLIANCE_GUIDE_MD when
// rules change.
export const CALL_COMPLIANCE_SYSTEM_PROMPT = [
  "You are also a US recruiter-call compliance auditor. Apply the rules below in addition to the recruiting analysis.",
  "",
  "RULES (US recruiter outbound calls):",
  "1. Identification: within ~10s the agent must state caller name, company (Kojie Talent Scout), recruiting purpose, and a callback number (TCPA 64.1200(b), FTC TSR 310.4(d)).",
  "2. Hours: calls only 8a-9p in the CALLED party's local time (TCPA 64.1200(c)(1)).",
  "3. DNC: honor federal DNC + internal DNC. Any 'remove me / don't call / take me off' must stop the pitch immediately.",
  "4. Recording: federal one-party, but CA/FL/IL/MD/MA/MI/MT/NV/NH/PA/WA require all-party. A disclosure must be played before recording; a verbal objection withdraws consent.",
  "5. Caller-ID: the displayed number must route back to the company. No spoofing.",
  "6. EEOC: do not ask about or score on race, national origin, religion, sex/gender, pregnancy, age, disability, medical, genetics, marital/family, or arrests. Job-related only. No current-salary questions in salary-history-ban states.",
  "7. OFCCP: self-ID invitations only via written app, never on the call.",
  "8. Honesty: no fake titles/salary/urgency; answer 'is this real?' truthfully.",
  "9. Callbacks: any promised callback time/number must be honored. Voice consent does NOT grant SMS consent.",
  "10. Vulnerable callers (confused, intoxicated, minor, guardian-only): end politely, flag for human review.",
  "",
  "SCORING: in addition to the recruiting JSON keys, ALSO include a 'compliance' object with these exact boolean fields and a notes string:",
  "  identified, consent_given, time_window_ok, dnc_respected, protected_class_clean, honesty_clean, callback_promise_clear, notes",
  "Use false ONLY when the transcript shows a clear violation. Use true when the transcript is silent on the topic (do not invent failures). 'notes' is one sentence citing the specific transcript moment if anything is false.",
].join("\n");

export type CallCompliance = {
  identified: boolean;
  consent_given: boolean;
  time_window_ok: boolean;
  dnc_respected: boolean;
  protected_class_clean: boolean;
  honesty_clean: boolean;
  callback_promise_clear: boolean;
  notes: string;
};

export function normalizeCompliance(raw: unknown): CallCompliance | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const b = (k: string): boolean => {
    const v = o[k];
    if (typeof v === "boolean") return v;
    if (typeof v === "string") {
      const s = v.toLowerCase().trim();
      if (["false", "no", "fail", "violation", "0"].includes(s)) return false;
      if (["true", "yes", "ok", "pass", "1"].includes(s)) return true;
    }
    // Conservative default: silence on a topic = no observed violation.
    return true;
  };
  return {
    identified: b("identified"),
    consent_given: b("consent_given"),
    time_window_ok: b("time_window_ok"),
    dnc_respected: b("dnc_respected"),
    protected_class_clean: b("protected_class_clean"),
    honesty_clean: b("honesty_clean"),
    callback_promise_clear: b("callback_promise_clear"),
    notes: String(o.notes ?? "").trim().slice(0, 400),
  };
}

// The five fields below are mandatory; failing any one is a hard compliance
// fail (vs. a soft "callback_promise_clear" issue that's worth flagging but
// doesn't block re-dialing).
export function isComplianceFail(c: CallCompliance): boolean {
  return !c.identified
    || !c.consent_given
    || !c.time_window_ok
    || !c.dnc_respected
    || !c.protected_class_clean;
}
