/**
 * /acoustic-sensor-receipt
 * Acoustic Sensor Receipt (ASR) — GP-#309 · PCM-CXCVI
 *
 * Chain of custody for drone acoustic sensors, comms intercepts,
 * and maritime acoustic intelligence (ACINT).
 * The audio signal processing chain is completely unanchored today.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Radio, Waves, ShieldCheck, AlertTriangle,
  ArrowRight, ChevronDown, ChevronUp, Mic, Anchor
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Processing pipeline ─────────────────────────────────────────────────── */
const PIPELINE = [
  {
    id: "adc",
    label: "Analog-to-digital conversion",
    sub: "Raw PCM samples from microphone or hydrophone array",
    anchored: true,
    note: "The raw ADC samples are the anchor point — unprocessed digital audio at the sensor's native sample rate and bit depth. SHA-256 of each PCM buffer is the TFC input root.",
    inv: "ASR root anchor",
  },
  {
    id: "filter",
    label: "Bandpass / anti-alias filtering",
    sub: "Frequency selection targeting the signal band of interest",
    anchored: false,
    note: "Filter parameters (passband, stopband, rolloff) determine what frequencies the analyst hears. A lowpass filter that cuts above 4kHz removes voice harmonics that can aid speaker identification. The filter specification must be declared — not assumed from platform defaults.",
    inv: "GP-#309 — filter spec hash",
  },
  {
    id: "nr",
    label: "Noise reduction",
    sub: "Spectral subtraction, Wiener filter, or deep-learning denoising",
    anchored: false,
    note: "Noise reduction modifies the signal. Spectral subtraction can introduce musical noise artifacts that sound like speech fragments. Deep-learning denoisers can remove or attenuate signal components in ways that are non-linear and hard to reverse. The algorithm, model version, and strength parameters must all be bound.",
    inv: "GP-#309 — NR algorithm + model hash + strength",
  },
  {
    id: "enhance",
    label: "Voice / signal enhancement",
    sub: "AGC, equalization, speaker separation, pitch normalization",
    anchored: false,
    note: "Voice enhancement for intelligibility is standard practice — it also changes what the analyst hears. AGC can make a quiet utterance at the beginning of a recording sound as loud as normal speech. The enhancement parameters must be declared per-segment, not per-file.",
    inv: "GP-#309 — enhancement profile hash per segment",
  },
  {
    id: "classify",
    label: "Automated classification",
    sub: "AI-based: speaker ID, language detection, acoustic event classification, ship signature ID",
    anchored: false,
    note: "AI classification results are presented alongside audio in analyst tools. The model version and confidence score at the time of analysis must be bound. A model retrained after the event may classify the same audio differently — the chain must prove which model version produced the classification used in the decision.",
    inv: "GP-#309 — classifier model ID + version hash + confidence per output",
  },
  {
    id: "delivery",
    label: "Analyst delivery / transcript",
    sub: "Processed audio + automated transcript + classification results delivered to analyst workstation",
    anchored: false,
    note: "The delivered package is the final unanchored step. The ASR chain head is published here — linking the raw ADC anchor through all processing stages to the delivered audio and transcript.",
    inv: "ASR chain head — output anchor",
  },
];

/* ─── Legal exposure ──────────────────────────────────────────────────────── */
const LEGAL_GAPS = [
  {
    challenge: "Was the noise reduction algorithm trained on similar acoustic environments?",
    today: "No record. Noise reduction algorithms and model versions are not recorded per audio file. The algorithm used may have been updated between capture and review.",
    asr: "ASR binds the NR algorithm name, version hash, and the noise profile used for estimation. If the algorithm was updated after capture, the receipt proves which version processed the audio.",
  },
  {
    challenge: "What did the speaker actually say vs. what the transcript shows?",
    today: "Transcripts are produced by automated speech recognition with no chain binding the transcript to the processed audio version that generated it. A retranscription of the enhanced audio may differ.",
    asr: "ASR binds the transcript to the SHA-256 of the processed audio that generated it, the ASR model version, language model, and confidence scores per word. The transcript is an anchored output of a specific audio version, not a free-standing document.",
  },
  {
    challenge: "Was AGC applied before the analyst assessed the speaker's emotional state?",
    today: "AGC parameters are system defaults, not recorded per file or per session. An analyst who describes a speaker as 'whispering' may be describing AGC-boosted audio at normal apparent volume.",
    asr: "ASR binds AGC mode (on/off), gain range applied, and the timestamp of each gain event. Analyst perceptions of volume or urgency can be contextualized against the AGC record.",
  },
  {
    challenge: "Is the ship engine signature real or a processing artifact?",
    today: "Maritime acoustic intelligence (ACINT) produces automated classifications of acoustic signatures — propeller cavitation, engine harmonics, hull resonance. The classification model and the processing applied to the raw hydrophone data are not recorded per classification output.",
    asr: "ASR binds the hydrophone array geometry, raw sample hash, each processing stage, and the classification model version + confidence. An acoustic signature identification is anchored to the raw sensor data that generated it.",
  },
  {
    challenge: "Which microphone or hydrophone produced the evidence?",
    today: "Multi-element arrays (drone acoustic arrays, hydrophone strings) combine signals from multiple sensors. The beamforming parameters that determined which direction was 'selected' are not recorded per output frame.",
    asr: "ASR binds the array element configuration, beamforming algorithm, steering direction (azimuth + elevation), and the weighting applied to each element. The spatial origin of the captured signal is on record.",
  },
  {
    challenge: "Was the recording continuous? Are there unexplained gaps?",
    today: "Audio recordings have timestamps but gaps in continuous recording are not declared — they appear as silence or discontinuities. Without a chain, a gap is indistinguishable from a splice.",
    asr: "ASR issues a gap receipt when recording is interrupted — identical model to SFR (GP-#307) for video: timestamp of last sample, gap duration, reason code (BUFFER_OVERFLOW / PLATFORM_MANEUVER / POWER_CYCLE / DELIBERATE_PAUSE). Gaps are declared, bounded, and signed.",
  },
];

