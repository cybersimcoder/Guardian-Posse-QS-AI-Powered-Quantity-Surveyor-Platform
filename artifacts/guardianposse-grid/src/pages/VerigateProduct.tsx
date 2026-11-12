import {
  Shield, Activity, Server, Terminal, Building2,
  Check, Radio, FileText, Download, Lock, CheckCircle2, LockKeyhole, Zap, FileCode2, Cpu, FileCheck2, Network, ShieldCheck
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { motion, AnimatePresence } from 'framer-motion';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import VerigateNativeEvidenceCard from './VerigateNativeEvidenceCard';

function ClaimTag({ type }: { type: 'Built' | 'Measured' | 'Proposed' | 'Synthetic' | 'Disclosure' }) {
  const styles = {
    Built: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
    Measured: 'border-primary/30 bg-primary/10 text-primary',
    Proposed: 'border-sky-400/30 bg-sky-400/10 text-sky-400',
    Synthetic: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
    Disclosure: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  };
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 border text-[9px] font-mono font-bold uppercase tracking-widest rounded-sm ${styles[type]}`}>
      {type}
    </span>
  );
}

const CAPABILITIES = [
  {
    id: 'VG-ES',
    state: 'Built' as const,
    title: 'Payload evidence binding',
    subtitle: 'GP-#701 · VG-DXI · VG-ES',
    color: 'text-emerald-400',
    description: 'Bind synthetic structured payload envelopes to deterministic SHA-256 receipt digests. The non-keyed digest is tamper evidence, not authentication.',
    claims: [
      'SHA-256 binding for the evaluated payload envelope',
      'Non-keyed tamper evidence, not identity authentication',
    ]
  },
  {
    id: 'VG-IV',
    state: 'Built' as const,
    title: 'Independent verification',
    subtitle: 'GP-#702 · VG-DXII · VG-IV',
    color: 'text-emerald-400',
    description: 'Re-derive receipt integrity from the retained evidence and exact hash preimage. Clean verified, drifted caveated, corrupted/injected rejected.',
    claims: [
      'Five deterministic checks required for full verification',
      'Strict clean / drifted / rejected state mapping',
    ]
  },
  {
    id: 'VG-OA',
    state: 'Built' as const,
    title: 'Standalone local evaluation',
    subtitle: 'GP-#703 · VG-DXIII · VG-OA',
    color: 'text-emerald-400',
    description: 'Run the bundled Node.js command-line verifier and acceptance scenarios on a disconnected Linux host without an API or database.',
    claims: [
      'Standalone bundled Node.js CLI',
      'Executes deterministic checks locally',
    ]
  },
  {
    id: 'VG-SI',
    state: 'Built' as const,
    title: 'Native source readback',
    subtitle: 'GP-#704 · VG-DXIV · VG-SI',
    color: 'text-emerald-400',
    description: 'Read retained Pi and Nucleus Field receipts through an owner-scoped authenticated API. Re-verify enrolled source signatures and immediate predecessor bindings; production acceptance remains separate.',
    claims: [
      'Owner-scoped native receipt re-verification',
      'Historical evidence, active credentials, and freshness shown separately',
    ]
  },
];

export default function VerigateProduct() {
  return (
    <div className="min-h-screen bg-background text-foreground relative selection:bg-primary/30 selection:text-foreground verigate-page">
      <Helmet>
        <title>VeriGate Edge Evaluation Runtime — Guardian Posse</title>
        <meta name="description" content="VeriGate Edge Evaluation Runtime runs five deterministic checks over synthetic governed payloads in a signed standalone Linux kit." />
        <meta property="og:title" content="VeriGate Edge Evaluation Runtime — Guardian Posse" />
        <meta property="og:description" content="Evaluate deterministic payload-verification behavior with a signed standalone Linux kit and exact acceptance scenarios." />
        <meta property="og:type" content="website" />
      </Helmet>

      <AIGovAmbient />
      <div className="noise-overlay pointer-events-none fixed inset-0 z-0 opacity-20" />

      <main className="relative z-10 max-w-4xl mx-auto py-24 px-6">

        {/* Masthead */}
        <div className="border-2 border-border/50 bg-card/20 p-6 md:p-10 mb-16 relative overflow-hidden card-glow">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none text-foreground">
            <LockKeyhole className="w-64 h-64 -mt-10 -mr-10" />
          </div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 border-b border-border/30 pb-8 relative z-10">
            <div className="max-w-2xl">
              <h3 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3 font-bold">Guardian Posse, LLC · Verified AI Systems</h3>
              <h1 className="font-serif text-3xl md:text-5xl lg:text-6xl font-medium tracking-tight text-foreground leading-[1.1]">
                VeriGate Edge<br />Evaluation Runtime
              </h1>
              <p className="text-[13px] font-mono text-emerald-400 mt-4 uppercase tracking-widest font-bold">
                Technical Specification & Disclosure of Capability
              </p>
              <p className="mt-6 max-w-xl text-base text-foreground/90 leading-relaxed">
                Precise customer-verifiable R&D gate for synthetic governed payloads. Deterministic checks · Offline review · Exact acceptance evidence.
              </p>
              <p className="mt-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                 Inspect which synthetic payload passed, was caveated, or was rejected—and why.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a href="#schedule-a" className="inline-flex items-center justify-center rounded bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-[0_0_30px_rgba(0,229,255,0.2)] hover:shadow-[0_0_45px_rgba(0,229,255,0.35)] transition-all" data-testid="link-schedule-a">
                  View Commercial Terms
                </a>
                <a href="#scope-and-disclosure" className="text-xs font-mono text-muted-foreground underline underline-offset-4 hover:text-primary transition-colors" data-testid="link-hardware-spec">
                  Read Scope & Disclosure
                </a>
              </div>
            </div>
            <div className="text-left md:text-right shrink-0">
              <div className="inline-block border border-amber-500/30 bg-amber-500/5 text-amber-500 text-[9px] font-mono px-2 py-1 uppercase tracking-widest font-bold">
                 Unclassified // Synthetic Evidence
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 font-mono text-[10px] text-muted-foreground relative z-10">
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">DOCUMENT NO.</span>
              <span className="text-foreground font-bold">GP-SPEC-801</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">REVISION</span>
              <span className="text-foreground font-bold">0.1.0</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">ISSUED</span>
               <span className="text-foreground font-bold">2026-09-15</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">STATUS</span>
               <span className="text-emerald-400 font-bold">EVALUATION RELEASE</span>
            </div>
          </div>
        </div>

        {/* Recitals */}
        <div className="mb-16 text-sm text-muted-foreground leading-relaxed font-serif text-lg border-l-2 border-primary/30 pl-6">
          <p className="mb-4">
            This instrument sets forth the operational evidence and current capability boundaries of the VeriGate Edge Evaluation Runtime. It is provided by Guardian Posse, LLC to designated technical evaluators.
          </p>
          <p>
             <strong className="text-foreground font-semibold">Purpose:</strong> To establish repeatable evidence of deterministic payload-check behavior for synthetic governed envelopes. It is binding only as a statement of current capability, not of fielded performance for production data flows or media.
          </p>
        </div>

        {/* Technical Articles */}
        <div className="space-y-16">

           <article id="scope-and-disclosure" className="pl-6 border-l-2 border-border/30 relative scroll-mt-28">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§1</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Scope & Architecture
              <ClaimTag type="Built" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed space-y-4">
              <p>
                 The VeriGate Edge Evaluation Runtime currently operates as a <strong>customer-verifiable R&D gate</strong>. It evaluates synthetic governed payload envelopes and emits digest-stamped evaluation receipts.
              </p>
              <p>
                 This allows evaluators to inspect canonical input hashing, check outcomes, verdict derivation, and repeatability. The runtime executes <strong>five deterministic checks</strong>. A non-keyed SHA-256 receipt digest serves as tamper evidence, not identity authentication; sequence and replay protection are not provided.
              </p>
            </div>
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§2</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Honest Disclosure & Limitations
              <ClaimTag type="Disclosure" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed space-y-4">
              <p className="font-bold text-foreground">
                The downloadable 0.1.0 evaluation kit has the exclusions below. The platform now has a separate owner-scoped native receipt readback; its evidence and acceptance boundaries are shown separately.
              </p>
              <ul className="list-disc pl-5 space-y-2 text-muted-foreground/90">
                <li><strong>Media Exclusion:</strong> Media, video, and image sealing implementations are explicitly excluded from this release.</li>
                <li><strong>Evaluation Kit API Scope:</strong> The standalone kit does not include a production API/auth service or real decoder telemetry. The platform native-source adapter uses existing authenticated Pi and Nucleus Field receipt stores.</li>
                <li><strong>Evaluation Receipt Provenance:</strong> The kit's receipts remain unkeyed digests; fitted calibration is excluded. The separate native-source adapter re-verifies enrolled Ed25519 source evidence and, for Nucleus Field, its retained Hub chain tag.</li>
                <li><strong>No Execution Guarantees:</strong> Does not provide latency/WCET guarantees, certifications, or automatic compliance.</li>
                <li><strong>Signature Scope:</strong> The detached publisher signature authenticates the downloadable release archive only, not the runtime receipts themselves.</li>
              </ul>
              <div className="border border-amber-500/20 bg-amber-500/5 p-4 rounded mt-6">
                <p className="text-amber-500 font-mono text-[11px] uppercase font-bold leading-relaxed">
                  Notice: Tunable and pre-fielded elements described herein may or may not require updates or revision as operational data arrives.
                </p>
              </div>
            </div>
            <VerigateNativeEvidenceCard />
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§3</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
               Exhibit: Standalone Evaluation Terminal
              <ClaimTag type="Synthetic" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6">
              <p>
                 The signed kit bundles a standalone Node.js command-line runtime and fixed synthetic envelopes. It requires no API, database, or network connection after installation.
              </p>
            </div>

            <motion.div 
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="relative border border-border bg-black shadow-2xl"
            >
              <div className="flex items-center border-b border-border bg-card/50 px-4 py-3">
                <div className="flex gap-2">
                  <div className="h-3 w-3 rounded-full bg-border/50" />
                  <div className="h-3 w-3 rounded-full bg-border/50" />
                  <div className="h-3 w-3 rounded-full bg-border/50" />
                </div>
                <div className="ml-4 font-mono text-[10px] text-muted-foreground uppercase tracking-widest">
                     verigate-edge acceptance
                </div>
              </div>
              <div className="p-6 font-mono text-[13px] leading-relaxed text-muted-foreground/80 overflow-x-auto selection:bg-emerald-400/20 selection:text-emerald-300">
                 <p><span className="text-emerald-400">$</span> ./acceptance.sh</p>
                 <p className="mt-3 text-foreground">&gt; Running fixed synthetic envelopes...</p>
                 <p>&gt; clean <span className="text-emerald-400">VERIFIED</span></p>
                 <p>&gt; drifted <span className="text-amber-400">CAVEATED</span></p>
                 <p>&gt; corrupted <span className="text-red-400">REJECTED</span></p>
                 <p>&gt; injected <span className="text-red-400">REJECTED</span></p>
                 <p className="mt-5 text-cyan-300">PASS: verdict, confidence, and input hash reproduced</p>
              </div>
            </motion.div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="/guardianposse-grid/verigate-first-use-case"
                className="text-xs font-mono text-muted-foreground border border-border px-4 py-2 hover:bg-card/80 transition-colors"
                data-testid="link-demo-online"
              >
                Launch Verification Demo
              </a>
              <a
                href="/guardianposse-grid/verigate-sovereign-bridge"
                className="text-xs font-mono text-muted-foreground border border-border px-4 py-2 hover:bg-card/80 transition-colors"
                data-testid="link-demo-bridge"
              >
                Review Sovereign Bridge
              </a>
            </div>
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§4</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
               Method: Governed Properties
               <ClaimTag type="Disclosure" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6">
              <p>
                The following mechanisms are represented by the present VeriGate proof implementation. Any mathematical claim is limited to the property checked by its corresponding validation gate; empirical performance on production data has not been established.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              {CAPABILITIES.map((inv) => (
                <div key={inv.id} className="rounded-xl border border-border/50 bg-card/20 p-5 hover:bg-card/40 transition-colors">
                  <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${inv.color}`}>
                     {inv.subtitle} <ClaimTag type={inv.state} />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">{inv.title}</h3>
                  <p className="text-xs text-muted-foreground mb-4 leading-relaxed">{inv.description}</p>
                  <ul className="space-y-1.5 mb-4">
                    {inv.claims.slice(0, 2).map((claim, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[11px] text-muted-foreground/80">
                        <Check className={`w-3 h-3 mt-0.5 shrink-0 ${inv.color}`} />
                        <span>{claim}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </article>

          <article id="schedule-a" className="pl-6 border-l-2 border-border/30 relative mt-16 scroll-mt-28">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§5</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Schedule A: Commercial Terms & Download
               <ClaimTag type="Built" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6 space-y-4">
              <p>
                  The following software distribution represents the <strong>VeriGate Edge Evaluation Runtime v0.1.0</strong>. Acceptance requires an independently pinned Ed25519 publisher key, verification of the exact archive hash, exact release manifest and SPDX 2.3 SBOM, four required scenario outcomes, deterministic verdict/confidence/input-hash replay, and explicit limitations acknowledgement.
              </p>
              <p>
                Pricing is provisional pending competitive market validation and may be revised for future offers, without changing accepted orders. All claims are limited as acknowledged in §2.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6 mt-10">

              {/* Free Eval */}
              <div className="rounded-xl border border-border/50 bg-background p-6 flex flex-col">
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Evaluation Kit</h3>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-6 font-bold">Self-Managed Runtime</p>
                <div className="text-3xl font-bold text-foreground mb-6">$0</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Evaluation runtime archive</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Ed25519 publisher signature check</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Synthetic scenario templates</span>
                  </li>
                </ul>
                <div className="space-y-2 mt-auto">
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux.kit" download="verigate-edge-evaluation-runtime-0.1.0-linux.kit" className="flex items-center justify-center gap-2 w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors" data-testid="link-download-kit">
                    <Download className="w-4 h-4" /> Download Eval Kit
                  </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux.kit.sha256" download="verigate-edge-evaluation-runtime-0.1.0-linux.kit.sha256" className="flex items-center justify-center gap-2 w-full py-2 rounded text-muted-foreground hover:text-foreground text-xs font-mono transition-colors" data-testid="link-download-sha">
                    <Lock className="w-3 h-3" /> Get SHA-256 Sidecar
                  </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux.kit.sig" download="verigate-edge-evaluation-runtime-0.1.0-linux.kit.sig" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground" data-testid="link-download-signature">
                     Detached Ed25519 signature
                   </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux.kit.key-id" download="verigate-edge-evaluation-runtime-0.1.0-linux.kit.key-id" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground">
                     Expected publisher key ID
                   </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux-install.sh" download="verigate-edge-evaluation-runtime-0.1.0-linux-install.sh" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground" data-testid="link-download-installer">
                     Signed installer
                   </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sig" download="verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sig" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground">
                     Installer signature
                   </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sha256" download="verigate-edge-evaluation-runtime-0.1.0-linux-install.sh.sha256" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground" data-testid="link-download-installer-sha">
                     Installer checksum
                   </a>
                   <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux-INSTALL.md" download="verigate-edge-evaluation-runtime-0.1.0-linux-INSTALL.md" className="block text-center text-[10px] font-mono text-muted-foreground underline underline-offset-4 hover:text-foreground" data-testid="link-download-runbook">
                     Signed install runbook
                   </a>
                </div>
              </div>

              {/* Controlled Deployment */}
              <div className="rounded-xl border border-primary/50 bg-primary/5 p-6 flex flex-col relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[9px] font-mono font-bold px-2 py-1 uppercase tracking-widest">
                  Standard
                </div>
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Controlled Deployment</h3>
                 <p className="text-[10px] font-mono text-primary uppercase tracking-widest mb-6 font-bold">One Controlled Evaluation</p>
                <div className="text-3xl font-bold text-foreground mb-1">$39,900</div>
                <div className="text-xs text-muted-foreground mb-5">per year</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>One controlled evaluation environment; production use excluded unless separately accepted</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>Commercial evaluation license</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>Business-hours best-effort defect triage</span>
                  </li>
                </ul>
                <div className="mt-auto">
                  <a href="mailto:sales@guardianposse.com?subject=VeriGate Controlled Deployment" className="flex items-center justify-center w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-bold shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.35)] transition-all" data-testid="link-buy-standard">
                    Contact Sales
                  </a>
                </div>
              </div>

              {/* Multi Deployment */}
              <div className="rounded-xl border border-border/50 bg-background p-6 flex flex-col">
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Multi Deployment</h3>
                 <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-6 font-bold">Up to 5 Evaluation Environments</p>
                <div className="text-3xl font-bold text-foreground mb-1">$149,000</div>
                <div className="text-xs text-muted-foreground mb-5">per year</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                     <span>Up to five controlled evaluation environments</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                     <span>Program integration scope defined by order</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                     <span>Business-hours best-effort defect triage</span>
                  </li>
                </ul>
                <div className="mt-auto">
                  <a href="mailto:sales@guardianposse.com?subject=VeriGate Multi Deployment" className="flex items-center justify-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors" data-testid="link-buy-multi">
                    Contact Sales
                  </a>
                </div>
              </div>

            </div>

            <div className="mt-6 flex justify-center">
               <a href="/guardianposse-grid/downloads/verigate/0.1.0/verigate-release-signing-key.pub.pem" download="verigate-release-signing-key.pub.pem" className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded text-muted-foreground hover:text-foreground text-[11px] font-mono uppercase tracking-widest transition-colors" data-testid="link-download-trust-key">
                 <Lock className="w-3 h-3" /> Convenience key — independently confirm before acceptance
              </a>
            </div>
          </article>

          {/* Attestation */}
          <div className="mt-24 pt-8 border-t border-border/30 text-xs font-mono text-muted-foreground/60 max-w-3xl">
            <p className="mb-4 uppercase tracking-widest text-emerald-500/50 font-bold">Execution & Attestation</p>
            <p className="mb-4">
              I attest that the capabilities described herein represent the exact bounds of the VeriGate Edge Evaluation Runtime as evaluated against synthetic evidence patterns. It is explicitly not a certification or production guarantee.
            </p>
            <p className="mb-6 text-amber-500/60 font-bold">
              NOTICE: Tunable and pre-fielded elements described herein may or may not require updates or revision as operational data arrives.
            </p>
            <div className="flex gap-12">
              <div>
                <p className="mb-1">GUARDIAN POSSE, LLC</p>
                <p>2026 // GP-SPEC-801</p>
              </div>
              <div>
                <p className="mb-1">AUTHORIZED PUBLISHER</p>
                 <p>Exact Ed25519 key ID supplied with each release</p>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
