import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { 
  TerminalSquare, ShieldCheck, Download, 
  Cpu, FileCode2, ArrowRight,
  Server, HardDrive, RefreshCw,
  LockKeyhole, Network, Activity
} from "lucide-react";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } }
};

const stagger = {
  visible: { transition: { staggerChildren: 0.15 } }
};

const commercialPlans = [
  {
    name: "Evaluation Media",
    price: "$0",
    term: "self-managed",
    detail: "The complete install kit, checksum, dry-run, and local verification path. No support or readiness commitment.",
  },
  {
    name: "Supported Node",
    price: "$4,900",
    term: "per Linux host / year",
    detail: "Release-update entitlement, one remote installation acceptance session, and standard remote support for the supported package boundary.",
  },
  {
    name: "Controlled Fleet",
    price: "$19,900",
    term: "up to 5 Linux hosts / year",
    detail: "The supported-node scope across a bounded fleet, with a named deployment inventory and coordinated acceptance record.",
  },
  {
    name: "Enterprise",
    price: "Scoped",
    term: "annual agreement",
    detail: "Custom host count, disconnected delivery procedure, support terms, and customer-specific acceptance evidence.",
  },
];

const ClaimSeal = ({ type }: { type: 'Built' | 'Measured' | 'Proposed' | 'Synthetic' | 'Disclosure' }) => {
  const styles = {
    Built: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    Measured: "border-[#D4FF00]/30 bg-[#D4FF00]/10 text-[#D4FF00]",
    Proposed: "border-sky-500/30 bg-sky-500/10 text-sky-400",
    Synthetic: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    Disclosure: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 border text-[10px] font-mono uppercase tracking-widest ${styles[type]} whitespace-nowrap`}>
      {type}
    </span>
  );
};

export default function SpiderClawProduct() {
  return (
    <>
      <Helmet>
        <title>SpiderClaw Standalone Evidence Collector | Guardian Posse</title>
        <meta
          name="description"
          content="Governed evidence-collection service on customer-owned Linux x86_64 or aarch64 hosts. Exact, inspectable, and procurement-ready field equipment documentation."
        />
        <meta property="og:title" content="SpiderClaw Standalone Evidence Collector" />
        <meta
          property="og:description"
          content="Governed evidence-collection service on customer-owned Linux x86_64 or aarch64 hosts. Exact, inspectable, and procurement-ready field equipment documentation."
        />
        <meta property="og:type" content="website" />
      </Helmet>

      <main className="min-h-screen bg-background text-foreground verigate-page relative pt-24 pb-16">
        <div className="noise-overlay" />
        <div className="scanlines" />
        
        {/* Background elements */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-[700px] bg-[#D4FF00]/5 blur-[150px] pointer-events-none rounded-full" />
        <div className="pcm-grid-bg opacity-30" />

        <div className="mx-auto w-full max-w-6xl px-6 relative z-10">
          
          <motion.div variants={stagger} initial="hidden" animate="visible">
            
            {/* MASTHEAD */}
            <motion.div variants={fadeUp} className="border border-border/60 bg-card/40 p-8 md:p-12 mb-20 relative backdrop-blur-sm card-glow">
              <div className="absolute top-0 left-0 w-full h-[2px] bg-[#D4FF00] opacity-60" />
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-8 border-b border-border/50 pb-8 mb-8">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground mb-3">Guardian Posse, LLC · Verified AI Systems</p>
                  <div className="inline-flex border border-emerald-500/30 bg-emerald-500/5 px-3 py-1 mb-8">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-400">Unclassified // Installation Evidence</span>
                  </div>
                  <h1 className="font-serif text-4xl md:text-5xl lg:text-6xl font-normal text-foreground mb-4">
                    SpiderClaw Standalone
                  </h1>
                  <p className="font-serif text-xl md:text-2xl text-muted-foreground italic">Technical Specification & Disclosure of Capability</p>
                </div>
                <div className="text-left md:text-right shrink-0">
                  <div className="inline-grid grid-cols-2 gap-x-6 gap-y-3 font-mono text-[11px] text-muted-foreground text-left border border-border/50 p-5 bg-background/80">
                    <span className="text-foreground/60 uppercase">Document No.</span>
                    <span className="text-foreground font-bold">GP-SC-100</span>
                    <span className="text-foreground/60 uppercase">Revision</span>
                    <span className="text-foreground font-bold">1.0.0</span>
                    <span className="text-foreground/60 uppercase">Issued</span>
                    <span className="text-foreground font-bold">Current</span>
                    <span className="text-foreground/60 uppercase">Status</span>
                    <span className="text-[#D4FF00] font-bold">Installable Linux Release</span>
                  </div>
                </div>
              </div>

              <div className="font-sans text-muted-foreground text-[15px] leading-relaxed max-w-4xl space-y-4">
                <p>
                  <strong>THIS INSTRUMENT</strong> serves as the definitive specification for the Guardian Posse SpiderClaw Standalone installer. It binds the operational capabilities, architectural boundaries, and verifiable evidence trail produced during local deployment on customer-owned Linux x86_64 and aarch64 infrastructure.
                </p>
                <p>
                  It is binding only as a statement of current capability, not of fielded performance. SpiderClaw operates as a governed evidence-collection service and does not guarantee compliance, automatic findings, or absolute operational immunity. Field performance has not been established by this package test. Anything tunable may or may not require revision as operational data arrives.
                </p>
              </div>
            </motion.div>

            {/* ARTICLE 1 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-[#D4FF00] pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-[#D4FF00]">§1</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">Scope & Architecture</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-muted-foreground font-sans text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-foreground/90">
                  SpiderClaw Standalone is an evidence-collection and validation agent deployed directly onto customer-owned hosts. It establishes a local API and field-status endpoints to monitor governance and evidence chains without relying on external administration loops during isolated operation.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5 border border-border/40 bg-card/20 p-5 hover:border-[#D4FF00]/30 transition-colors">
                    <Server className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-foreground block mb-1">Target Platforms</strong>
                      <span>Explicitly restricted to Linux x86_64 and aarch64 architectures. The installer verifies architecture constraints before unpacking.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border border-border/40 bg-card/20 p-5 hover:border-[#D4FF00]/30 transition-colors">
                    <HardDrive className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-foreground block mb-1">Excluded Dependencies</strong>
                      <span>The installation archive strictly excludes PostgreSQL data, the Ollama daemon, underlying model weights, and operator configuration. These must be independently provisioned or attached per the customer’s secure baseline.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border border-border/40 bg-card/20 p-5 hover:border-[#D4FF00]/30 transition-colors">
                    <Network className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-foreground block mb-1">Systemd Integration</strong>
                      <span>Establishes persistent availability via systemd service registration, providing atomic current/previous activation.</span>
                    </div>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 2 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-[#D4FF00] pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-[#D4FF00]">§2</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">Verification & Installation</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-muted-foreground font-sans text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-foreground/90">
                  Deployment relies on a locally supplied archive and SHA-256 sidecar. The installer mandates strict verification passes before persisting state changes.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <FileCode2 className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">Internal Release-Manifest Verification:</strong> Ensures the unpacked files match the internal bill of materials. Includes native SPDX 2.3 SBOM validation.</span>
                  </li>
                  <li className="flex gap-5">
                    <ShieldCheck className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">Traversal-Safe Extraction:</strong> The unpack sequence prevents directory traversal attacks, ensuring artifacts only drop into the governed staging directory.</span>
                  </li>
                  <li className="flex gap-5">
                    <RefreshCw className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">Immutable Versioned Releases:</strong> Each installation establishes a distinct, immutable version boundary. Updates are deployed as separate staging layers rather than mutating live files.</span>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 3 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-[#D4FF00] pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-[#D4FF00]">§3</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">System Status & Validation</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-muted-foreground font-sans text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-foreground/90">
                  Upon activation, the service does not infer readiness from installation. Its status operation probes the supported local runtime boundary before reporting READY.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <Activity className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">Tripartite Status Probes:</strong> Status checks separately probe the local SpiderClaw API, the loopback Ollama interface, and the configured local AI model.</span>
                  </li>
                  <li className="flex gap-5">
                    <TerminalSquare className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">STAGED vs READY State:</strong> A normal installation reports <code className="text-[#D4FF00] bg-[#D4FF00]/10 px-1.5 py-0.5 text-[13px] mx-1">READY</code> only if the live API, Ollama, and model probes all pass concurrently. If <code className="text-foreground bg-card border border-border px-1.5 py-0.5 text-[13px] mx-1">--skip-start</code> is used, the system correctly remains <code className="text-amber-400 bg-amber-400/10 border border-amber-500/20 px-1.5 py-0.5 text-[13px] mx-1">STAGED/NOT_READY</code>.</span>
                  </li>
                  <li className="flex gap-5">
                    <LockKeyhole className="h-6 w-6 text-[#D4FF00] shrink-0 mt-0.5" />
                    <span><strong className="text-foreground">Receipt Serialization:</strong> The final JSON installation receipt is explicitly written as <code className="text-[#D4FF00] bg-[#D4FF00]/10 px-1.5 py-0.5 text-[13px] mx-1">signed: false</code>, asserting that it records an observed local event, not a globally attested claim from an external authority.</span>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 4 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-amber-500 pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-amber-500">§4</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">Honest Disclosure & Limitations</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="space-y-6 text-muted-foreground font-sans text-base leading-relaxed max-w-4xl border border-amber-500/20 bg-amber-500/5 p-8 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 blur-[50px] pointer-events-none" />
                <p className="text-foreground/90 font-medium">
                  In accordance with Guardian Posse’s Strict-Honesty protocol, we explicitly state what this appliance does <strong className="text-amber-400">not</strong> do.
                </p>
                <ul className="space-y-4 list-none pl-0">
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Compliance Claims:</strong> SpiderClaw does not claim or grant compliance, certification, or authorization to operate (ATO).</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Automatic Findings:</strong> It does not guarantee automatic findings or zero-false-positive discovery.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Universal Air-Gap Readiness:</strong> It supports isolated network segments but does not claim universal air-gap readiness for all topologies.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Control Implementation:</strong> We do not claim that metadata mappings inherently prove control implementation.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>Adaptability Hedge:</strong> Anything tunable or pre-fielded may or may not require updates or revision as operational data arrives.</li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 5 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-[#D4FF00] pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-[#D4FF00]">§5</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">Commercial Terms & Acceptance</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                {commercialPlans.map((plan) => (
                  <div key={plan.name} className="border border-border/60 bg-card/30 p-6">
                    <p className="font-mono text-[11px] uppercase tracking-widest text-[#D4FF00]">{plan.name}</p>
                    <p className="mt-4 font-serif text-3xl text-foreground">{plan.price}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{plan.term}</p>
                    <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{plan.detail}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid gap-5 border border-border/60 bg-background/70 p-6 lg:grid-cols-2">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">Acceptance condition</p>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    Supported delivery is accepted only after the kit checksum, exact installed manifest, service activation, and live API, loopback Ollama, and configured-model probes pass on the named customer host. STAGED/NOT_READY is not accepted as READY.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">Not included</p>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    Customer infrastructure, PostgreSQL data, Ollama, model weights, operator configuration, third-party licenses, managed assessment work, compliance determinations, and cryptographic publisher signatures are excluded.
                  </p>
                </div>
              </div>
            </motion.article>

            {/* ARTICLE 6 */}
            <motion.article variants={fadeUp} className="mb-20 border-l-2 border-[#D4FF00] pl-6 md:pl-10 ml-2 md:ml-4">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-[#D4FF00]">§6</span>
                <h2 className="font-serif text-3xl md:text-4xl text-foreground m-0">Schedule A: Target Operations</h2>
                <ClaimSeal type="Built" />
              </div>
              
              <div className="space-y-10 text-muted-foreground font-sans text-base leading-relaxed max-w-4xl">
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="border border-border/60 bg-card/40 p-8 flex flex-col items-start hover:border-[#D4FF00]/40 transition-colors group">
                    <Download className="h-8 w-8 text-[#D4FF00] mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-foreground mb-3 text-lg">Primary Install Kit</h3>
                    <p className="text-sm mb-8 flex-grow">Version 1.0.0 · Linux x86_64 / aarch64 · .tar.gz format.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit" download="spiderclaw-install-kit-1.0.0.tar.gz" className="w-full text-center border border-[#D4FF00]/50 bg-[#D4FF00]/5 hover:bg-[#D4FF00]/15 text-[#D4FF00] px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Kit
                    </a>
                  </div>
                  <div className="border border-border/60 bg-card/40 p-8 flex flex-col items-start hover:border-[#D4FF00]/40 transition-colors group">
                    <FileCode2 className="h-8 w-8 text-[#D4FF00] mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-foreground mb-3 text-lg">SHA-256 Sidecar</h3>
                    <p className="text-sm mb-8 flex-grow">Required for cryptographic verification before extraction.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit.sha256" download="spiderclaw-install-kit-1.0.0.tar.gz.sha256" className="w-full text-center border border-[#D4FF00]/50 bg-[#D4FF00]/5 hover:bg-[#D4FF00]/15 text-[#D4FF00] px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Checksum
                    </a>
                  </div>
                </div>

                <div className="border border-border/60 bg-[#04080e] shadow-2xl relative mt-4">
                  <div className="flex items-center border-b border-border/60 bg-card/80 px-5 py-4">
                    <div className="flex gap-2">
                      <div className="h-3 w-3 rounded-full bg-border" />
                      <div className="h-3 w-3 rounded-full bg-border" />
                      <div className="h-3 w-3 rounded-full bg-border" />
                    </div>
                    <div className="ml-5 font-mono text-[11px] text-muted-foreground uppercase tracking-widest font-bold">
                       Procurement-Ready Installation Sequence
                    </div>
                  </div>
                  <div className="p-6 md:p-8 font-mono text-[14px] leading-relaxed text-muted-foreground overflow-x-auto selection:bg-[#D4FF00]/20 selection:text-[#D4FF00]">
                    <p className="text-foreground/40 mb-2"># 1. Verify the kit checksum</p>
                    <p className="text-foreground mb-8">sha256sum -c spiderclaw-install-kit-1.0.0.tar.gz.sha256</p>

                    <p className="text-foreground/40 mb-2"># 2. Extract the checksum-verified kit</p>
                    <p className="text-foreground mb-8">
                      tar -xzf spiderclaw-install-kit-1.0.0.tar.gz<br/>
                      cd spiderclaw-install-kit-1.0.0
                    </p>

                    <p className="text-foreground/40 mb-2"># 3. Inspect release manifest & execute dry-run</p>
                    <p className="text-foreground mb-8">bash install-spiderclaw.sh --dry-run</p>

                    <p className="text-foreground/40 mb-2"># 4. Perform atomic installation</p>
                    <p className="text-foreground mb-8">sudo bash install-spiderclaw.sh --model llama3.2:3b</p>

                    <p className="text-foreground/40 mb-2"># 5. Verify local system probes (API, Ollama, Model)</p>
                    <p className="text-foreground mb-8">sudo bash install-spiderclaw.sh --verify-install</p>

                    <p className="text-foreground/40 mb-2"># 6. Lifecycle operations (Rollback & Uninstall)</p>
                    <p className="text-foreground">
                      sudo bash install-spiderclaw.sh --rollback<br/>
                      sudo bash install-spiderclaw.sh --uninstall
                    </p>
                  </div>
                </div>
              </div>
            </motion.article>

            {/* ATTESTATION & CTA */}
            <motion.div variants={fadeUp} className="mt-32 pt-16 border-t border-border/50 text-center max-w-4xl mx-auto">
              <p className="mb-10 font-serif text-xl md:text-2xl text-muted-foreground leading-relaxed italic">
                We attest that the capabilities described in this instrument represent the current built and measured parameters of the SpiderClaw Standalone service. It establishes exact scope and result evidence for later review without claiming unsupported automated compliance.
              </p>
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/60 mb-16">
                <p className="text-foreground font-bold mb-2">Guardian Posse, LLC</p>
                <p>Document GP-SC-100 · {new Date().getFullYear()}</p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                <a
                  href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit"
                  download="spiderclaw-install-kit-1.0.0.tar.gz"
                  className="group flex h-14 w-full sm:w-auto items-center justify-center gap-3 bg-[#D4FF00] px-10 text-[13px] font-bold uppercase tracking-widest text-black transition-all hover:bg-[#D4FF00]/90 shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]"
                >
                  Download Install Kit
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                <Link
                  href="/guardianposse-grid/contact"
                  className="group flex h-14 w-full sm:w-auto items-center justify-center gap-3 border border-border bg-card/40 px-10 text-[13px] font-bold uppercase tracking-widest text-foreground transition-all hover:border-[#D4FF00]/50 hover:bg-card/80"
                >
                  Request Supported Deployment
                </Link>
              </div>
            </motion.div>

          </motion.div>
        </div>
      </main>
    </>
  );
}