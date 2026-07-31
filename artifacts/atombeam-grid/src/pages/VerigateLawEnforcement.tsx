/**
 * /verigate-law-enforcement — VeriGate for Law Enforcement & JAG
 * Audience: Law enforcement evidence custodians, JAG, military IG
 * Guardian Posse, LLC · Supercharge-a-customer spec treatment.
 */
import { Link } from "wouter";
import { Shield, Video, AlertTriangle, CheckCircle2, Scale, Camera } from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "MEASURED" | "SYNTHETIC" }) {
  const s = {
    BUILT:     "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    PROPOSED:  "border-sky-500/50 text-sky-400 bg-sky-500/5",
    MEASURED:  "border-primary/50 text-primary bg-primary/5",
    SYNTHETIC: "border-amber-500/50 text-amber-400 bg-amber-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

function Article({ n, title, icon, children, tag }: { n: string; title: string; icon?: React.ReactNode; children: React.ReactNode; tag?: "BUILT" | "PROPOSED" | "MEASURED" | "SYNTHETIC" }) {
  return (
    <article className="border-l-2 border-primary/30 pl-6 mb-12">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[13px] font-mono text-primary uppercase tracking-widest">{n}</span>
        {tag && <Tag t={tag} />}
      </div>
      <div className="flex items-center gap-2 mb-4">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <h2 className="font-serif text-xl font-bold">{title}</h2>
      </div>
      {children}
    </article>
  );
}

const EVIDENCE_FAMILIES = [
  {
    id: "A", label: "Codec Lossless Allowlist", color: "primary",
    desc: "A curated allowlist of lossless video codecs (FFV1, HuffYUV, Lagarith, UT Video). Any recording that uses a codec outside this list is flagged — not blocked, but disclosed. This is the first gate: if the codec changed between capture and submission, it may have passed through a lossy re-encode that introduced artificial degradation or removed artifacts.",
    tag: "BUILT" as const,
    legal: "Establishes the codec provenance question: 'Was this recording re-encoded at any point?' An answer of 'unknown' is now detectable.",
  },
  {
    id: "B", label: "GOP Merkle Tree", color: "sky",
    desc: "Each Group of Pictures (GOP) has its I-frame (keyframe) SHA-256-hashed and committed as the leaf node 0 of a Merkle tree. A recording that has had a single frame removed, duplicated, or substituted will produce a different Merkle root. The root is committed in the VeriGate receipt at capture time.",
    tag: "BUILT" as const,
    legal: "Proves frame-level integrity: 'The recording contains the same frames, in the same order, as when the receipt was issued.'",
  },
  {
    id: "C", label: "Temporal pHash Hamming Chain", color: "emerald",
    desc: "A perceptual hash is computed for each frame. Adjacent frames are compared via Hamming distance. Distance 0–25: consecutive frames are visually similar (normal video). Distance 26–45: suspect — potential cut or substitution. Distance >45: altered — scene discontinuity inconsistent with normal video flow. The Hamming distance sequence is committed in the receipt.",
    tag: "BUILT" as const,
    legal: "Detects post-capture editing: cuts, splices, inserted frames, and removed sequences produce Hamming spikes that are recorded in the receipt chain.",
  },
  {
    id: "D", label: "Frame Sequence Gap Detection", color: "violet",
    desc: "Frame presentation timestamps are monotonically increasing in an unaltered recording. Any removal of frames creates a timestamp gap — a discontinuity in the sequence that cannot be produced by normal capture. Gap positions and magnitudes are committed in the receipt.",
    tag: "BUILT" as const,
    legal: "Detects deletions: 'Frames were removed between timecode X and timecode Y.' The position is provable from the receipt; the content is not recoverable, but the gap is.",
  },
  {
    id: "E", label: "CRTA Iterative Frame-Tag Chain", color: "rose",
    desc: "A Compliance Receipt and Tag Attestation (CRTA) tag is computed over each frame's hash, chained to the previous frame's tag via HMAC-SHA-384. The final tag in the chain covers the entire recording. Any alteration to any frame breaks every subsequent tag. The chain tag is the VeriGate receipt's primary evidence anchor.",
    tag: "BUILT" as const,
    legal: "The core tamper-evidence primitive: 'The recording is exactly as it was when the CRTA chain was sealed.' Unalterable without breaking the chain.",
  },
];

const USE_CASES = [
  {
    title: "Body-worn camera footage",
    icon: <Camera className="w-4 h-4" />,
    built: ["VeriGate receipt can be issued at any point after capture and proves the recording has not been altered from that point forward", "CRTA chain covers the full recording", "Hamming gate detects post-incident clip splicing"],
    proposed: ["Real-time receipt issuance at the camera itself (requires firmware integration with Axon/Motorola)", "Automated chain validation at evidence management system ingestion"],
    context: "Chain-of-custody challenges in use-of-force cases have resulted in successful suppression motions where the prosecution could not prove the footage was unaltered between capture and submission. VeriGate provides a cryptographic answer to 'Has this video been edited?'",
  },
  {
    title: "Weapon systems / UAV feed",
    icon: <Video className="w-4 h-4" />,
    built: ["VeriGate designed with weapon systems video context — James Collins's military background includes weapon systems video and broadcasting", "GOP Merkle tree and CRTA chain built for long-duration, low-bandwidth military video formats"],
    proposed: ["Integration with TCDL / ROVER ground station recording systems", "DoD IG investigative package export format"],
    context: "Military IG investigations involving use-of-force, ROE compliance, and strike video require proving that the recording submitted is the recording captured. Current practice relies on custody logs and chain-of-custody forms — which are mutable.",
  },
  {
    title: "Interrogation & interview room recording",
    icon: <Scale className="w-4 h-4" />,
    built: ["VeriGate receipt issued at session close proves the recording has not been clipped or edited", "Frame sequence gap detection catches segment deletions"],
    proposed: ["Integration with Digital Ally, NICE, or Axon interview room systems", "JAG case package export with receipt bundle"],
    context: "Defense counsel challenges to interrogation recordings under Article 31 UCMJ frequently include questions about recording completeness. VeriGate answers the completeness question mathematically.",
  },
];

export default function VerigateLawEnforcement() {
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PageMeta
        title="VeriGate Law Enforcement — Cryptographic Video Chain of Custody"
        description="VeriGate's five evidence families for law enforcement body cam footage, JAG proceedings, and military IG review. Cryptographic proof a recording was not altered. Five families built and demonstrable. Guardian Posse, LLC."
        path="/verigate-law-enforcement"
      />
      {/* PCM hero glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[420px] rounded-full bg-cyan-500/8 blur-[130px] pointer-events-none" />
      <div className="absolute top-24 right-1/4 w-[320px] h-[220px] rounded-full bg-violet-500/5 blur-[90px] pointer-events-none" />
      <div className="absolute top-12 left-1/4 w-[260px] h-[170px] rounded-full bg-cyan-500/5 blur-[70px] pointer-events-none" />

      {/* VeriGate hero */}
      <section className="relative pt-32 pb-10 px-6">
        <div className="container mx-auto max-w-4xl space-y-3">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">Guardian Posse, LLC · VeriGate Division · GP-VGATE-LE-001 · Unclassified</div>
          <div className="flex items-baseline flex-wrap gap-x-0">
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#00E5FF 0%,#67E8F9 45%,#00E5FF 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 28px rgba(0,229,255,0.32))' }}>Veri</span>
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#8B5CF6 0%,#A78BFA 55%,#8B5CF6 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 22px rgba(139,92,246,0.32))' }}>Gate</span>
            <span className="text-[30px] md:text-[40px] font-black tracking-tight leading-none text-foreground ml-3">Law Enforcement</span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Cryptographic video chain-of-custody for law enforcement evidence, JAG proceedings, and military IG review.
            Architecture built and demonstrable — hardware integration proposed. Honest limits documented.
          </p>
          <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground pt-1">
            <span className="text-amber-400 font-bold">STATUS: ARCHITECTURE BUILT · HARDWARE INTEGRATION PROPOSED</span>
            <Link href="/verigate-pi-testbed" className="text-primary hover:underline">VeriGate Technical Spec →</Link>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-6 pb-16 max-w-4xl">

        {/* Honesty brief */}
        <div className="border border-border/40 bg-muted/5 px-5 py-4 mb-14 text-[13px] font-mono text-muted-foreground leading-relaxed">
          <span className="text-foreground font-bold">Honest scope: </span>VeriGate's five evidence families are built and demonstrable. Integration with existing body cam hardware (Axon, Motorola, Digital Ally) is proposed — requiring firmware or recording system API access. VeriGate can be applied to any video file after capture and prove the recording has not been altered from that point forward. It cannot recover deleted content or prove what happened before a receipt was issued.
        </div>

        <Article n="§1" title="The Chain-of-Custody Problem" icon={<AlertTriangle className="w-5 h-5" />}>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">Video evidence in legal proceedings faces a structural challenge: the prosecution must prove the recording submitted is the recording captured. Chain-of-custody logs and evidence bags prove physical custody — they do not prove digital content integrity. A digital file can be edited without any physical custody violation.</p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">Defense challenges take three forms:</p>
          <div className="space-y-2 mb-4">
            {[
              { q: "Was the recording clipped?", detail: "Frames removed from the beginning or end of an incident — the most common challenge. Standard body cam metadata does not prove completeness." },
              { q: "Were frames spliced or substituted?", detail: "Less common but increasingly feasible with AI video editing. A single substituted frame changes the evidentiary meaning of an incident." },
              { q: "Was the recording re-encoded?", detail: "Passing a recording through a video editor (even without changes) re-encodes it — altering the binary content and introducing ambiguity about whether the content changed." },
            ].map(c => (
              <div key={c.q} className="border border-border/60 rounded p-3">
                <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{c.q}</div>
                <p className="text-[13px] font-mono text-muted-foreground">{c.detail}</p>
              </div>
            ))}
          </div>
          <div className="border border-primary/20 bg-primary/5 p-4">
            <p className="text-[13px] font-mono text-primary leading-relaxed"><strong>VeriGate's answer:</strong> A receipt issued at a specific point in time proves — mathematically — that the recording has not been altered from that point forward. The proof is not a log entry. It is an HMAC-SHA-384 chain covering every frame. Altering any frame breaks every subsequent tag.</p>
          </div>
        </Article>

        <Article n="§2" title="Five Evidence Families" tag="BUILT">
          <p className="text-[13px] font-mono text-muted-foreground mb-6">VeriGate provides five independent evidence families. Each answers a different version of the alteration question. They are designed to be used together — any one alone is weaker than the combination.</p>
          <div className="space-y-4">
            {EVIDENCE_FAMILIES.map(f => (
              <div key={f.id} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`text-[13px] font-mono font-bold text-${f.color === "primary" ? "primary" : `${f.color}-400`}`}>Family {f.id}</span>
                    <span className="text-[13px] font-mono font-bold text-foreground">{f.label}</span>
                    <Tag t={f.tag} />
                  </div>
                </div>
                <div className="p-4">
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-3">{f.desc}</p>
                  <div className="border-l-2 border-emerald-500/30 pl-3">
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-1">Legal posture</div>
                    <p className="text-[13px] font-mono text-muted-foreground italic">{f.legal}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§3" title="What a Court or JAG Sees">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">When VeriGate is used as evidence, the submission includes the video file and the VeriGate receipt bundle. The bundle is human-readable JSON — not a black box. Any party can independently re-verify the receipt chain against the submitted file.</p>
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div className="border border-border/60 rounded p-4">
              <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Without VeriGate</div>
              {[
                "Video file + chain-of-custody form",
                "No way to prove the binary content matches what was captured",
                "Defense can challenge completeness without proof",
                "Re-encoding history unknown",
                "Frame deletion undetectable",
              ].map(s => <div key={s} className="text-[13px] font-mono text-red-400/80 flex items-start gap-1.5 mb-1"><span>✗</span>{s}</div>)}
            </div>
            <div className="border border-emerald-500/30 bg-emerald-500/5 rounded p-4">
              <div className="text-[13px] font-mono uppercase tracking-widest text-emerald-400 mb-3">With VeriGate</div>
              {[
                "Video file + VeriGate receipt bundle",
                "CRTA frame-tag chain: any alteration breaks the chain",
                "Frame sequence gap detection: deletions produce timestamp discontinuities",
                "Hamming chain: splices produce detectable distance spikes",
                "Independent re-verification: any party can run the check",
              ].map(s => <div key={s} className="text-[13px] font-mono text-emerald-400/80 flex items-start gap-1.5 mb-1"><span>✓</span>{s}</div>)}
            </div>
          </div>
          <div className="border border-amber-500/30 bg-amber-500/5 rounded p-4">
            <div className="text-[13px] font-mono uppercase tracking-widest text-amber-400 mb-2">What VeriGate cannot prove</div>
            <div className="space-y-1">
              {[
                "Content that was never recorded — VeriGate proves what is there; it cannot prove what was never captured",
                "Alterations made before the receipt was issued — VeriGate's guarantee starts at receipt issuance, not at capture",
                "The accuracy of what the recording depicts — VeriGate proves integrity, not truth",
              ].map(s => <p key={s} className="text-[13px] font-mono text-muted-foreground">· {s}</p>)}
            </div>
          </div>
        </Article>

        <Article n="§4" title="Use Cases" tag="BUILT">
          <div className="space-y-6">
            {USE_CASES.map(u => (
              <div key={u.title} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
                  <span className="text-muted-foreground">{u.icon}</span>
                  <span className="text-[13px] font-mono font-bold text-foreground">{u.title}</span>
                </div>
                <div className="p-4">
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-4 italic">{u.context}</p>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Built now</div>
                      {u.built.map(b => <p key={b} className="text-[13px] font-mono text-muted-foreground mb-1 flex items-start gap-1"><span className="text-emerald-400 shrink-0">✓</span>{b}</p>)}
                    </div>
                    <div>
                      <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">Proposed (integration required)</div>
                      {u.proposed.map(p => <p key={p} className="text-[13px] font-mono text-muted-foreground mb-1 flex items-start gap-1"><span className="text-sky-400 shrink-0">→</span>{p}</p>)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§5" title="Team Context — Why This Architecture" icon={<Shield className="w-5 h-5" />}>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">VeriGate was not built in response to a market survey. James Collins's 16-year military career included weapon systems video and broadcasting — he operated within systems where video chain-of-custody was a real operational requirement, not a compliance checkbox. The five evidence families reflect that operational context: the questions are the questions that JAG and IG investigators actually ask.</p>
          <div className="border border-primary/20 bg-primary/5 p-4">
            <p className="text-[13px] font-mono text-primary leading-relaxed">The architecture is designed around the honest limit: a receipt proves integrity from the moment it is issued. Everything before that moment is covered by traditional chain-of-custody. VeriGate does not compete with chain-of-custody logs — it proves what they cannot: that the digital content has not changed after a specific point in time.</p>
          </div>
        </Article>

        <Article n="§6" title="Pilot Engagement" tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">A pilot is straightforward: we issue a VeriGate receipt on any video file you provide (unclassified, no PII required for the proof-of-concept), demonstrate re-verification, and show what the receipt bundle looks like in a court submission context. The pilot costs nothing but an hour of your time.</p>
          <div className="space-y-2">
            {[
              { step: "1", label: "Provide a sample video (unclassified)", detail: "Any body cam clip or training footage — no live case material needed for the proof-of-concept." },
              { step: "2", label: "VeriGate receipt issuance (live)", detail: "We run all 5 evidence families against the clip and produce a receipt bundle in your presence. The computation is transparent — you see the hash inputs and outputs." },
              { step: "3", label: "Tamper demonstration", detail: "We edit one frame of the clip and run the verification check. You see exactly which family fails and at what position." },
              { step: "4", label: "Court submission review", detail: "We walk through what the receipt bundle looks like as an exhibit — plain-English explanation of each family that a non-technical judge or JAG officer can follow." },
            ].map((s, i, a) => (
              <div key={s.step} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[13px] font-mono font-bold bg-primary/20 text-primary shrink-0">{s.step}</div>
                  {i < a.length - 1 && <div className="w-px flex-1 bg-border/40 my-1" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-3 mb-1">
                  <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{s.label}</div>
                  <p className="text-[13px] font-mono text-muted-foreground">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="font-serif text-lg font-bold mb-1">One hour to demonstrate the proof</div>
            <p className="text-[13px] font-mono text-muted-foreground">Bring a video clip. We'll show you what chain-of-custody looks like when it's mathematical, not administrative.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">Contact Us</a>
            <Link href="/verigate-pi-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Technical Spec →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-VGATE-LE-001 Rev A · 2026</div>
          <div>Five evidence families: BUILT. Hardware integration (body cam firmware / recording system API): PROPOSED. Patents GP-#01/#02/#28 (submitted — not granted).</div>
          <div>VeriGate proves integrity from receipt issuance forward. It does not prove content before that point, deleted content, or the truth of what is depicted. These limits are by design and are disclosed.</div>
        </div>
      </div>
    </div>
  );
}
