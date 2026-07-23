/**
 * /precision-evidence-protocol
 * Precision Evidence Protocol (PEP) — the AI Evidence Admission Problem
 * Guardian Posse, LLC · Invention Disclosure / Capability Page
 *
 * The one real-world scenario that requires EVERY GP layer simultaneously.
 * Remove any single layer and a legitimate legal challenge cannot be answered.
 */
import { Link } from "wouter";
import { Shield, Scale, AlertTriangle, CheckCircle2, Lock, Brain, FileText, Cpu } from "lucide-react";

/* ─── The seven simultaneous challenges ────────────────────────────────────── */
const CHALLENGES = [
  {
    n: "C-01",
    raised_by: "Defense counsel",
    challenge: "Was the video evidence altered between capture and courtroom?",
    standard: "FRE 901(b)(9) / Daubert / FRCP 34",
    without_gp: "No answer. The prosecution must rely on officer testimony and chain-of-custody logs — both mutable, both challengeable. Defense files a motion to suppress.",
    gp_layer: "VeriGate",
    gp_receipt: "CRTA-E frame chain · pHash Hamming gate · SHA-256 content anchor · GOP Merkle root",
    gp_patent: "GP-#01 / GP-#02 / GP-#28",
    gp_answer: "The CRTA frame chain was locked at capture. The pHash delta for every frame pair is inside the receipt. Any post-capture alteration — even a single pixel in a single frame — produces a Hamming distance > 0 against the committed hash. The proof is in the chain, not in testimony.",
    severity: "FATAL without layer",
  },
  {
    n: "C-02",
    raised_by: "Defense AI expert",
    challenge: "What was the AI model's exact version and state at the moment it ran the analysis?",
    standard: "FRE 702 (Daubert prong 1 — reliable methodology) / DoD AI Principles — Traceable",
    without_gp: "No answer. The prosecution produces a version number from a mutable database field. Defense expert: 'Can you prove the model was not updated between the incident and when you pulled that record?' Silence.",
    gp_layer: "AI Inference Governance",
    gp_receipt: "ICB-CR (inference chain boot) + INF-CR (per-inference CRTA) · model hash inside HMAC",
    gp_patent: "GP-#234–#237",
    gp_answer: "INF-CR was issued at the moment of inference. The HMAC input includes the model content hash, the input hash, the inference output hash, and the Unix epoch millisecond timestamp. No field is editable after issuance. The defense can verify independently using the offline verifier without accessing the prosecution's server.",
    severity: "FATAL without layer",
  },
  {
    n: "C-03",
    raised_by: "Defense AI expert",
    challenge: "Was the defendant's face in the AI system's training data? If so, the model's output is inadmissible under sampling bias doctrine.",
    standard: "FRE 702 (Daubert prong 2 — fit to facts) / EU AI Act Art. 10 (training data governance)",
    without_gp: "No answer. The prosecution cannot produce a contemporaneous record of what data was used to train the model at the version that ran. Anything produced post-incident can be fabricated.",
    gp_layer: "Training Data Provenance",
    gp_receipt: "INS-CR (ingestion) + PRV-CR (provenance assertion) · content hash committed at ingestion",
    gp_patent: "GP-#242–#245",
    gp_answer: "Each training dataset was SHA-256 hashed at ingestion and bound in an INS-CR receipt. The model version receipt references these ingestion receipts. The hash of any dataset containing the defendant's face would differ from the committed hash — detectable by the defense immediately.",
    severity: "FATAL without layer",
  },
  {
    n: "C-04",
    raised_by: "Defense AI expert",
    challenge: "Had the AI model drifted from its validated state between its last validation and the date of the incident?",
    standard: "FRE 702 (Daubert prong 3 — error rate known) / NIST AI RMF MEASURE 2.5",
    without_gp: "No answer. Drift reports are in mutable dashboards. The prosecution cannot prove the model was performing within validated parameters on the specific date.",
    gp_layer: "Model Drift Surveillance",
    gp_receipt: "CRD-CR (z-score drift detection) · drift value and decision threshold bound into HMAC",
    gp_patent: "GP-#250–#253",
    gp_answer: "CRD-CR receipts are issued continuously. Each receipt binds the z-score drift value and the approved threshold (2.0). The receipt for the incident date is in the chain. If z-score was within bounds, the receipt proves it. If it was out of bounds, that is also in the chain — and the operator would have been required to re-validate before operational use.",
    severity: "FATAL without layer",
  },
  {
    n: "C-05",
    raised_by: "Defense counsel",
    challenge: "Was this version of the AI system authorized for operational deployment? Show me the change approval that preceded the deployment.",
    standard: "NIST SP 800-53r5 CM-3 (configuration change control) / CMMC AC.3.021",
    without_gp: "No answer. ITSM change tickets are mutable — the approval timestamp can be edited retroactively. Defense: 'Your Honor, the approval date in this ticket is one day before deployment, but the audit log shows the field was edited three weeks after the incident.'",
    gp_layer: "Change Management",
    gp_receipt: "CAB-CR (change authorization) · approval timestamp inside HMAC before deployment",
    gp_patent: "GP-#228–#229",
    gp_answer: "CAB-CR was issued at authorization time. The HMAC includes the change request ID, the approver identity, and the Unix epoch millisecond of approval. Deployment of the new version requires a CHG-CR that references the prior CAB-CR. Post-hoc approval is mathematically impossible — you cannot produce a CAB-CR with a prior timestamp after the fact.",
    severity: "FATAL without layer",
  },
  {
    n: "C-06",
    raised_by: "Defense AI expert",
    challenge: "Can the defense independently verify all of these receipts without relying on the prosecution's server — which could serve fabricated responses?",
    standard: "Due process — Brady v. Maryland / Confrontation Clause analogues / FRE 902(13)",
    without_gp: "No answer. If the defense must query the prosecution's server to verify, the server controls the output. The defense cannot distinguish genuine receipts from fabricated ones.",
    gp_layer: "Offline Verifier",
    gp_receipt: "Drift-locked verify-bundle.html · SHA-256 canonical hash published at /legal-verify/verifier-hashes",
    gp_patent: "GP-#28",
    gp_answer: "The offline verifier is a single self-contained HTML file with no external dependencies. Its SHA-256 hash is published at a canonical endpoint. The defense downloads the verifier, checks its hash, and runs all receipt verification locally. The prosecution's server is not involved in verification.",
    severity: "FATAL without layer",
  },
  {
    n: "C-07",
    raised_by: "Defense counsel",
    challenge: "What is the legal standard for admitting this AI analysis, and has the prosecution met it? Please cite the controlling authority.",
    standard: "FRE 702 + Daubert v. Merrell Dow (1993) / Kumho Tire (1999) / jurisdiction-specific AI evidence rules",
    without_gp: "Answered by prosecution's expert with citation to general authorities. Defense cites conflicting decisions. Judge must weigh competing expert testimony under time pressure. Outcome uncertain.",
    gp_layer: "Verified Legal AI",
    gp_receipt: "Per-run ABA + NIST AI RMF + EU AI Act regulatory evidence bundle · runId + inputHash bound",
    gp_patent: "GP-#28",
    gp_answer: "Verified Legal AI answered the FRE 702 / Daubert admissibility question at the time the AI analysis was run — producing a regulatory evidence bundle bound into the run's receipt chain. The legal question and its answer are co-anchored with the inference receipt. The prosecution can show the court: 'At the moment of analysis, the system consulted the controlling legal standard. Here is that consultation receipt.'",
    severity: "CRITICAL — contested without layer",
  },
];