/* ─── Maritime ACINT deep-dive ─────────────────────────────────────────────── */
const ACINT_STEPS = [
  { step: "Hydrophone array deployment", detail: "Passive acoustic array — fixed seabed, towed array, or UUV-deployed. Array geometry (element spacing, depth profile) determines the beamforming capability. ASR binds array configuration hash at deployment." },
  { step: "Raw signal capture", detail: "Each hydrophone element records independent PCM streams. The raw multi-channel PCM is the ASR anchor — SHA-256 per buffer, per channel. This is the unprocessed evidence." },
  { step: "Beamforming", detail: "Delay-and-sum or MVDR beamformer steers the array toward a target bearing. Beamforming parameters (steering angle, algorithm, element weights) are bound in the ASR processing receipt — they determine which direction the 'ear' was pointing." },
  { step: "Spectral analysis (LOFAR/DEMON)", detail: "Low-Frequency Analysis and Recording (LOFAR) and Detection of Envelope Modulation on Noise (DEMON) extract frequency-domain signatures — propeller blade rate, shaft rate, engine harmonics. Algorithm parameters and frequency resolution bound per analysis run." },
  { step: "AI signature classification", detail: "The extracted spectral features are passed to a classifier — vessel type, propulsion type, nationality database match confidence. Model ID + version hash + confidence score per classification bound in ASR." },
  { step: "Analyst fusion and reporting", detail: "The analyst receives: beamformed audio, LOFAR/DEMON displays, and AI classification results. The ASR chain head links all of this to the raw hydrophone samples. A court-ordered disclosure produces the full processing chain, not just the final report." },
];

/* ─── Platform applicability ─────────────────────────────────────────────── */
const PLATFORMS = [
  {
    platform: "MQ-9 / MQ-1 with acoustic payload",
    operator: "USAF / SOCOM / Allied Forces",
    sensor: "Directional microphone arrays — shot detection, vehicle classification, comms intercept",
    gap: "Acoustic intercept from drone acoustic payloads is processed by ground station signal processing chains. The processing applied before analyst review is not anchored to the raw sensor capture. Voice intercepts used in prosecutions have been challenged on processing grounds.",
    asr: "ASR binds the drone's acoustic payload serial number, ADC configuration, and all processing stages applied at the ground station. The voice intercept chain runs from drone microphone array to courtroom transcript.",
  },
  {
    platform: "P-8A Poseidon — MAD / Sonobuoy",
    operator: "US Navy / Allied Naval Forces",
    sensor: "Sonobuoy DIFAR arrays + magnetic anomaly detector — ASW and surface ship tracking",
    gap: "Sonobuoy acoustic data is processed in real time aboard the P-8A and transmitted to maritime patrol headquarters. The processing applied to raw sonobuoy signals — bandpass filtering, beamforming, LOFAR processing — is not recorded per output. Ship identification claims based on acoustic signatures are challenged at the processing level.",
    asr: "ASR chains from raw sonobuoy ADC output through all aboard processing to the tactical display. Ship identification claims are anchored to the raw sensor data and the exact processing pipeline that produced the identification.",
  },
  {
    platform: "USCG / CBP — Maritime Surveillance Aircraft",
    operator: "Department of Homeland Security / USCG",
    sensor: "Surveillance radar + FLIR + optional acoustic monitoring in congested waterways",
    gap: "In maritime law enforcement, vessel engine acoustic signatures are increasingly used to correlate vessel identity across multiple intercepts (same vessel tracked over weeks). The acoustic comparison is made against a database, but the processing applied to each intercept sample is not recorded.",
    asr: "ASR receipts for each intercept sample bind the processing pipeline. Cross-intercept acoustic correlation is defensible: the same processing was applied (same filter spec, same algorithm version) — or the difference is declared.",
  },
  {
    platform: "UUV (REMUS / Bluefin / Orca) — Acoustic Mission",
    operator: "US Navy / SOCOM",
    sensor: "Hull-mounted hydrophone arrays — passive search, mine hunting, harbor survey",
    gap: "UUV acoustic missions produce passive recordings of the underwater acoustic environment. Classification of objects of interest (mines, submarines, divers) is performed by AI models after recovery. The model version used for analysis may differ from the model deployed at the time of the mission — no record establishes which model produced the operational classification.",
    asr: "ASR binds the model version at the time of the operational classification decision, not the version currently deployed. The classification is anchored to a specific model state — not the latest model.",
  },
];

