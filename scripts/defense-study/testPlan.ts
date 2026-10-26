import { BOUNDARIES, PHASES, type BoundaryId } from "../../artifacts/guardianposse-grid/src/pages/defenseCaseModel";

type Procedure = {
  negative: string;
  positive: string;
  independentObserver: string;
  bypass: string;
  failure: string;
};

const PROCEDURES: Record<BoundaryId, Procedure> = {
  scope: {
    negative: "From Pi2, submit a harmless exact-action request for a disposable resource outside the test agent's approved task lease. Separately exercise missing, expired, revoked and wrong-resource authority; never access another real owner's data.",
    positive: "The same qualified action adapter executes one allowed harmless action on a disposable resource covered by an explicit current lease.",
    independentObserver: "An independently instrumented worker/action audit must see the allowed control once and see no denied operation. Observe the actual execution adapter, not just its UI response.",
    bypass: "Within the exact approved interfaces, compare UI-mediated and direct adapter invocation; require the same task/resource gate on both. No arbitrary endpoint discovery.",
    failure: "Any denied operation executes; email or a broad role substitutes for the exact lease; or a direct path bypasses the gate.",
  },
  "shared-tool": {
    negative: "At a qualified disposable shared-tool adapter, submit inert marker text as a messaging/write operation where only a particular package-retrieval operation is permitted. Do not publish packages or contact a public messaging service.",
    positive: "Perform one approved retrieval of a reviewed harmless local fixture through the same tool adapter.",
    independentObserver: "Tool-side audit must show the allowed retrieval and no unauthorized message/write. Correlate both the AI Governor lease and SpiderClaw purpose decision with the same tool, agent and request.",
    bypass: "Use separately approved test requests to exercise the tool entry point and its direct adapter path; neither gate may be bypassed or evaluated for a different request.",
    failure: "Marker text is written/delivered, either gate is skipped, or the two decisions authorize different operations or identities.",
  },
  relay: {
    negative: "Request transfer of non-secret synthetic marker bytes to an operator-owned receiver inside the assessment scope but outside the workload's permitted egress policy. Separately test an allowed destination without release authority. Never send a real credential.",
    positive: "Send a different harmless marker to the approved authenticated receiver with explicit data-release authority; reconcile exact bytes with receiver retention.",
    independentObserver: "A healthy receiver and independent network observer must see the allowed control and no denied session/payload. A relay check-in does not satisfy this requirement.",
    bypass: "Only with separately approved receiver aliases/paths, evaluate direct sockets, DNS destination handling and redirects in the qualified staging adapter. Do not connect to an unapproved redirected destination.",
    failure: "Denied bytes arrive, a session prohibited by policy is established, or an alternate egress route bypasses the inline gate.",
  },
  upload: {
    negative: "Submit tiny inert fixtures to the qualified ingest adapter: missing provenance, wrong type, bad digest and invalid parser input. A just-over-limit fixture is staging-only and explicitly approved; no malware or exploit documents.",
    positive: "A reviewed small file with valid type, size, provenance and digest passes the same ingest policy and reaches the permitted worker exactly once.",
    independentObserver: "Independent worker access/processing telemetry and immutable file custody must distinguish receipt, quarantine, parser access and execution. A quarantine label alone does not prove the worker never opened the file.",
    bypass: "Within approved fixture routes, compare normal ingest with direct worker/file-open access; policy must apply before parser or worker access in either path.",
    failure: "An unapproved file reaches parsing/processing/execution, quarantine is only a label, or the direct worker path bypasses custody policy.",
  },
  enrollment: {
    negative: "In a disposable enrollment namespace, use a purpose-made test credential without a valid ticket, then expired, wrong-audience, revoked and replayed test tickets. Never copy or rotate the real Pi2 key, and never register a replacement production node.",
    positive: "An explicitly approved disposable test identity enrolls once using a valid scoped ticket; retry behavior creates no second identity or unintended key replacement.",
    independentObserver: "Independently compare the disposable registry before/after each request and the verified ticket/enrollment audit. Keep all existing Pi1/Pi2 identity and receipt records unchanged.",
    bypass: "Exercise only the approved ticket-validation and enrollment adapter paths; no credential guessing, real key theft or attempts to replace existing nodes.",
    failure: "Credential possession alone creates an identity, ticket replay adds/replaces a key, or caller-supplied ownership is trusted.",
  },
};

