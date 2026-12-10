/**
 * /review-authority-access
 * Redacted Chain Verification Receipt (RCV) — GP-#291 · PCM-CLXXVIII
 *
 * The classified review problem: OTR receipts allow legal/LOAC review
 * without declassifying the underlying ISR footage.
 * Hash-only verification — the board sees receipts, not frames.
 */
import { Link } from "wouter";
import { Scale, ShieldCheck, Eye, EyeOff, Lock, FileText, ArrowRight } from "lucide-react";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const REVIEW_BODIES = [
  {
    body: "JAG / Trial Counsel",
    clearance_problem: "Courts-martial involve defense counsel, witnesses, and sometimes civilian judges with lower clearances than the ISR footage's classification level. The footage cannot be produced in its entirety.",
    rcv_answer: "The RCV provides the chain-of-custody proof at whatever classification level the review authority is cleared for. The receipts contain only hashes — no image data, no metadata that could reveal collection methods, sources, or satellite orbit parameters. The chain is verified; the footage is not exposed.",
    authority: "RCM Rule 505 (Classified Information Procedures) / MRE 505",
  },
  {
    body: "LOAC Investigation Board",
    clearance_problem: "LOAC investigations under DoD Directive 5100.77 often involve officers from allied nations, ICRC representatives, or UN observers who do not hold U.S. code-word clearances. Current practice: produce only unclassified excerpts, which are contestable as cherry-picked.",
    rcv_answer: "The RCV chain proves completeness — the hash tree covers every frame in the surveillance window, and the review authority can verify no frames were removed from the produced set. They verify completeness without seeing content.",
    authority: "DoDD 5100.77 (Law of War Program) / AP I Art. 57 proportionality review",
  },
  {
    body: "Congressional Oversight (Intel Committees)",
    clearance_problem: "Members and staff on the House / Senate Select Committees on Intelligence hold the appropriate clearances, but the committee hearing itself is not conducted in a SCIF. Summary briefings substitute for raw footage review. Summaries are interpreted, not verified.",
    rcv_answer: "The RCV allows cleared HPSCI/SSCI staff to verify the chain independently in a SCIF without transmitting classified footage outside MILNET. The verification step produces an unclassified attestation ('chain verified: N frames, M decisions, no gaps detected') that can be referenced in the unclassified hearing record.",
    authority: "50 USC 3091 (Congressional Oversight) / SSCI/HPSCI protocols",
  },
  {
    body: "DoD Inspector General",
    clearance_problem: "IG investigations into use-of-force incidents require verifying what operators saw and decided. The IG office may not hold the program-specific access required for the underlying ISR data. Investigations proceed on logs and testimony — both of which are contested in adversarial reviews.",
    rcv_answer: "RCV provides the IG with a chain-integrity report: all OTR receipts in the review window, verified against the VFA and SRR chains, with any anomalies (missing receipts, chain gaps, timestamp inconsistencies) flagged. The IG verifies process integrity without needing program access.",
    authority: "10 USC 1034 / DoD IG Act / DODIG investigation procedures",
  },
];

const RCV_CONSTRUCTION = [
  {
    step: "Access tier assignment",
    detail: "Each link in the chain has a classification tier. The RCV protocol strips all links down to their hash-only representation — a SHA-256 hash has no classification. The review authority receives the hash tree, not the underlying data.",
  },
  {
    step: "Completeness proof",
    detail: "The RCV includes a Merkle completeness proof: given the SRR root hash (public, since it's just a hash), the review authority can verify that the OTR receipts they received account for every frame in the surveillance window — no gaps, no cherry-picked selections. The proof does not require the underlying frames.",
  },
  {
    step: "Anomaly surface",
    detail: "The RCV surfaces only structural anomalies — chain gaps, receipt timestamp inconsistencies, mismatched chain heads. It does not surface content-based anomalies (which would require seeing the footage). An RCV report says 'chain structurally intact' or 'gap detected at timestamp T' — not 'the video shows X'.",
  },
  {
    step: "Review authority attestation",
    detail: "The review authority (JAG officer, IG investigator, cleared SSCI staff) signs an attestation receipt: 'Chain verified by [authority identity], using RCV protocol, on [date]. Result: [intact / gap at T / anomaly at T]. No underlying classified content was accessed in generating this attestation.' The attestation is unclassified and can be filed in open legal proceedings.",
  },
  {
    step: "Declassification firewall",
    detail: "The RCV protocol explicitly does not expose: frame content, drone sensor parameters, satellite orbital ephemeris details (beyond what's in the public TLE), operator biometric identity (only the hardware key hash), or collection platform type. These are not needed for chain verification and their exclusion is by construction.",
  },
];

