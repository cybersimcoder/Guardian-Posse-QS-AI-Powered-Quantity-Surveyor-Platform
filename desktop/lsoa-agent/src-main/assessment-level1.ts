/**
 * Study/reference index, not approved customer findings or an admitted corpus.
 * Transcribed from publisher-URL text extraction, CMMC L1 Guide v2.13 (Sept 2024).
 * Not original PDF custody or a qualified human-reviewed semantic crosswalk.
 */
export const LEVEL1_GUIDE = {
  title: "CMMC Assessment Guide – Level 1",
  edition: "Version 2.13, September 2024",
  url: "https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL1v2.pdf",
  locator: "Requirement Descriptions / ASSESSMENT OBJECTIVES",
  provenance: "Publisher-URL text extraction; original PDF bytes not retained by this pack",
  reviewStatus: "Human reference review required",
} as const;

/** Fifteen FAR safeguards; PE.ix encompasses three mapped NIST entries. */
export const LEVEL1_REQUIREMENTS = [
  { id: "AC.L1-b.1.i", title: "Authorized Access Control", nist: ["3.1.1"], objectives: [
    "authorized users are identified;",
    "processes acting on behalf of authorized users are identified;",
    "devices (and other systems) authorized to connect to the system are identified;",
    "system access is limited to authorized users;",
    "system access is limited to processes acting on behalf of authorized users; and",
    "system access is limited to authorized devices (including other systems).",
  ] },
  { id: "AC.L1-b.1.ii", title: "Transaction & Function Control", nist: ["3.1.2"], objectives: [
    "the types of transactions and functions that authorized users are permitted to execute are defined; and",
    "system access is limited to the defined types of transactions and functions for authorized users.",
  ] },
  { id: "AC.L1-b.1.iii", title: "External Connections", nist: ["3.1.20"], objectives: [
    "connections to external systems are identified;",
    "the use of external systems is identified;",
    "connections to external systems are verified;",
    "the use of external systems is verified;",
    "connections to external systems are controlled/limited; and",
    "the use of external systems is controlled/limited.",
  ] },
  { id: "AC.L1-b.1.iv", title: "Control Public Information", nist: ["3.1.22"], objectives: [
    "individuals authorized to post or process information on publicly accessible systems are identified;",
    "procedures to ensure [FCI] is not posted or processed on publicly accessible systems are identified;",
    "a review process is in place prior to posting of any content to publicly accessible systems;",
    "content on publicly accessible systems is reviewed to ensure that it does not include [FCI]; and",
    "mechanisms are in place to remove and address improper posting of [FCI].",
  ] },
  { id: "IA.L1-b.1.v", title: "Identification", nist: ["3.5.1"], objectives: [
    "system users are identified;",
    "processes acting on behalf of users are identified; and",
    "devices accessing the system are identified.",
  ] },
  { id: "IA.L1-b.1.vi", title: "Authentication", nist: ["3.5.2"], objectives: [
    "the identity of each user is authenticated or verified as a prerequisite to system access;",
    "the identity of each process acting on behalf of a user is authenticated or verified as a prerequisite to system access; and",
    "the identity of each device accessing or connecting to the system is authenticated or verified as a prerequisite to system access.",
  ] },
  { id: "MP.L1-b.1.vii", title: "Media Disposal", nist: ["3.8.3"], objectives: [
    "system media containing [FCI] is sanitized or destroyed before disposal; and",
    "system media containing [FCI] is sanitized before it is released for reuse.",
  ] },
  { id: "PE.L1-b.1.viii", title: "Limit Physical Access", nist: ["3.10.1"], objectives: [
    "authorized individuals allowed physical access are identified;",
    "physical access to organizational systems is limited to authorized individuals;",
    "physical access to equipment is limited to authorized individuals; and",
    "physical access to operating environments is limited to authorized individuals.",
  ] },
  { id: "PE.L1-b.1.ix", title: "Manage Visitors & Physical Access", nist: ["3.10.3", "3.10.4", "3.10.5"], objectives: [
    "visitors are escorted;",
    "visitor activity is monitored;",
    "audit logs of physical access are maintained;",
    "physical access devices are identified;",
    "physical access devices are controlled; and",
    "physical access devices are managed.",
  ] },
  { id: "SC.L1-b.1.x", title: "Boundary Protection", nist: ["3.13.1"], objectives: [
    "the external system boundary is defined;",
    "key internal system boundaries are defined;",
    "communications are monitored at the external system boundary;",
    "communications are monitored at key internal boundaries;",
    "communications are controlled at the external system boundary;",
    "communications are controlled at key internal boundaries;",
    "communications are protected at the external system boundary; and",
    "communications are protected at key internal boundaries.",
  ] },
  { id: "SC.L1-b.1.xi", title: "Public-Access System Separation", nist: ["3.13.5"], objectives: [
    "publicly accessible system components are identified; and",
    "subnetworks for publicly accessible system components are physically or logically separated from internal networks.",
  ] },
  { id: "SI.L1-b.1.xii", title: "Flaw Remediation", nist: ["3.14.1"], objectives: [
    "the time within which to identify system flaws is specified;",
    "system flaws are identified within the specified time frame;",
    "the time within which to report system flaws is specified;",
    "system flaws are reported within the specified time frame;",
    "the time within which to correct system flaws is specified; and",
    "system flaws are corrected within the specified time frame.",
  ] },
  { id: "SI.L1-b.1.xiii", title: "Malicious Code Protection", nist: ["3.14.2"], objectives: [
    "designated locations for malicious code protection are identified; and",
    "protection from malicious code at designated locations is provided.",
  ] },
  { id: "SI.L1-b.1.xiv", title: "Update Malicious Code Protection", nist: ["3.14.4"], objectives: [
    "malicious code protection mechanisms are updated when new releases are available.",
  ] },
  { id: "SI.L1-b.1.xv", title: "System & File Scanning", nist: ["3.14.5"], objectives: [
    "the frequency for malicious code scans is defined;",
    "malicious code scans are performed with the defined frequency; and",
    "real-time malicious code scans of files from external sources as files are downloaded, opened, or executed are performed.",
  ] },
] as const;

/** New blank rows on every call; no customer observations, scores or decisions. */
export function buildLevel1GapWorksheet() {
  return {
    schema: "gp.jacob.level1-gap-worksheet.v1",
    baseline: LEVEL1_GUIDE,
    assessmentStatus: "NOT_ASSESSED",
    assessmentPoamPermitted: false,
    scope: { projectId: null, organization: null, contract: null, fciBoundary: null, approvedBy: null },
    rows: LEVEL1_REQUIREMENTS.flatMap(requirement => requirement.objectives.map((text, index) => ({
      requirementId: requirement.id,
      objectiveId: `${requirement.id}[${String.fromCharCode(97 + index)}]`,
      publishedObjectiveText: text,
      sourceLocator: `${LEVEL1_GUIDE.edition}; ${requirement.id}; objective [${String.fromCharCode(97 + index)}]`,
      observationStatus: "not-assessed",
      evidenceReferences: [], examineNotes: "", interviewNotes: "", testNotes: "",
      scopeRationale: "", sourceOwner: "", collectedAt: "", artifactSha256: "",
      uncertainty: "", requestedEvidence: "", remediationOwner: "", dueDate: "",
      closureEvidence: "", reviewerDecision: null,
    }))),
  };
}