export default function AcousticSensorReceipt() {
  const [openGap, setOpenGap] = useState<number | null>(0);
  const [openPlat, setOpenPlat] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            ACOUSTIC SENSOR RECEIPT · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/thermal-frame-chain"         className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">TFC →</Link>
            <Link href="/vr-frame-anchor"             className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/precision-evidence-protocol" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: US Navy / SOCOM / USCG / CBP Air & Marine / DoJ · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Acoustic Sensor Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Drone Acoustic Payloads, Comms Intercepts, and Maritime ACINT Have No Chain of Custody — Six Signal Processing Transforms Between Raw Sensor and Analyst Review, None of Them Anchored
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-ASR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#309 ASR · PCM-CXCVI — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BUILDS ON: TFC (GP-#308) · SFR (GP-#307) · CRTA-E (GP-#01/#02)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The core problem</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Video evidence has VeriGate. Thermal evidence has TFC (GP-#308). Acoustic evidence — drone intercepts, ship engine signatures, sonobuoy data, voice recordings from comms intercept payloads — has nothing. Between the raw ADC sample at the microphone or hydrophone and the audio file or transcript delivered to an analyst, there are six signal processing transforms. Noise reduction modifies the signal. AGC changes perceived volume and urgency. Beamforming determines which direction was 'listened to.' Automated classifiers produce identifications with model versions that may have changed between capture and trial. <span className="text-foreground font-bold">None of this is recorded in the current chain of custody.</span> The Acoustic Sensor Receipt (ASR, GP-#309) closes every one of these gaps.
            </p>
          </div>
        </div>

        {/* Signal processing pipeline */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Signal Processing Pipeline — Six Unanchored Transforms</div>
          <div className="space-y-1.5">
            {PIPELINE.map((step, i) => (
              <div key={step.id} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0 ${step.anchored ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>{i + 1}</div>
                  {i < PIPELINE.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-0.5 ${step.anchored ? "border-emerald-500/40" : "border-amber-500/40"}`}>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-[10px] font-mono font-bold text-foreground">{step.label}</span>
                    <span className={`text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 ${step.anchored ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-400"}`}>
                      {step.anchored ? "raw anchor" : "unanchored"}
                    </span>
                    <span className="text-[8px] font-mono text-primary/70">{step.inv}</span>
                  </div>
                  <div className="text-[8px] font-mono text-muted-foreground mb-1">{step.sub}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{step.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Legal exposure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — Legal Exposure — Six Challenges Answered</div>
          <div className="space-y-1.5">
            {LEGAL_GAPS.map((g, i) => (
              <div key={g.challenge} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenGap(openGap === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{g.challenge}</div>
                  {openGap === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openGap === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Today — no record</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.today}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">ASR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.asr}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Maritime ACINT section */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Anchor className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — Maritime ACINT — The Ship Signature Problem</div>
          </div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-5 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">Why maritime acoustic intelligence is the hardest case</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Maritime ACINT produces vessel identifications from acoustic signatures — propeller cavitation patterns, engine harmonic series, hull resonance frequencies. These identifications can carry high operational and legal consequence: a vessel identified by acoustic signature as a sanctioned flag-of-convenience ship is subject to interdiction. The acoustic signature database comparison is an automated AI classification against a historical library. The processing applied to the raw hydrophone data before comparison — beamforming, spectral extraction, SNR filtering — determines what signature features are presented to the classifier. Without ASR, none of this is on record.
            </p>
          </div>
          <div className="space-y-1.5">
            {ACINT_STEPS.map((s, i) => (
              <div key={s.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                <div>
                  <span className="text-[10px] font-mono font-bold text-foreground">{s.step}: </span>
                  <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ASR gap receipt — audio analog of SFR */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Audio Gap Receipt — The ASR Analog of SFR</div>
          <div className="border border-orange-500/40 bg-orange-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Waves className="w-8 h-8 text-orange-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">Unexplained gaps in audio recordings</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  Audio recordings can have gaps — the recording was paused, the buffer overflowed, the platform maneuvered out of sensor range, or the recording was deliberately stopped. Without a chain, a gap is indistinguishable from a splice — a deliberate removal of audio content. The ASR gap receipt applies the same model as SFR (GP-#307): a signed, timestamped declaration of the gap with a reason code, making the gap a declared and bounded period rather than an unexplained discontinuity.
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">ASR gap receipt fields</div>
                    <ul className="space-y-1">
                      {[
                        "last_sample_hash: SHA-256 of last ADC buffer before gap",
                        "gap_start_timestamp: UTC nanosecond precision",
                        "gap_duration_ms: measured from platform clock",
                        "reason_code: BUFFER_OVERFLOW / PLATFORM_MANEUVER / POWER_CYCLE / DELIBERATE_PAUSE / SENSOR_FAULT",
                        "resume_sample_hash: SHA-256 of first ADC buffer after gap",
                        "nonce: prevents gap receipt replay",
                      ].map((item, i) => (
                        <li key={i} className="flex gap-2 text-[8px] font-mono text-muted-foreground">
                          <span className="text-primary/40 shrink-0">·</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Legal consequence</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">
                      A DELIBERATE_PAUSE receipt proves the recording was intentionally paused — this is different from a splice, which would break the chain without a gap receipt. A BUFFER_OVERFLOW receipt proves the gap was a technical failure, not an editorial choice. The reason code is signed by the sensor node's hardware key at the moment of the gap — it cannot be added retroactively.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Platform applicability */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Platform Applicability</div>
          <div className="space-y-1.5">
            {PLATFORMS.map((p, i) => (
              <div key={p.platform} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenPlat(openPlat === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono font-bold text-foreground">{p.platform}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{p.operator} · {p.sensor}</div>
                  </div>
                  {openPlat === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openPlat === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.gap}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">ASR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.asr}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Prior art boundary */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — Prior Art Boundary</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "STANAG 4609 / MISB audio", detail: "MISB standards include audio metadata: timestamp, channel count, sample rate. No provision for processing chain receipts — filter spec hash, NR model version, AGC parameters, or classifier model hash." },
              { label: "BWC audio chain (VeriGate)", detail: "VeriGate covers body camera audio — SHA-256 of the raw audio file at capture. Not a processing chain receipt. The audio processing applied after capture is not anchored." },
              { label: "Forensic audio standards", detail: "SWGDE guidelines for audio authentication focus on detecting edits in the final audio file — not on anchoring the processing pipeline that produced the file. ASR is a chain model, not a forensic audit." },
              { label: "ASR novelty", detail: "The novel construction is per-stage processing receipts for the acoustic signal chain — each transform (ADC→filter→NR→enhance→classify) issues a receipt binding input hash, processing parameters, and output hash. The gap receipt model (reason-coded, signed, bounded) is novel in the audio domain. No prior art applies CRTA chain structure to acoustic signal processing." },
            ].map(p => (
              <div key={p.label} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-foreground mb-2">{p.label}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The audio chain runs from microphone to courtroom. Right now it stops at the ADC.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            ASR runs as a software agent at the signal processing node — no hardware changes required to the sensor or platform. It intercepts the processing pipeline at each stage and issues a receipt. For ground station processing chains, ASR integrates without airframe modification. For maritime applications, ASR integrates at the sonobuoy processing workstation or UUV mission data recovery station.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Integration Scope
            </a>
            <Link href="/thermal-frame-chain"         className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Thermal Chain →</Link>
            <Link href="/vr-frame-anchor"              className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VFA →</Link>
            <Link href="/wsv-continuity"               className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-ASR-001 Rev A · 2026</div>
          <div>GP-#309 (ASR): preparing stage — not yet filed. Platform designations (MQ-9, P-8A Poseidon, REMUS, Bluefin, Orca XLE) are programs and systems of the United States Department of Defense and US Navy — no affiliation implied. STANAG 4609 and MISB are open standards; references to their scope are factual. SWGDE guidelines are published by the Scientific Working Group on Digital Evidence.</div>
          <div>ASR does not certify the scientific accuracy of signal processing choices — it declares and anchors the choices made. The same emissivity-vs-accuracy distinction that applies to TFC applies here: ASR proves what processing was applied, not that the processing was optimal for the evidentiary context.</div>
        </div>
      </div>
    </div>
  );
}