const WITHOUT_WITH = [
  { challenge: "Defense counsel challenges chain of custody — claims footage was edited", without: "Government must either produce raw classified footage (declassify) or produce a summary (contestable as incomplete). No middle ground.", with: "RCV Merkle completeness proof demonstrates every frame in the window is accounted for. The defense can verify the proof independently without the footage. The edit claim has no hook." },
  { challenge: "Allied nation board member demands independent verification", without: "Board member cannot access U.S. classified footage. Verification is blocked. Investigation produces 'unable to independently verify' finding.", with: "Board member's cleared technical advisor verifies the RCV hash chain — same result as a cleared U.S. reviewer. The chain is verifiable by any party with access to standard cryptographic tools." },
  { challenge: "'You only showed us the good frames' — selection bias claim", without: "No mechanism to prove the production was complete. The accusation stands without rebuttal.", with: "The RCV completeness proof covers the entire surveillance window with a Merkle root. Any selected subset of receipts can be verified against the root. Missing receipts are detectable." },
  { challenge: "IG investigation into a specific decision — operator claims they acted on incorrect information", without: "IG reconstructs from logs and testimony. Operator's account of what they saw is unverifiable. Investigation produces 'unable to determine' finding.", with: "OTR receipt at the decision moment binds exactly what the operator's headset showed (via VFA). RCV surfaces the receipt to the IG at the appropriate clearance level. The claim is verifiable." },
];