/* ─── The dependency collapse table ────────────────────────────────────────── */
const DEPENDENCIES = [
  { layer: "VeriGate Frame Chain",         challenge: "C-01",  collapses: "Video evidence suppressed. No admissible footage." },
  { layer: "AI Inference CRTA",            challenge: "C-02",  collapses: "AI analysis inadmissible. Expert testimony collapses." },
  { layer: "Training Data Provenance",     challenge: "C-03",  collapses: "Sampling bias challenge succeeds. Model output excluded." },
  { layer: "Model Drift Surveillance",     challenge: "C-04",  collapses: "Error rate unknown. Daubert prong 3 fails." },
  { layer: "Change Management (CAB-CR)",   challenge: "C-05",  collapses: "Deployment unauthorized. Chain of custody broken." },
  { layer: "Offline Verifier",             challenge: "C-06",  collapses: "Defense cannot verify. Due process objection sustained." },
  { layer: "Verified Legal AI",            challenge: "C-07",  collapses: "Legal standard contested. Admissibility hearing required." },
  { layer: "Governance Coherence Score",   challenge: "ALL",   collapses: "GCS < 50. Defense expert: 'This system was deployed post-incident. The chains have no depth.' All seven challenges re-open." },
];

/* ─── Protocol steps ────────────────────────────────────────────────────────── */
const PROTOCOL_STEPS = [
  {
    phase: "T−∞ (pre-deployment)",
    title: "Infrastructure is in place before any incident",
    detail: "VeriGate is deployed on body-worn cameras at ingestion. The AI analysis system has an active PCM receipt chain. Training data is hash-anchored. Drift surveillance is running. GCS is accumulating over months of operation.",
    critical: "If any layer is installed post-incident, the chain has no depth — GCS reveals it immediately. The defense can calculate the GCS from the chain timestamps and prove the system was installed after the fact.",
  },
  {
    phase: "T=0 (capture)",
    title: "Incident is recorded. VeriGate locks the frame chain at capture.",
    detail: "The body camera captures the incident. At ingestion, the CRTA-E frame chain is locked: pHash committed per frame, SHA-256 content anchor committed for the full stream, GOP Merkle root committed for the segment. The receipt is issued. The receipt timestamp is inside the HMAC.",
    critical: "The defense cannot later claim the footage was altered — any alteration produces a detectable Hamming distance delta against the committed pHash sequence.",
  },
  {
    phase: "T+hours (analysis)",
    title: "AI system analyzes the footage. Inference CRTA issued.",
    detail: "The AI system runs its analysis (identification, behavior classification, or other inference). INF-CR is issued: model content hash, input hash (the VeriGate-anchored video), output hash, timestamp, and the prior chain head are all inside the HMAC. CRD-CR confirms drift was within bounds at analysis time.",
    critical: "The inference receipt references the VeriGate receipt. The two chains are cryptographically linked — the AI ran on the specific video that VeriGate proved unaltered. This linkage cannot be fabricated.",
  },
  {
    phase: "T+days (legal research)",
    title: "Verified Legal AI answers the admissibility question.",
    detail: "The prosecution's legal team queries Verified Legal AI: 'Under FRE 702 and Daubert, what is required to admit AI-generated identification evidence in [jurisdiction]?' The system produces an answer with regulatory evidence bundle (ABA, NIST AI RMF, EU AI Act). The runId is bound to the inference receipt chain.",
    critical: "The legal consultation is co-anchored with the evidence. The court can see that the admissibility standard was consulted contemporaneously — not reverse-engineered for trial.",
  },
  {
    phase: "T+trial (discovery)",
    title: "Defense receives the offline verifier and all receipts in discovery.",
    detail: "The prosecution produces: (1) the VeriGate receipt chain for the video, (2) the AI inference CRTA chain, (3) the training data provenance receipts, (4) the drift surveillance record, (5) the CAB-CR for the deployed model version, (6) the Verified Legal AI run receipt, and (7) the offline verifier file with its canonical SHA-256 hash.",
    critical: "Defense counsel downloads the offline verifier, checks its hash against the public endpoint, and verifies all seven receipt chains locally. No prosecution server is involved. No challenge can be raised about the verifier itself.",
  },
  {
    phase: "T+trial",
    title: "Defense challenges each receipt. GCS defeats the challenge.",
    detail: "Defense AI expert argues the system could have been deployed post-incident. The prosecution produces the GCS computation: 18 active domains, 46,000+ receipts, GCS = 271, chain history dating back [N] months before the incident. A system deployed post-incident would have GCS = 18 × log₂(12 + 1) ≈ 66. The actual GCS is not consistent with a recently-installed system.",
    critical: "GCS is the timestamp the defense cannot argue with. Chain depth is determined by real operation over real time — it cannot be manufactured.",
  },
];

