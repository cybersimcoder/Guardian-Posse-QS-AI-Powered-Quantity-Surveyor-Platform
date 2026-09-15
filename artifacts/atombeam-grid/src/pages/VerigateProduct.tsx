import { 
  ArrowRight, 
  CheckCircle2, 
  Download, 
  FileCheck2, 
  LockKeyhole, 
  Network, 
  ShieldCheck, 
  TerminalSquare, 
  Zap, 
  FileCode2, 
  Cpu 
} from "lucide-react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";

const capabilities = [
  {
    icon: FileCheck2,
    title: "Evidence sealing",
    text: "Bind documents, images, video frames, and structured records to deterministic SHA-256 evidence receipts.",
  },
  {
    icon: ShieldCheck,
    title: "Independent verification",
    text: "Re-derive receipt integrity from the retained evidence and exact hash preimage instead of trusting a status label.",
  },
  {
    icon: Download,
    title: "Offline audit",
    text: "Deliver self-contained verifier assets for disconnected review without requiring access to the originating platform.",
  },
  {
    icon: Network,
    title: "System integration",
    text: "Connect governed evidence flows through authenticated APIs while preserving source identity and chain continuity.",
  },
];

const evidenceClasses = [
  ["Built", "CRTA chained receipts, SHA-256 evidence binding, offline verification assets, and governed API routes."],
  ["Measured", "A verification result applies only to the exact bytes, receipt chain, keys, and policy inputs evaluated."],
  ["Not claimed", "VeriGate does not certify regulatory compliance, prove facts absent from the evidence, or replace independent review."],
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } }
};

const stagger = {
  visible: { transition: { staggerChildren: 0.15 } }
};

