import { Helmet } from "react-helmet-async";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "wouter";
import { 
  TerminalSquare, ShieldCheck, Download, 
  FileCode2, ArrowRight,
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

const ClaimSeal = ({ type }: { type: 'Built' | 'Measured' | 'Proposed' | 'Synthetic' | 'Disclosure' }) => {
  const styles = {
    Built: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    Measured: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    Proposed: "border-sky-500/30 bg-sky-500/10 text-sky-400",
    Synthetic: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    Disclosure: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 border text-[10px] font-mono uppercase tracking-widest ${styles[type]} whitespace-nowrap`}>
      {type === "Disclosure" ? "Evaluation" : type}
    </span>
  );
};

export default function SpiderClawProduct() {
  const reduceMotion = useReducedMotion();
  return (
    <>
      <Helmet>
        <title>SpiderClaw Standalone Network Agent | Guardian Posse</title>
        <meta
          name="description"
          content="Explore SpiderClaw: local host diagnostics, runtime integrity checks, service health and operator-led governance in a focused Linux evaluation kit."
        />
        <meta property="og:title" content="SpiderClaw Standalone Network Agent" />
        <meta
          property="og:description"
          content="Explore SpiderClaw: local host diagnostics, runtime integrity checks, service health and operator-led governance in a focused Linux evaluation kit."
        />
        <meta property="og:type" content="website" />
      </Helmet>

      <main className="relative z-0 min-h-screen bg-[#070a0d] bg-[radial-gradient(ellipse_75%_30rem_at_50%_0%,rgba(0,200,140,0.10),transparent),radial-gradient(ellipse_60%_35rem_at_95%_70%,rgba(0,200,140,0.05),transparent)] text-white [--app-font-sans:Inter,system-ui,sans-serif] font-sans [overflow-wrap:anywhere] pt-12 md:pt-20 pb-20">
        <div className="mx-auto w-full max-w-5xl px-6">
          
          <motion.div variants={stagger} initial={reduceMotion ? false : "hidden"} animate="visible">
            
            {/* MASTHEAD */}
            <motion.div variants={fadeUp} className="mb-14 md:mb-20 border-b border-white/10 pb-10 md:pb-14">
              <div className="grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-end gap-8 pb-8">
                <div>
                  <div className="inline-flex items-center gap-3 rounded-full border border-emerald-500/25 bg-emerald-500/8 px-4 py-2 mb-7">
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                    <span className="font-mono text-xs uppercase tracking-wider text-emerald-300">Guardian Posse · SpiderClaw</span>
                  </div>
                  <h1 className="font-sans text-[clamp(2.25rem,6vw,3.5rem)] font-bold tracking-tight leading-[1.1] mb-4">
                    SpiderClaw Standalone.<br />
                    <span className="text-emerald-400">Your Network Agent.</span>
                  </h1>
                  <p className="text-base md:text-lg text-white/70 mb-5">Local diagnostics. Clear evidence. Operator-led control.</p>
                  <p className="inline-block rounded-md border border-amber-400/30 bg-amber-400/8 px-3 py-1.5 font-mono text-xs text-amber-300">Linux evaluation kit · v1.0.0</p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <a href="#evaluation-kit" data-testid="link-evaluation-kit" className="inline-flex min-h-12 items-center gap-2 rounded-md bg-emerald-500 px-5 py-2 font-semibold text-[#070a0d] hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                      View evaluation kit <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                    </a>
                    <a href="#limitations" data-testid="link-evaluation-limitations" className="inline-flex min-h-12 items-center rounded-md border border-white/20 px-5 py-2 font-medium text-white/85 hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                      How it works
                    </a>
                  </div>
                </div>
                <div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 font-mono text-xs text-left rounded-xl border border-white/10 p-5 bg-white/4">
                    <span className="text-white/60 uppercase">Document No.</span>
                    <span className="text-white font-bold">GP-SC-100</span>
                    <span className="text-white/60 uppercase">Revision</span>
                    <span className="text-white font-bold">1.0.0</span>
                    <span className="text-white/60 uppercase">Issued</span>
                    <span className="text-white font-bold">Current</span>
                    <span className="text-white/60 uppercase">Status</span>
                    <span className="text-amber-400 font-bold">Unsigned Evaluation Kit</span>
                    <span className="text-white/60 uppercase">Pi3 ARM64</span>
                    <span className="text-amber-400 font-bold">Qualification pending</span>
                  </div>
                </div>
              </div>

              <div className="text-white/70 text-[15px] leading-relaxed max-w-3xl space-y-4">
                <p>
                  Inspect your Linux host, verify runtime files, and review local service and model health. Start with the evaluation kit, then use role-specific diagnostics to plan your deployment.
                </p>
              </div>
            </motion.div>

            {/* ARTICLE 1 */}
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§1</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Built for Local Evaluation</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-white/90">
                  A focused Linux kit with inspectable files, local model integration and familiar service controls.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <Server className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">A dedicated Linux workspace</strong>
                      <span>Evaluate on a fresh Linux x86_64 or aarch64 lab host with systemd and Node.js 20+. Keep operational Pi devices on their role-specific release path.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <HardDrive className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">Your local model</strong>
                      <span>Connect to your existing loopback Ollama service and installed model. Bring curl and your operator configuration; the included INSTALL.md covers setup.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <Network className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">Systemd Integration</strong>
                      <span>Manage <code>spiderclaw.service</code> with standard Linux tools. Before installation, manually confirm port 8080, <code>/opt/spiderclaw-package</code> and <code>/etc/spiderclaw</code> are free; resolve any existing service or state first.</span>
                    </div>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 2 */}
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§2</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Inspect. Verify. Evaluate.</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-white/90">
                  Review the files before execution, check both archive hashes, and start with a candidate dry-run. Approve the host and change before installation.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <FileCode2 className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Byte integrity:</strong> SHA-256 sidecars help check downloaded bytes. Publisher authenticity requires an independently trusted signature; this evaluation kit is supplied unsigned.</span>
                  </li>
                  <li className="flex gap-5">
                    <ShieldCheck className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Inspectable runtime:</strong> The installer checks archive paths, manifest hashes, file modes and the SPDX 2.3 software bill of materials.</span>
                  </li>
                  <li className="flex gap-5">
                    <RefreshCw className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Candidate preview:</strong> <code>--dry-run</code> checks files and parsers in a temporary directory, leaving the install root and systemd unchanged. Host checks and production acceptance are separate steps.</span>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 3 */}
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§3</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">System Status & Validation</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-white/90">
                  Check installed files, live service health and local receipts for a clear view of your evaluation.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <Activity className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Live health:</strong> READY requires successful API, Ollama and configured-model probes on the evaluation host.</span>
                  </li>
                  <li className="flex gap-5">
                    <TerminalSquare className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Separate checks:</strong> <code className="text-white bg-white/8 border border-white/15 px-1.5 py-0.5 text-[13px] mx-1">--verify-install</code> checks installed file integrity. The service status command checks runtime health; systemd reports supervision.</span>
                  </li>
                  <li className="flex gap-5">
                    <LockKeyhole className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Local record:</strong> Keep the JSON receipt in <code className="text-white bg-white/8 border border-white/15 px-1.5 py-0.5 text-[13px] mx-1">/opt/spiderclaw-package/receipts</code> alongside host, change and status records. It records the archive hash with <code className="text-amber-300 bg-amber-500/10 px-1.5 py-0.5 text-[13px] mx-1">signed: false</code>; signed governance evidence is reviewed separately.</span>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 4 */}
            <motion.article id="limitations" variants={fadeUp} className="scroll-mt-40 mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§4</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Your Team Stays in Control</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <ul className="space-y-4 list-none pl-0">
                  <li><strong className="text-white">Human-reviewed evidence.</strong> Your team validates findings and control implementation; authorized assessors make compliance, certification and ATO decisions.</li>
                  <li><strong className="text-white">Deployment-specific assurance.</strong> Validate network isolation, egress controls and capacity against your own environment.</li>
                  <li><strong className="text-white">Scoped operations.</strong> Governed actions require verified identity, current authority and human approval, with retained outcomes for review.</li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 5 */}
            <details className="mb-8 rounded-xl border border-white/10 p-5">
              <summary className="cursor-pointer font-semibold text-emerald-300 focus-visible:outline-2 focus-visible:outline-emerald-300">Host roles &amp; operator guide</summary>
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§5</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Role Diagnostics & Governance Gate</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 md:p-6">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">Pi roles stay separate</p>
                  <p className="mt-3 text-sm">
                    Preserve Pi1’s Sovereign identity and installed <code>/opt/spiderclaw</code> state; the legacy standalone reinstall can remove those files. Pi2 retains its Pentest identity and passive observer role; active testing requires current, scoped, time-bounded, technique-specific authorization. Treat <code>install-pentest-pi.sh</code> as a host-changing installer. Plan Pi3 as a fresh dedicated ARM64 collector with its own credentials and qualified native release. Pi3 production acceptance is pending; the diagnostic’s approximately 4 GiB RAM floor is planning guidance.
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">Read-only diagnostic source</p>
                  <p className="mt-3 text-sm">
                    Authorized repository members can inspect the last-tested read-only helper at commit <code className="text-white">3443b37908335e0e350aa75eac9dcc24de3dbf38</code> on <a className="text-emerald-300 underline" href="https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/tree/review/sovereign-spiderclaw-2026-10-01">review/sovereign-spiderclaw-2026-10-01</a>. The pin identifies the reviewed diagnostic source; current page copy and signed runtime releases have separate provenance.
                  </p>
                  <p className="mt-3 text-sm">
                    Create a separate checkout on each physical host, preserving operational checkouts. Run the clone commands together in one terminal, then one matching role command from <code>$SOURCE_DIR</code>. The helper derives its source root from its script location. Use interactive GitHub authentication to keep credentials out of URLs and command history.
                  </p>
                  <div className="mt-3 border rounded-lg border-white/10 bg-black/40 p-4 font-mono text-xs leading-relaxed text-white overflow-x-auto">
                    <p># Set up private-repository authentication if needed</p>
                    <p>gh auth login --hostname github.com --git-protocol https --web</p>
                    <p>gh auth setup-git</p>
                  </div>
                  <div className="mt-4 border rounded-lg border-white/10 bg-black/40 p-5 font-mono text-xs leading-relaxed text-white overflow-x-auto">
                    <p>set -eu</p>
                    <p>mkdir -p "$HOME/GuardianPosse"</p>
                    <p>SOURCE_DIR="$HOME/GuardianPosse/dry-run-$(date -u +%Y%m%dT%H%M%SZ)"</p>
                    <p>git clone --depth 1 --branch review/sovereign-spiderclaw-2026-10-01 --single-branch https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git "$SOURCE_DIR"</p>
                    <p>cd "$SOURCE_DIR"</p>
                    <p>test "$(git rev-parse HEAD)" = "3443b37908335e0e350aa75eac9dcc24de3dbf38"</p>
                    <p>git checkout --detach "3443b37908335e0e350aa75eac9dcc24de3dbf38"</p>
                    <p>git status --short</p>
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">Run one matching role command per physical host</p>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div className="border rounded-lg border-white/10 bg-black/25 p-4">
                      <p className="font-bold text-white">Mac Hub · Apple Silicon</p>
                      <code className="mt-2 block break-all text-xs">node scripts/offline/dry-run-installation.mjs --role machub --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38</code>
                    </div>
                    <div className="border rounded-lg border-white/10 bg-black/25 p-4">
                      <p className="font-bold text-white">Pi1 · existing Sovereign role</p>
                      <code className="mt-2 block break-all text-xs">node scripts/offline/dry-run-installation.mjs --role pi1 --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38</code>
                    </div>
                    <div className="border rounded-lg border-white/10 bg-black/25 p-4">
                      <p className="font-bold text-white">Pi2 · existing passive Pentest role</p>
                      <code className="mt-2 block break-all text-xs">node scripts/offline/dry-run-installation.mjs --role pi2 --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38</code>
                    </div>
                    <div className="border rounded-lg border-white/10 bg-black/25 p-4">
                      <p className="font-bold text-white">Pi3 · additional dedicated ARM64 collector</p>
                      <code className="mt-2 block break-all text-xs">node scripts/offline/dry-run-installation.mjs --role spiderclaw-pi --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38</code>
                    </div>
                    <div className="border rounded-lg border-white/10 bg-black/25 p-4">
                      <p className="font-bold text-white">Mac mini · C2 Edge</p>
                      <code className="mt-2 block break-all text-xs">node scripts/offline/dry-run-installation.mjs --role c2edge --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38</code>
                    </div>
                  </div>
                  <p className="mt-4 text-sm">
                    The read-only helper reports prerequisites and identity while preserving host state. Reports return <code>NOT_RELEASE_READY</code> and exit code 2 until separate signed-release, hardware and agent-governance acceptance. Run each role on its own host. Review enrollment and terminal receipts in Setup/lifecycle; for Mac mini Edge, also verify fresh signed sequence/nonce beacons and relay acknowledgement in the authenticated Hub roster.
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">White-label governance is required for every role</p>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">
                    In the <a className="text-emerald-300 underline" href="https://kojieai.com/kojie">owner/operator console</a>, select the correct workspace and target in Setup/lifecycle. Bind verified actor/node identity, current bounded authority, applicable policy, and explicit human approval before a governed action. Retain execution steps, tool results and a terminal outcome: completed, denied, failed, expired, or interrupted. Runtime and owner-binding gaps remain NOT_READY.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">Receipt and mapping review</p>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">
                    Review provenance, integrity, sequence continuity, freshness, owner binding and relay acknowledgement. Map evidence with a versioned mapping basis and human review state; validate control implementation separately. Gaps in adapters, approved mappings, signatures or terminal receipts remain NOT_READY. Authorized owners can read <code>GET /api/compliance-intelligence/pi-lifecycle/mine</code> through their authenticated session.
                  </p>
                </div>
              </div>
            </motion.article>
            </details>

            {/* ARTICLE 6 */}
            <motion.article id="evaluation-kit" variants={fadeUp} className="scroll-mt-40 mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§6</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Start Your Linux Evaluation</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              
              <div className="space-y-10 text-white/70 text-base leading-relaxed max-w-4xl">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="border rounded-xl border-white/10 bg-black/25 p-5 md:p-8 flex flex-col items-start hover:border-emerald-500/40 transition-colors group">
                    <Download className="h-8 w-8 text-emerald-300 mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-white mb-3 text-lg">SpiderClaw 1.0.0 Evaluation Kit</h3>
                    <p className="text-sm mb-8 flex-grow">Installer, runtime and evaluation instructions for a fresh, isolated Linux lab host. Pi-role releases follow their own acceptance path.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit" download="spiderclaw-install-kit-1.0.0.tar.gz" className="w-full rounded-md text-center border border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-300 px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Kit
                    </a>
                  </div>
                  <div className="border rounded-xl border-white/10 bg-black/25 p-5 md:p-8 flex flex-col items-start hover:border-emerald-500/40 transition-colors group">
                    <FileCode2 className="h-8 w-8 text-emerald-300 mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-white mb-3 text-lg">SHA-256 Sidecar</h3>
                    <p className="text-sm mb-8 flex-grow">Check the downloaded kit’s byte integrity before inspecting and extracting the archive.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit.sha256" download="spiderclaw-install-kit-1.0.0.tar.gz.sha256" className="w-full rounded-md text-center border border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-300 px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Checksum
                    </a>
                  </div>
                </div>

                <details className="rounded-lg border border-white/10 p-4">
                <summary className="cursor-pointer font-semibold text-emerald-300 focus-visible:outline-2 focus-visible:outline-emerald-300">Evaluation setup &amp; commands</summary>
                <div className="border rounded-lg border-white/10 bg-black/40 shadow-2xl relative mt-4">
                  <div className="flex items-center border-b border-white/10 bg-white/5 px-5 py-4">
                    <div className="flex gap-2">
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                    </div>
                    <div className="ml-5 font-mono text-[11px] text-white/70 uppercase tracking-widest font-bold">
                       Download, Inspect &amp; Evaluate
                    </div>
                  </div>
                  <div className="p-4 md:p-8 font-mono text-[14px] leading-relaxed text-white/70 overflow-x-auto selection:bg-emerald-500/20 selection:text-emerald-300">
                    <p className="text-white/55 mb-2"># 1. Download the kit and sidecar using the buttons above into a new, empty directory</p>
                    <p className="text-white mb-6">mkdir -m 700 -p "$HOME/spiderclaw-eval-1.0.0"<br/>cd "$HOME/spiderclaw-eval-1.0.0"</p>
                    <p className="text-white/55 mb-2"># 2. Verify bytes, inspect the archive, then extract locally</p>
                    <p className="text-white mb-6">sha256sum -c spiderclaw-install-kit-1.0.0.tar.gz.sha256<br/>tar -tzf spiderclaw-install-kit-1.0.0.tar.gz<br/>tar -xzf spiderclaw-install-kit-1.0.0.tar.gz<br/>cd spiderclaw-install-kit-1.0.0</p>
                    <p className="text-white/55 mb-2"># 3. Review the kit's own instructions and nested runtime bytes</p>
                    <p className="text-white mb-6">sed -n '1,200p' INSTALL.md<br/>sed -n '1,220p' install-spiderclaw.sh<br/>sha256sum -c spiderclaw-1.0.0-linux.tar.gz.sha256<br/>tar -tzf spiderclaw-1.0.0-linux.tar.gz</p>
                    <p className="text-white/55 mb-2"># 4. Verify candidate files while preserving host installation state</p>
                    <p className="text-white">bash install-spiderclaw.sh --dry-run</p>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 md:p-6">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">Optional install: isolated evaluation host only</p>
                  <p className="mt-3 text-sm">
                    Use a fresh dedicated Linux lab machine with owner/change approval and a verified encrypted backup. Preserve Pi1, Pi2 and Pi3 for their role-specific releases. Manually check service, port and path availability before running this generic installer; its local Ollama model must already be installed.
                  </p>
                  <p className="mt-3 text-sm">
                    Confirm Linux x86_64 or aarch64, systemd, Node.js 20+, curl, local Ollama/model readiness, free port 8080, and unused <code>/opt/spiderclaw-package</code> and <code>/etc/spiderclaw</code> paths. Pause for review if the inspection finds an existing service, listener or state, or an ambiguous result.
                  </p>
                  <div className="mt-4 border rounded-lg border-white/10 bg-black/40 p-5 font-mono text-xs leading-relaxed text-white overflow-x-auto">
                    <p>uname -s &amp;&amp; uname -m &amp;&amp; node --version</p>
                    <p>ollama list</p>
                    <p>curl --fail --silent --show-error http://127.0.0.1:11434/api/tags</p>
                    <p>systemctl list-unit-files spiderclaw.service</p>
                    <p>sudo ss -ltnp 'sport = :8080'</p>
                    <p>ls -ld /opt/spiderclaw-package /etc/spiderclaw 2&gt;/dev/null || true</p>
                  </div>
                  <p className="mt-4 text-sm">
                    Only after review of those results, backup/snapshot verification, and explicit approval for this evaluation host:
                  </p>
                  <div className="mt-3 border rounded-lg border-white/10 bg-black/40 p-5 font-mono text-xs leading-relaxed text-white overflow-x-auto">
                    <p>sudo bash install-spiderclaw.sh --model llama3.2:3b</p>
                    <p>sudo bash install-spiderclaw.sh --verify-install</p>
                    <p>sudo /opt/spiderclaw-package/current/runtime/service/servicectl.sh status</p>
                    <p>sudo systemctl is-enabled spiderclaw.service</p>
                    <p>sudo systemctl is-active spiderclaw.service</p>
                    <p>ollama list</p>
                    <p>sudo ls -l /opt/spiderclaw-package/receipts</p>
                  </div>
                  <p className="mt-4 text-sm">
                    Retain host/change identifiers, command results, hashes, the unsigned local receipt, health probes and recovery evidence. Check supervision through an approved reboot. Use <code>--verify-install</code> for file integrity and service status for API/Ollama/model health; record unhealthy status as NOT_READY. Review owner-bound governance receipts separately. Rollback requires approval and a verified previous release; retain the protected backup for state recovery.
                  </p>
                </div>
                </details>
              </div>
            </motion.article>

            {/* ATTESTATION & CTA */}
            <motion.div variants={fadeUp} className="mt-32 pt-16 border-t border-white/10 text-center max-w-4xl mx-auto">
              <p className="mb-10 text-lg md:text-xl text-white/70 leading-relaxed italic">
                Start with a focused evaluation. Plan your deployment with Guardian Posse.
              </p>
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/60 mb-16">
                <p className="text-white font-bold mb-2">Guardian Posse, LLC</p>
                <p>Document GP-SC-100 · {new Date().getFullYear()}</p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                <a
                  href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit"
                  download="spiderclaw-install-kit-1.0.0.tar.gz"
                  className="group flex min-h-14 py-2 w-full sm:w-auto items-center justify-center gap-3 bg-emerald-500 px-5 text-center text-[13px] font-bold uppercase tracking-widest text-black transition-all hover:bg-emerald-500/90 rounded-md"
                >
                  Download Install Kit
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                <Link
                  href="/guardianposse-grid/contact"
                  className="group flex min-h-14 py-2 w-full sm:w-auto items-center justify-center gap-3 border rounded-md border-white/20 bg-white/4 px-5 text-[13px] font-bold uppercase tracking-widest text-white transition-all hover:border-emerald-500/50 hover:bg-white/8"
                >
                   Plan Your Deployment
                </Link>
              </div>
            </motion.div>

          </motion.div>
        </div>
      </main>
    </>
  );
}