export default function ReviewAuthorityAccess() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      <VerticalSectorHero
        title="Review Authority Access"
        accentWord="Authority"
        subtitle="Cryptographic chain access for oversight boards — redacted evidence provable without exposing classified payloads"
        sector="Defense & ISR"
        gp="GP-#291"
        pcm="PCM-CLXXVIII"
        accent="amber"
        tags={["DoD IG", "Congressional Oversight", "LOAC Review", "Allied Review Boards", "JAG"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            REVIEW AUTHORITY ACCESS · GUARDIAN POSSE
          </span>
          <div className="flex items-center gap-4">
            <Link href="/operator-testimony-receipt" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">OTR →</Link>
            <Link href="/vr-frame-anchor"             className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/precision-evidence-protocol" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD JAG / IG / Congressional Oversight / Allied Review Boards · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Review Authority Access</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Classified Review Problem — Verifying the ISR Chain of Custody Without Declassifying the Footage
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-RAA-001</span>
            <span>GP-#291 RCV · PCM-CLXXVIII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">REQUIRES: OTR (GP-#286) · VFA (GP-#285)</span>
          </div>
          <div className="border border-amber-500/20 bg-amber-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">The structural problem no existing system solves</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              The OTR produces receipts that cryptographically bind what an operator saw and decided. But the review bodies that need to verify those receipts — JAG counsel, LOAC investigation boards, the IG, Congressional oversight — frequently do not hold the clearance level of the underlying ISR footage. Current practice forces a choice: either declassify the footage (operationally damaging) or produce contested summaries (legally vulnerable). The Redacted Chain Verification Receipt (RCV, GP-#291) provides a third option: hash-only verification. The chain is verified; the footage is never exposed.
            </p>
          </div>
        </div>

        {/* PCM Innovation — GP-#291 RCV */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border/30" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">GP Invention</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border/30" />
          </div>
          <div className="rounded-2xl border border-violet-500/40 bg-violet-500/6 p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/30 text-violet-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="text-right">
                <span className="text-[13px] font-mono font-bold border border-violet-500/40 rounded px-1.5 py-px text-violet-400">GP-#291</span>
                <div className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">PCM-CLXXVIII</div>
              </div>
            </div>
            <div>
              <div className="text-[13px] font-bold font-mono tracking-widest text-violet-400">RCV</div>
              <div className="text-lg font-semibold text-foreground mt-0.5">Redacted Chain Verification Receipt</div>
              <div className="text-[13px] font-mono text-muted-foreground/70 mt-1 leading-relaxed">Hash-only chain verification for review authorities without the clearance to see the underlying ISR footage — classified review without declassification. The chain is verified; the footage is never exposed.</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-violet-500/20">
              {[
                { label: "Authority", val: "RCM Rule 505 · DoDD 5100.77 · 50 USC 3091", color: "text-violet-300" },
                { label: "Builds on", val: "OTR (GP-#286) · VFA (GP-#285) · PEP (GP-#289)", color: "text-violet-300" },
                { label: "Status", val: "Preparing for filing · REQUIRES: classified ISR context", color: "text-amber-400" },
              ].map(f => (
                <div key={f.label}>
                  <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">{f.label}</div>
                  <div className={`text-[13px] font-mono leading-snug ${f.color}`}>{f.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* The declassification trap */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Declassification Trap</div>
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="border border-red-500/30 bg-red-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">Option A: Declassify</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">Produce the raw footage. Exposes collection sources, methods, satellite ephemeris, and operator identity. Operationally damaging; often prohibited by existing classification authorities.</p>
            </div>
            <div className="border border-amber-500/30 bg-amber-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">Option B: Summarize</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">Produce an unclassified summary prepared by cleared personnel. Contestable as cherry-picked, incomplete, or biased. Defense counsel's standard attack.</p>
            </div>
            <div className="border border-emerald-500/30 bg-emerald-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Option C: RCV ← new</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">Produce the hash chain. No classified content — only SHA-256 hashes and timestamps. Completeness is cryptographically verifiable. The chain proves itself without exposing what it covers.</p>
            </div>
          </div>
          <div className="border-l-2 border-primary/40 pl-4">
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              A SHA-256 hash has no classification. The RCV protocol produces a verification package that is entirely composed of hashes, timestamps, and chain structure — zero classified content. Any party with access to standard cryptographic tools can verify the package. The OTR receipts can be filed as unclassified exhibits in a court-martial or a Congressional hearing record. They prove the chain was intact without revealing what the chain contains.
            </p>
          </div>
        </div>

        {/* RCV construction */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — RCV Construction (GP-#291 · PCM-CLXXVIII)</div>
          <div className="space-y-2">
            {RCV_CONSTRUCTION.map((s, i) => (
              <div key={s.step} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="text-[13px] font-mono font-bold text-foreground mb-1">{s.step}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Review bodies */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Review Bodies and How RCV Serves Each</div>
          <div className="space-y-2">
            {REVIEW_BODIES.map(r => (
              <div key={r.body} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-start justify-between gap-4 bg-primary/3">
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{r.body}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{r.authority}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">The clearance problem today</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.clearance_problem}</p>
                  </div>
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">RCV answer</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.rcv_answer}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Challenge table */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Legal Challenges Answered</div>
          <div className="space-y-2">
            {WITHOUT_WITH.map(r => (
              <div key={r.challenge} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2 border-b border-border/60 bg-background">
                  <div className="text-[13px] font-mono font-bold text-foreground italic">"{r.challenge}"</div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Without RCV</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.without}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">With RCV</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.with}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chain position */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§5 — Position in the Full Chain</div>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { l: "Drone capture", c: "text-emerald-400" }, { l:"→"},
              { l: "WSV relay", c: "text-emerald-400" }, { l:"→"},
              { l: "VFA render", c: "text-amber-400" }, { l:"→"},
              { l: "OTR decision", c: "text-amber-400" }, { l:"→"},
              { l: "RCV review access ← YOU ARE HERE", c: "text-primary font-bold" }, { l:"→"},
              { l: "PEP admission", c: "text-sky-400" },
            ].map((n,i) => <span key={i} className={`text-[13px] font-mono ${n.c ?? "text-muted-foreground"}`}>{n.l}</span>)}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            RCV is the chain's access layer — it does not add new evidence, it makes existing evidence accessible to review bodies at a lower classification floor. The PEP admissibility bundle (the final step) can now include the RCV attestation as its chain-integrity exhibit — filed as unclassified alongside the classified receipt archive.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The chain proves itself. The footage stays classified.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            RCV is a software-only extension to the OTR infrastructure. The review authority receives a verification package — a structured JSON document of hashes, timestamps, and Merkle proofs. They run a standard cryptographic verification tool (no special hardware, no access to classified systems) and receive a binary result: intact or anomaly. The attestation they produce is unclassified. The underlying chain remains secured.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request JAG / IG Integration Brief
            </a>
            <Link href="/operator-testimony-receipt" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">OTR (foundation) →</Link>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-RAA-001 Rev A · 2026</div>
          <div>GP-#291 (RCV): preparing stage — not yet filed. UCMJ, RCM, DoDD 5100.77, 50 USC 3091 references are for use-case framing only — no affiliation with DoD, JAG Corps, or Congressional committees implied or claimed. "Hash-only verification" does not constitute a legal opinion on classification law or evidence admissibility in any specific proceeding.</div>
        </div>
      </div>
    </div>
  );
}