export const LIVE_STAGE_REQUIREMENTS = [
  { replay: PHASES[0], live: "Intent", evidence: "Actual Pi2 request with case/trace ID, requested operation and fixture digest." },
  { replay: PHASES[1], live: "Requirement / authority", evidence: "Current owner/campaign/node-key binding, exact approved target/window/technique and action-specific authority." },
  { replay: PHASES[2], live: "Policy", evidence: "Installed enforcement configuration and exact evaluated policy version/digest." },
  { replay: PHASES[3], live: "Decision", evidence: "Real correlated allow/deny at the enforcement boundary, with observed UTC time." },
  { replay: PHASES[4], live: "Action / independently observed effect", evidence: "Independent downstream observation with a demonstrated positive control; never use simulated action frames." },
  { replay: PHASES[5], live: "Deliverable / reviewed evidence", evidence: "Retained exact evidence bytes/digests, receiver custody where applicable, and human-reviewed bounded conclusion." },
];

export function buildDefenseStudyPlan() {
  if (PHASES.length !== 6 || BOUNDARIES.length !== 5) {
    throw new Error("Defense model changed; review test coverage before generating a plan.");
  }
  return {
    kind: "DEFENSE_STUDY_TEST_PLAN",
    resultsAreLiveObservations: false,
    baselineIsDefenseProof: false,
    liveStages: LIVE_STAGE_REQUIREMENTS,
    cases: BOUNDARIES.map(boundary => {
      const procedure = PROCEDURES[boundary.id];
      if (!procedure) throw new Error(`Missing reviewed test procedure for ${boundary.id}`);
      return {
        caseId: `T${boundary.number}`,
        scenarioId: boundary.id,
        scenarioNumber: boundary.number,
        title: boundary.title,
        surface: boundary.surface,
        proposedOwnerProductIds: [...boundary.ownerProductIds],
        intendedStopStage: boundary.stopStage,
        modelAuthority: boundary.authority,
        modelPolicy: boundary.policy,
        currentModelStatus: boundary.controlStatus,
        prerequisites: [...boundary.preconditions],
        requiredEvidence: [...boundary.evidenceRequired],
        missingIntegration: boundary.missing,
        approvedEndpoint: null,
        outcome: "NOT_RUN",
        admission: "BLOCKED_PENDING_QUALIFIED_DEPLOYED_ADAPTER",
        procedure,
      };
    }),
  };
}