/* ─── What breaks without GCS depth ─────────────────────────────────────────── */
const GCS_BREAKDOWN = [
  { scenario: "System deployed 1 week before incident", receipts: "~50", gcs: "~25", result: "Defense wins: 'Installed for trial'" },
  { scenario: "System deployed 1 month before incident", receipts: "~600", gcs: "~90", result: "Defense raises doubt: 'Recent deployment'" },
  { scenario: "System deployed 6 months before incident", receipts: "~8,000", gcs: "~234", result: "Defense cannot sustain timing argument" },
  { scenario: "GP current posture — months of operation", receipts: "46,000+", gcs: "271", result: "Defense has no timing argument to raise" },
];

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "FATAL" }) {
  const s = {
    BUILT:    "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    PROPOSED: "border-sky-500/50 text-sky-400 bg-sky-500/5",
    FATAL:    "border-red-500/50 text-red-400 bg-red-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

export default function PrecisionEvidenceProtocol() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Sticky nav */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            PRECISION EVIDENCE PROTOCOL · GUARDIAN POSSE, LLC
          </span>
          <div className="flex items-center gap-4">
            <Link href="/governance-coherence" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">GCS →</Link>
            <Link href="/verigate-law-enforcement" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate LE →</Link>
            <a href="/" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Verified Legal AI →</a>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division · Verified Legal AI</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified · For Legal Counsel / AI Compliance Officers / Law Enforcement</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Precision Evidence Protocol</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The AI Evidence Admission Problem — Seven Simultaneous Legal Challenges That Cannot Be Answered Without the Full GP Stack
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-PEP-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-emerald-400 font-bold">STATUS: BUILT — ALL SEVEN LAYERS OPERATIONAL</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">
            AI-generated evidence is now appearing in criminal trials, military proceedings, civil litigation, and regulatory enforcement actions. Defense counsel and opposing experts raise up to seven simultaneous challenges — each targeting a different layer of the evidence foundation. Every existing platform can answer one or two. Only the Guardian Posse Precision Evidence Protocol addresses all seven, because it is the only architecture in which all seven layers exist and are cryptographically bound to each other. Nothing in this document constitutes legal advice. Consult qualified counsel for jurisdiction-specific requirements.
          </p>
        </div>

        {/* The problem statement */}
        <div className="border-l-2 border-primary/40 pl-6 mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">The Problem</div>
          <p className="text-base font-serif text-foreground leading-relaxed mb-4">
            A body-worn camera captures an incident. An AI system analyzes that footage and produces a conclusion — identification, behavioral classification, or threat assessment. That conclusion becomes evidence in a proceeding.
          </p>
          <p className="text-base font-serif text-foreground leading-relaxed mb-4">
            Defense counsel retains an AI expert. Seven challenges are raised simultaneously. Each targets a different layer of the evidence foundation. Each is independently sufficient to suppress the AI analysis if unanswered. No existing platform — no SIEM, no GRC tool, no AI governance vendor — can answer all seven with contemporaneous, cryptographically bound, independently verifiable evidence.
          </p>
          <p className="text-base font-serif text-foreground leading-relaxed">
            The Guardian Posse Precision Evidence Protocol answers all seven. But only if every layer was deployed before the incident occurred.
          </p>
        </div>

        {/* The seven challenges */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-6">§1 — The Seven Challenges</div>

          <div className="space-y-3">
            {CHALLENGES.map(c => (
              <div key={c.n} className="border border-border/60 rounded overflow-hidden">
                {/* Challenge header */}
                <div className="px-5 py-3 border-b border-border/60 flex items-start justify-between gap-4 bg-background">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-mono font-bold text-muted-foreground">{c.n}</span>
                      <span className="text-[9px] font-mono text-muted-foreground">raised by {c.raised_by}</span>
                      <Tag t={c.severity === "FATAL without layer" ? "FATAL" : "BUILT"} />
                    </div>
                    <p className="text-[12px] font-serif font-bold text-foreground">"{c.challenge}"</p>
                    <p className="text-[8px] font-mono text-muted-foreground mt-0.5">{c.standard}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-border/40">
                  {/* Without GP */}
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-2">Without GP — no answer</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.without_gp}</p>
                  </div>

                  {/* With GP */}
                  <div className="p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400">GP layer — {c.gp_layer}</div>
                      <span className="text-[7px] font-mono text-muted-foreground">{c.gp_patent}</span>
                    </div>
                    <div className="text-[8px] font-mono text-primary/70 mb-2">{c.gp_receipt}</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.gp_answer}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dependency collapse — the key insight */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — The Dependency Collapse</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-6 leading-relaxed">
            Each layer is independently necessary. Remove any single one and the corresponding challenge is unanswerable. The protocol does not degrade gracefully — it fails completely on the challenge that targets the missing layer.
          </p>

          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-4 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Layer removed</span><span>Defeats challenge</span><span className="col-span-2">Consequence at trial</span>
            </div>
            {DEPENDENCIES.map(d => (
              <div key={d.layer} className="grid grid-cols-4 px-4 py-3 border-b border-border/40 last:border-0 items-start">
                <div className="text-[9px] font-mono font-bold text-foreground">{d.layer}</div>
                <div className="text-[9px] font-mono text-primary">{d.challenge}</div>
                <div className="col-span-2 text-[9px] font-mono text-red-400/80">{d.collapses}</div>
              </div>
            ))}
          </div>

          <div className="border border-amber-500/30 bg-amber-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">The critical constraint</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              All layers must be deployed <span className="text-foreground font-bold">before the incident</span>. A prosecution that installs VeriGate, the AI inference chain, and the offline verifier after an incident has occurred will produce receipts with no depth — a GCS of ~25 instead of 271. Defense counsel will compute the GCS from the chain timestamps during discovery and argue the system was constructed for trial. The argument is valid. The chains cannot be backdated.
            </p>
          </div>
        </div>

        {/* Protocol steps */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-6">§3 — The Protocol — Step by Step</div>
          <div className="space-y-0.5">
            {PROTOCOL_STEPS.map((s, i, arr) => (
              <div key={s.phase} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold bg-primary/15 text-primary shrink-0">{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-4 mb-0.5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground border border-border/40 rounded px-1.5 py-0.5">{s.phase}</span>
                    <span className="text-[10px] font-mono font-bold text-foreground">{s.title}</span>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed mb-2">{s.detail}</p>
                  <div className="border-l-2 border-primary/30 pl-3">
                    <p className="text-[9px] font-mono text-primary/70 leading-relaxed">{s.critical}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* GCS and timing — the anti-forgery proof */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Governance Coherence Score as the Timing Proof</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-6 leading-relaxed">
            GCS answers the question defense counsel always asks when AI evidence is produced: "When did you actually deploy this system?" Chain depth is not configurable and cannot be manufactured. It is determined entirely by the real operation of real receipt-generating events over real calendar time.
          </p>

          <div className="border border-border/60 rounded overflow-hidden mb-4">
            <div className="grid grid-cols-4 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Deployment scenario</span><span className="text-right">Total receipts</span><span className="text-right">GCS</span><span>Defense argument succeeds?</span>
            </div>
            {GCS_BREAKDOWN.map(r => (
              <div key={r.scenario} className={`grid grid-cols-4 px-4 py-3 border-b border-border/40 last:border-0 items-center ${r.gcs === "271" ? "bg-emerald-500/5" : ""}`}>
                <div className="text-[9px] font-mono text-foreground">{r.scenario}</div>
                <div className="text-[9px] font-mono text-muted-foreground text-right">{r.receipts}</div>
                <div className={`text-[11px] font-mono font-bold text-right ${r.gcs === "271" ? "text-primary" : "text-muted-foreground"}`}>{r.gcs}</div>
                <div className={`text-[9px] font-mono pl-3 ${r.result.startsWith("Defense wins") ? "text-red-400" : r.result.startsWith("Defense raises") ? "text-orange-400" : r.result.startsWith("Defense cannot") ? "text-yellow-400" : "text-emerald-400"}`}>{r.result}</div>
              </div>
            ))}
          </div>

          <div className="border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">Key insight</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              GCS is the only anti-fabrication argument that does not require the court to trust the prosecution's infrastructure. The defense can compute GCS independently from the chain timestamps in discovery. A GCS of 271 is only consistent with months of continuous multi-domain operation. It is not consistent with a system installed after the incident.
            </p>
          </div>
        </div>

        {/* Who needs this */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Who Needs the Precision Evidence Protocol</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                role: "Law Enforcement Agencies",
                icon: "⚖",
                scenarios: ["Body-worn camera AI analysis in criminal proceedings", "Facial recognition evidence under FRE 702 / Daubert", "Digital evidence chain of custody for court admission", "DFARS 252.204-7012 incident reporting with provable timestamps"],
              },
              {
                role: "Military / JAG Counsel",
                icon: "🔰",
                scenarios: ["Article 32 hearings with AI-analyzed digital evidence", "ROE compliance proof with AI decision audit trail", "AI-assisted targeting or threat assessment chain of custody", "Court-martial proceedings with AI-generated forensic evidence"],
              },
              {
                role: "Civil Litigation Counsel",
                icon: "📋",
                scenarios: ["eDiscovery production of AI-generated documents under FRCP 34", "Daubert challenges against opposing AI expert analysis", "Contract formation disputes where AI advised on terms", "Regulatory enforcement actions with AI-analyzed evidence"],
              },
              {
                role: "Regulated AI Deployers",
                icon: "🏛",
                scenarios: ["EU AI Act Art. 6 + Annex III high-risk AI law enforcement systems", "NIST AI RMF MEASURE 2.5 — quantifiable AI system properties", "DoD AI Principles — Traceable and Governable compliance", "SOC 2 Type II AI Trust criteria — continuous evidence requirement"],
              },
            ].map(g => (
              <div key={g.role} className="border border-border/60 rounded p-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-lg">{g.icon}</span>
                  <span className="text-[11px] font-mono font-bold text-foreground">{g.role}</span>
                </div>
                <div className="space-y-1">
                  {g.scenarios.map(s => (
                    <div key={s} className="flex items-start gap-2 text-[9px] font-mono text-muted-foreground">
                      <span className="text-primary shrink-0 mt-0.5">·</span>{s}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* The full stack */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — The Full Stack — All Seven Layers</div>
          <div className="space-y-1">
            {[
              { n: "01", layer: "VeriGate Frame Chain",         href: "/verigate-law-enforcement", patent: "GP-#01/#02/#28",      answers: "C-01 — Was footage altered?" },
              { n: "02", layer: "AI Inference CRTA",            href: "/ai-governance-chain",       patent: "GP-#234–#237",         answers: "C-02 — Model version + state at inference" },
              { n: "03", layer: "Training Data Provenance",     href: "/neurpac-deployment",        patent: "GP-#242–#245",         answers: "C-03 — Training data composition proof" },
              { n: "04", layer: "Model Drift Surveillance",     href: "/model-drift-chain",         patent: "GP-#250–#253",         answers: "C-04 — Drift within bounds at incident date" },
              { n: "05", layer: "Change Management (CAB-CR)",   href: "/config-mgmt-evidence",      patent: "GP-#228–#229",         answers: "C-05 — Deployment authorization was prior" },
              { n: "06", layer: "Offline Verifier",             href: "/",                          patent: "GP-#28",               answers: "C-06 — Defense verifies without prosecution server" },
              { n: "07", layer: "Verified Legal AI",            href: "/law-compliance-bridge",     patent: "GP-#28",               answers: "C-07 — Admissibility standard consulted contemporaneously" },
              { n: "08", layer: "Governance Coherence Score",   href: "/governance-coherence",      patent: "GP-INV-GCS-001",       answers: "ALL — Timing proof: system predates incident" },
            ].map((l, i, arr) => (
              <div key={l.n} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold bg-primary/15 text-primary shrink-0">{l.n}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1 border border-emerald-500/20 rounded p-3 mb-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-foreground">{l.layer}</span>
                      <span className="text-[8px] font-mono text-muted-foreground ml-2">{l.patent}</span>
                    </div>
                    <Link href={l.href} className="text-[8px] font-mono text-primary hover:underline shrink-0">view →</Link>
                  </div>
                  <p className="text-[9px] font-mono text-emerald-400/80 mt-0.5">{l.answers}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Deploy before the incident. Not after.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5">
            The Precision Evidence Protocol cannot be installed after the fact. Every day the stack is not deployed is a day the chain accumulates no depth — and a day the GCS cannot grow. We scope the deployment in two days and can have all seven layers operational within 30 days for most agency configurations.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Deployment Scope
            </a>
            <Link href="/verigate-law-enforcement" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate Law Enforcement →</Link>
            <Link href="/governance-coherence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">GCS →</Link>
            <Link href="/law-compliance-bridge" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Law & Compliance Bridge →</Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-PEP-001 Rev A · 2026</div>
          <div>All seven protocol layers are tagged BUILT and operational. FRE / Daubert / EU AI Act citations current as of July 2026 — the evidentiary landscape for AI-generated evidence is evolving rapidly; consult qualified counsel before relying on any specific standard.</div>
          <div>GCS computations use production receipt depth estimates as of July 2026. Actual GCS at any deployment site is a function of chain history at that site — consult a GP deployment assessment for site-specific projections.</div>
          <div>Patent applications GP-#01, GP-#02, GP-#28, GP-#228–#229, GP-#234–#237, GP-#242–#245, GP-#250–#253: submitted stage — not granted. Nothing in this document constitutes a guarantee of patent issuance or legal advice.</div>
        </div>
      </div>
    </div>
  );
}