export default function VerigateProduct() {
  return (
    <>
      <Helmet>
        <title>VeriGate — Cryptographic Evidence Verification | Guardian Posse</title>
        <meta
          name="description"
          content="VeriGate seals digital evidence into independently re-derivable cryptographic receipts for connected and offline audit."
        />
        <meta property="og:title" content="VeriGate — Cryptographic Evidence Verification" />
        <meta
          property="og:description"
          content="Seal exact digital evidence into independently re-derivable cryptographic receipts for connected and offline audit."
        />
        <meta property="og:type" content="website" />
      </Helmet>

      <main className="min-h-screen bg-background text-foreground verigate-page relative">
        <div className="noise-overlay" />

        {/* ── HERO SECTION ──────────────────────────────────────────────────────── */}
        <section className="relative min-h-[90vh] flex flex-col justify-center border-b border-border/60 bg-grid pt-24 pb-16">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-[500px] bg-primary/10 blur-[120px] pointer-events-none rounded-full" />
          
          <div className="mx-auto w-full max-w-7xl px-6 relative z-10 grid lg:grid-cols-[1.1fr_0.9fr] gap-16 items-center">
            <motion.div variants={stagger} initial="hidden" animate="visible" className="max-w-3xl">
              <motion.div variants={fadeUp} className="mb-8 flex flex-wrap items-center gap-3">
                <span className="border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-primary">
                  Guardian Posse product
                </span>
                <span className="border border-border bg-card/50 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground">
                  Evidence verification
                </span>
              </motion.div>

              <motion.div variants={fadeUp}>
                <p className="mb-4 font-mono text-sm uppercase tracking-[0.24em] text-primary">VeriGate™</p>
                <h1 className="font-display text-5xl font-bold leading-[1.05] md:text-6xl lg:text-7xl tracking-tight text-foreground">
                  Prove which evidence was verified<span className="text-primary">—</span>and how.
                </h1>
              </motion.div>

              <motion.p variants={fadeUp} className="mt-8 max-w-2xl text-lg md:text-xl leading-relaxed text-muted-foreground font-sans">
                VeriGate binds exact digital evidence to a chain-rooted tamper-evident receipt. Auditors can independently re-derive the integrity verdict online or offline without relying on a dashboard claim.
              </motion.p>

              <motion.div variants={fadeUp} className="mt-8 flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                <span className="border border-border/50 bg-background/50 px-2 py-1">SHA-256 Linked</span>
                <span className="border border-border/50 bg-background/50 px-2 py-1">CRTA Receipts</span>
                <span className="border border-border/50 bg-background/50 px-2 py-1">Air-Gap Ready</span>
                <span className="border border-border/50 bg-background/50 px-2 py-1">Self-Contained Client</span>
              </motion.div>

              <motion.div variants={fadeUp} className="mt-12 flex flex-wrap items-center gap-4">
                <a
                  href="/guardianposse-grid/verigate-first-use-case"
                  className="group inline-flex h-14 items-center gap-3 bg-primary px-8 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 shadow-[0_0_20px_rgba(0,229,255,0.15)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]"
                >
                  Open verification demo 
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                <a
                  href="/guardianposse-grid/verigate-sovereign-bridge"
                  className="group inline-flex h-14 items-center gap-3 border border-border bg-card/40 px-8 text-sm font-bold text-foreground transition-all hover:border-primary/50 hover:bg-card/80"
                >
                  Review sovereign bridge
                </a>
              </motion.div>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className="relative hidden lg:block"
            >
              <div className="absolute -inset-1 bg-gradient-to-br from-primary/20 to-transparent blur-2xl" />
              <div className="relative border border-primary/20 bg-card/60 p-10 backdrop-blur-xl card-glow">
                <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-primary to-transparent opacity-50" />
                <LockKeyhole className="mb-8 h-10 w-10 text-primary" />
                <h2 className="font-display text-3xl font-bold text-foreground mb-8">The Verification Contract</h2>
                <ul className="space-y-6 text-sm text-muted-foreground font-mono">
                  {[
                    "Exact evidence bytes are hashed.",
                    "Each receipt binds its predecessor.",
                    "Verdicts are re-derived, not asserted.",
                    "Missing evidence fails closed.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-4">
                      <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-emerald-500/10 border border-emerald-500/20">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      </div>
                      <span className="leading-relaxed text-[13px] tracking-tight">{item}</span>
                    </li>
                  ))}
                </ul>
                
                <div className="mt-10 pt-6 border-t border-border/50">
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground tracking-widest">
                    <span>PROTOCOL STATUS</span>
                    <span className="text-primary flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                      </span>
                      ENFORCED
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── ARCHITECTURE / CAPABILITIES ───────────────────────────────────────── */}
        <section className="py-24 relative bg-background overflow-hidden border-b border-border/60">
          <div className="pcm-grid-bg opacity-30" />
          <div className="mx-auto max-w-7xl px-6 relative z-10">
            <div className="mb-16 max-w-3xl">
              <div className="flex items-center gap-3 mb-6">
                <div className="h-[1px] w-8 bg-primary" />
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary">Core Architecture</p>
              </div>
              <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground leading-[1.1]">
                One evidence boundary across connected and offline review.
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {capabilities.map(({ icon: Icon, title, text }, i) => (
                <motion.article 
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ delay: i * 0.1, duration: 0.5 }}
                  key={title} 
                  className="group relative border border-border bg-card/30 p-8 md:p-10 card-glow transition-all hover:bg-card/60 overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-1 h-0 bg-primary transition-all duration-300 group-hover:h-full" />
                  <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary/5 blur-3xl transition-all group-hover:bg-primary/10 pointer-events-none" />
                  
                  <div className="relative z-10">
                    <div className="mb-6 inline-flex h-12 w-12 items-center justify-center border border-primary/20 bg-primary/10 text-primary">
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="mb-4 text-xl font-bold text-foreground font-sans">{title}</h3>
                    <p className="leading-relaxed text-muted-foreground text-sm font-sans">{text}</p>
                  </div>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* ── OFFLINE AUDIT TERMINAL ────────────────────────────────────────────── */}
        <section className="py-24 relative bg-[#04080e]">
          <div className="scanlines" />
          <div className="mx-auto max-w-7xl px-6 relative z-10">
            <div className="grid lg:grid-cols-[1fr_1.2fr] gap-16 items-center">
              
              <div>
                <div className="flex items-center gap-3 mb-6">
                  <div className="h-[1px] w-8 bg-emerald-400" />
                  <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-400">Air-Gap Ready</p>
                </div>
                <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground leading-[1.1] mb-6">
                  Offline verification isn't an afterthought. It's the standard.
                </h2>
                <p className="text-muted-foreground text-lg leading-relaxed mb-10 font-sans">
                  The dashboard is a convenience. The verifier is the authority. VeriGate compiles evidence and exact hash preimages into self-contained HTML verifiers that execute directly in a disconnected browser. 
                </p>
                
                <ul className="space-y-5 font-mono text-[13px] text-muted-foreground">
                  <li className="flex gap-4">
                    <Zap className="h-5 w-5 text-emerald-400 shrink-0" />
                    <span className="leading-relaxed">Zero external dependencies required for audit execution.</span>
                  </li>
                  <li className="flex gap-4">
                    <FileCode2 className="h-5 w-5 text-emerald-400 shrink-0" />
                    <span className="leading-relaxed">Evidence payloads embedded entirely within the offline verifier.</span>
                  </li>
                  <li className="flex gap-4">
                    <Cpu className="h-5 w-5 text-emerald-400 shrink-0" />
                    <span className="leading-relaxed">Executes cryptographic validation locally, entirely client-side.</span>
                  </li>
                </ul>
              </div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.98 }}
                whileInView={{ opacity: 1, scale: 1 }}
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
                    audit-session.sh
                  </div>
                </div>
                <div className="p-6 font-mono text-[13px] leading-relaxed text-muted-foreground/80 overflow-x-auto selection:bg-emerald-400/20 selection:text-emerald-300">
                  <p><span className="text-emerald-400">$</span> verigate export --session 8b29f --target ./offline-bundle</p>
                  <p className="mt-3 text-foreground">&gt; Initiating offline audit export...</p>
                  <p>&gt; Fetching chained receipts... <span className="text-emerald-400">[OK]</span></p>
                  <p>&gt; Retrieving exact preimage data... <span className="text-emerald-400">[OK]</span></p>
                  <p>&gt; Compiling self-contained verification client...</p>
                  <p className="mt-5 text-cyan-300">SUCCESS: Offline verifier compiled to ./offline-bundle/verifier.html</p>
                  
                  <p className="mt-8"><span className="text-emerald-400">$</span> open ./offline-bundle/verifier.html</p>
                  <p className="mt-3 text-foreground">&gt; Offline verifier launched.</p>
                  <p>&gt; Validating chain sequence locally... <span className="text-emerald-400">[OK]</span></p>
                  <p>&gt; Recomputing SHA-256 hashes... <span className="text-emerald-400">[OK]</span></p>
                  <p className="mt-2">&gt; Cryptographic seal: <span className="text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 ml-1 border border-emerald-500/20">INTACT</span></p>
                </div>
              </motion.div>

            </div>
          </div>
        </section>

        {/* ── STRICT EVIDENCE POSTURE ───────────────────────────────────────────── */}
        <section className="py-24 border-y border-border/60 bg-card/20 relative">
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0),rgba(0,229,255,0.02))] pointer-events-none" />
          <div className="mx-auto max-w-7xl px-6 relative z-10">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary mb-5">Strict Evidence Posture</p>
              <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground">
                Capability claims are bounded by retained evidence.
              </h2>
            </div>
            
            <div className="grid gap-6 lg:grid-cols-3">
              {evidenceClasses.map(([label, text], i) => (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  key={label} 
                  className="border border-border bg-background p-8 pt-10 relative group hover:border-primary/40 transition-colors"
                >
                  <div className="absolute -top-3 left-6 bg-background px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-widest text-primary border border-border group-hover:border-primary/40 transition-colors">
                    {label}
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground font-sans">{text}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ─────────────────────────────────────────────────────────── */}
        <section className="py-32 relative overflow-hidden">
          <div className="absolute inset-0 hero-radial pointer-events-none" />
          
          <div className="mx-auto max-w-5xl px-6 relative z-10 text-center">
            <div className="inline-flex h-16 w-16 items-center justify-center border border-primary/30 bg-primary/10 mb-8 card-glow">
              <TerminalSquare className="h-7 w-7 text-primary" />
            </div>
            
            <h2 className="font-display text-4xl md:text-6xl font-bold text-foreground mb-8">
              Evaluate VeriGate against a real evidence workflow.
            </h2>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-muted-foreground mb-12 font-sans">
              Start with the working verification demonstration, then define the evidence types, custody boundary, retention requirements, and deployment environment for a governed implementation.
            </p>
            
            <div className="flex flex-wrap items-center justify-center gap-4">
              <a
                href="/guardianposse-grid/verigate-first-use-case"
                className="group inline-flex h-14 items-center gap-3 bg-primary px-8 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 shadow-[0_0_20px_rgba(0,229,255,0.15)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]"
              >
                Start evaluation 
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