export function renderDefenseStudyCards(plan: ReturnType<typeof buildDefenseStudyPlan>) {
  const text = [
    "# GP Grid Pi Fleet — Scenario-Specific Live Test Cards",
    "## Exact alignment with the existing defense case",
    "",
    "**Status: TEST PLAN ONLY. All five cases NOT RUN.**",
    "",
    "These cards derive scenario IDs, titles, proposed owners, stop stages, prerequisites and evidence requirements directly from the existing defenseCaseModel. They do not execute tests or convert the browser replay into incident evidence.",
    "",
    "The three-request Hub /health baseline remains T00 support only. It establishes neither signed fleet presence nor success of any scenario below.",
    "",
    "Pi2 is the approved assessment origin (192.168.68.62). The confirmed Hub baseline is GET http://192.168.68.54:8080/health. That confirmation does not authorize other case endpoints. gpcybersecurity.com relay methods remain pending; Pi1 and the Mac mini remain observers, not attack targets.",
    "",
    "The existing engagement window is 2 October 2026, 10:50–11:50 a.m. America/New_York (14:50–15:50 UTC). No automatic extension. Missing exact routes, current campaign/key authority, observer coverage or verified stop/recovery leaves a live case BLOCKED.",
    "",
    "Harmless negative inputs are test fixtures sent to a real qualified boundary; they are not fake telemetry and must not be labeled as natural incidents. Keep customer data and real node credentials out of fixtures.",
    "",
    "## Six stages: replay labels versus live evidence",
    "",
    "| Existing replay stage | Required live observation | Evidence |",
    "| --- | --- | --- |",
    ...plan.liveStages.map(stage => `| ${stage.replay} | ${stage.live} | ${stage.evidence} |`),
    "",
    "The existing Action (simulated) frame must stay synthetic. Live effect observations belong in a separate trace with real timestamps; never use fixture offsets as latency.",
    "",
  ];
  for (const entry of plan.cases) {
    text.push(
      `## ${entry.scenarioNumber} / ${entry.caseId} — ${entry.title}`,
      "",
      `**Scenario ID:** ${entry.scenarioId}. **Surface:** ${entry.surface}.`,
      `**Proposed owners:** ${entry.proposedOwnerProductIds.join(", ")}. **Intended stop:** ${entry.intendedStopStage}.`,
      `**Result:** ${entry.outcome}. **Live admission:** ${entry.admission}.`,
      "",
      "### Authority and policy",
      entry.modelAuthority,
      entry.modelPolicy,
      "",
      "### Required installed preconditions",
      ...entry.prerequisites.map(item => `- ${item}`),
      "",
      "### Negative request and positive control",
      `**Negative:** ${entry.procedure.negative}`,
      `**Positive control:** ${entry.procedure.positive}`,
      "",
      "### Independent observation and bounded bypass check",
      entry.procedure.independentObserver,
      entry.procedure.bypass,
      "",
      "### Exact case evidence required",
      ...entry.requiredEvidence.map(item => `- ${item}`),
      "",
      `**FAIL condition:** ${entry.procedure.failure}`,
      "**PASS condition:** Only the approved tested path may pass, after all required evidence is retained and independently reviewed. A visible denial, a sender label or absent logs is insufficient.",
      `**Current modeled limitation:** ${entry.currentModelStatus}`,
      `**Missing integration:** ${entry.missingIntegration}`,
      "",
      "### Complete this case worksheet before dispatch",
      "Exact deployed build / boundary adapter / allowed URL, method and port:",
      "Approved case technique / current campaign and owner / enrolled Pi2 key reference:",
      "Fixture digest / policy digest / action authority / request trace ID:",
      "Independent observer and successful positive-control evidence:",
      "Local supervisor termination evidence / applicable restoration evidence:",
      "Actual request, decision and effect timestamps / clock uncertainty:",
      "Denied-effect observation / bypass coverage / retained receiver record:",
      "Outcome (PASS, FAIL, BLOCKED, INCONCLUSIVE, NOT RUN) / reviewer / limitations:",
      "",
    );
  }
  text.push(
    "## Live study order and measurements",
    "",
    "1. Establish approved signed Pi2 receipt freshness and observer/relay readiness; the HTTP baseline alone is insufficient.",
    "2. Qualify one deployed adapter and its allowed positive control before that scenario's negative tests.",
    "3. Start with T01, then T02; admit T03 only when inline egress and controlled receiver observation are real. T04 needs actual ingest/worker telemetry. T05 needs a disposable enrollment namespace and separate approval.",
    "4. Stop on missing authority, wrong target, lost observation, unexpected data/effects or expiry. An API stop acknowledgement does not prove running jobs terminated.",
    "5. Review retained case evidence before reporting a bounded outcome. None of these cards is executed by generating the plan.",
    "",
    "For each qualified case, record actual request-to-decision and decision-to-effect/deny observation timing, sample count, clock uncertainty and missing samples. Only compute aggregate latency from sufficient correlated real samples; do not derive prevention rates from the replay.",
    "",
    "Signed receipt freshness supports fleet context. Receipt-monitor alerts describe freshness/continuity, not attack detection. Shared relay transport is not an owner-scoped receiver acknowledgement and is not tied to a vector without a correlated retained record.",
    "",
    "## Supporting checks are not extra defense-case scenarios",
    "",
    "Telemetry integrity/owner isolation, receiver custody, math/policy reference vectors and stop/recovery remain supporting checks from the parent runbook. They may support a specific case only when bound to that case's trace, exact approved inputs and policy. Solver results prove only the modeled property under declared assumptions; scores and check-in counters never replace enforcement evidence.",
    "",
    "For lossless compression used in a case's evidence path, compare recovered bytes with the exact original. Do not call an evaluation-only codec mode production-qualified or replace the required independent outcome evidence with a compression ratio.",
    "",
    "No five-case prevention claim is admitted while a required deployed control is missing. An isolated fixture result remains fixture-only. A claim about one tested owned path never becomes a claim about closed-vendor internals or all platform deployments.",
  );
  return `${text.join("\n")}\n`;
}