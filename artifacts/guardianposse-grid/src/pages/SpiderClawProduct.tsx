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
      {type}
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
          content="SpiderClaw 1.0.0 unsigned Linux evaluation kit, read-only host-role diagnostics, governance gates, and the explicit status of the not-yet-accepted ARM64 Pi release."
        />
        <meta property="og:title" content="SpiderClaw Standalone Network Agent" />
        <meta
          property="og:description"
          content="SpiderClaw 1.0.0 unsigned Linux evaluation kit, read-only host-role diagnostics, governance gates, and the explicit status of the not-yet-accepted ARM64 Pi release."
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
                    <span className="font-mono text-xs uppercase tracking-wider text-emerald-300">Guardian Posse · Install &amp; Operations</span>
                  </div>
                  <h1 className="font-sans text-[clamp(2.25rem,6vw,3.5rem)] font-bold tracking-tight leading-[1.1] mb-4">
                    SpiderClaw Standalone.<br />
                    <span className="text-emerald-400">Your Network Agent.</span>
                  </h1>
                  <p className="text-base md:text-lg text-white/70 mb-5">Technical Specification &amp; Disclosure of Capability</p>
                  <p className="inline-block rounded-md border border-amber-400/30 bg-amber-400/8 px-3 py-1.5 font-mono text-xs text-amber-300">Unclassified // Evaluation Instructions</p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <a href="#evaluation-kit" data-testid="link-evaluation-kit" className="inline-flex min-h-12 items-center gap-2 rounded-md bg-emerald-500 px-5 py-2 font-semibold text-[#070a0d] hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                      View evaluation kit <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                    </a>
                    <a href="#limitations" data-testid="link-evaluation-limitations" className="inline-flex min-h-12 items-center rounded-md border border-white/20 px-5 py-2 font-medium text-white/85 hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                      Read limitations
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
                    <span className="text-amber-400 font-bold">Release not accepted</span>
                  </div>
                </div>
              </div>

              <div className="text-white/70 text-[15px] leading-relaxed max-w-3xl space-y-4">
                <p>
                  <strong>THIS PAGE</strong> describes the published SpiderClaw 1.0.0 generic Linux kit for isolated evaluation and gives read-only role diagnostics for the current five-host deployment profile. It is not production acceptance or a claim that a native ARM64 Pi3 release has been accepted.
                </p>
                <p>
                  The generic kit has no cryptographic publisher signature. Its same-location SHA-256 sidecar detects byte changes; it does not authenticate a publisher. No customer Pi installation, provider write, campaign action, or production publication is authorized or evidenced by these instructions. Model health, owner-bound authority, terminal receipts, and reviewed compliance mappings remain separate acceptance gates.
                </p>
              </div>
            </motion.div>

            {/* ARTICLE 1 */}
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§1</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Scope & Architecture</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-white/90">
                  Version 1.0.0 is an unsigned generic Linux evaluation kit. It is not a role-aware Pi release: do not apply it to Sovereign Pi1, Pentest Pi2, or the planned dedicated SpiderClaw Pi3.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <Server className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">Evaluation host only</strong>
                      <span>The embedded installer accepts Linux x86_64 or aarch64, requires systemd and Node.js 20+, and uses the existing local Ollama service/model. That architecture check does not establish Raspberry Pi release qualification. Use a fresh, dedicated lab host, not an operational role device.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <HardDrive className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">Excluded Dependencies</strong>
                      <span>The kit excludes PostgreSQL data, the Ollama daemon, model weights, operator configuration, and cryptographic publisher signature. The embedded INSTALL.md additionally requires curl, a loopback Ollama service, and the configured local model already installed.</span>
                    </div>
                  </li>
                  <li className="flex gap-5 border rounded-xl border-white/10 bg-black/25 p-5 hover:border-emerald-500/30 transition-colors">
                    <Network className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block mb-1">Systemd Integration</strong>
                      <span>The generic installer manages <code>spiderclaw.service</code>, port 8080, <code>/opt/spiderclaw-package</code>, and <code>/etc/spiderclaw/service.env</code>. It does not first prove those names, paths, or listener are unoccupied. Manually establish they are unused on the dedicated evaluation host before execution; stop if anything is present or ambiguous.</span>
                    </div>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 2 */}
            <motion.article variants={fadeUp} className="mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§2</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Verification & Installation</h2>
                <ClaimSeal type="Built" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl">
                <p className="text-lg text-white/90">
                  The download is inspectable before execution. Verify both the downloaded kit and its nested runtime archive, review the included instructions and file list, then run only the non-mutating candidate check until the host and change are approved.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <FileCode2 className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Checksum is not a signature:</strong> The kit sidecar is served beside the kit. It detects transfer changes but does not independently establish publisher identity or trusted release provenance.</span>
                  </li>
                  <li className="flex gap-5">
                    <ShieldCheck className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Candidate integrity checks:</strong> The embedded installer checks the local archive SHA-256, archive paths, release manifest file hashes/modes, and SPDX 2.3 SBOM before activation. These are integrity checks, not a detached signature.</span>
                  </li>
                  <li className="flex gap-5">
                    <RefreshCw className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Dry-run boundary:</strong> <code>--dry-run</code> extracts to a temporary directory and checks candidate files/parsers without writing the install root or activating systemd. It is not a Pi2 installer dry-run, a host collision check, or production acceptance.</span>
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
                  Do not infer readiness from extracted bytes, a running unit, a field-status route, or a successful install command. The kit's on-disk verification and the runtime status probe are separate checks.
                </p>
                <ul className="space-y-6 mt-8">
                  <li className="flex gap-5">
                    <Activity className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Readiness evidence:</strong> The embedded INSTALL.md requires a loopback Ollama service and configured local model; the service status must report READY only after the API, Ollama, and model probes pass. Confirm the named model is actually installed and healthy on the evaluation host.</span>
                  </li>
                  <li className="flex gap-5">
                    <TerminalSquare className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Know what each command proves:</strong> <code className="text-white bg-white/8 border border-white/15 px-1.5 py-0.5 text-[13px] mx-1">--verify-install</code> verifies installed manifest bytes; it does not itself probe service/model readiness. Use the service status output and verify that systemd supervision is enabled and active. STAGED or NOT_READY is not READY.</span>
                  </li>
                  <li className="flex gap-5">
                    <LockKeyhole className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5" />
                    <span><strong className="text-white">Local receipt:</strong> The generic installer writes a local JSON receipt beneath <code className="text-white bg-white/8 border border-white/15 px-1.5 py-0.5 text-[13px] mx-1">/opt/spiderclaw-package/receipts</code> with the archive SHA-256 and <code className="text-amber-300 bg-amber-500/10 px-1.5 py-0.5 text-[13px] mx-1">signed: false</code>. Retain it with status output and host/change identifiers; it is not an independent attestation or a compliance receipt.</span>
                  </li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 4 */}
            <motion.article id="limitations" variants={fadeUp} className="scroll-mt-40 mb-8 md:mb-12 rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-amber-500">§4</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Honest Disclosure & Limitations</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              <div className="space-y-6 text-white/70 text-base leading-relaxed max-w-4xl border border-amber-500/20 bg-amber-500/5 p-5 md:p-8 rounded-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 blur-[50px] pointer-events-none" />
                <p className="text-white/90 font-medium">
                  In accordance with Guardian Posse’s Strict-Honesty protocol, we explicitly state what this appliance does <strong className="text-amber-400">not</strong> do.
                </p>
                <ul className="space-y-4 list-none pl-0">
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Compliance Claims:</strong> SpiderClaw does not claim or grant compliance, certification, or authorization to operate (ATO).</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Automatic Findings:</strong> It does not guarantee automatic findings or zero-false-positive discovery.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Universal Air-Gap Readiness:</strong> This kit does not establish an air gap, egress enforcement, or topology-specific isolation.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>No Control Implementation:</strong> We do not claim that metadata mappings inherently prove control implementation.</li>
                  <li className="flex gap-3"><span className="text-amber-500 mt-1">⊘</span><strong>Adaptability Hedge:</strong> Anything tunable or pre-fielded may or may not require updates or revision as operational data arrives.</li>
                </ul>
              </div>
            </motion.article>

            {/* ARTICLE 5 */}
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
                    Pi1 remains the existing Sovereign identity and local governed agent; do not run the legacy standalone Pi1 reinstall, which may remove installed <code>/opt/spiderclaw</code> contents. Pi2 remains the existing Pentest identity and passive campaign observer; active testing still requires current, scoped, time-bounded, technique-specific authorization. <code>install-pentest-pi.sh</code> mutates the host and is not a dry-run. Pi3 is a new, fresh, dedicated ARM64 SpiderClaw collector; use the native release's published prerequisites when available (the diagnostic's approximately 4 GiB RAM floor is planning guidance, not a capacity guarantee). Its accepted native production release is <strong className="text-amber-300">not available</strong>. Never repurpose Pi1/Pi2 or transfer their identities/credentials to the generic kit.
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">Read-only diagnostic source</p>
                  <p className="mt-3 text-sm">
                    For owner/operators with access to the private repository, the last-tested read-only host helper is pinned to commit <code className="text-white">3443b37908335e0e350aa75eac9dcc24de3dbf38</code> on <a className="text-emerald-300 underline" href="https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/tree/review/sovereign-spiderclaw-2026-10-01">review/sovereign-spiderclaw-2026-10-01</a>; commit ancestry and an independent source tree were checked through authorized GitHub review, not inferred from this local checkout. GitHub authentication and repository authorization are required. This pin identifies that diagnostic helper only; this public page's current edits are not represented by the pin, and neither source pin nor helper is signed runtime media.
                  </p>
                  <p className="mt-3 text-sm">
                    On each intended physical host separately, use an isolated new checkout (do not reset or alter an operational checkout). Run the clone commands together in one terminal; they leave that terminal at the pinned checkout root with <code>$SOURCE_DIR</code> set. Then run exactly one matching role command there. The helper derives its source root from its script location; it has no <code>--source-root</code> argument. Authenticate interactively with GitHub CLI if needed; never put a PAT, password, enrollment token, or pairing ticket in a URL or command history.
                  </p>
                  <div className="mt-3 border rounded-lg border-white/10 bg-black/40 p-4 font-mono text-xs leading-relaxed text-white overflow-x-auto">
                    <p># Only if private-repository authentication is not already set up</p>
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
                    This helper performs read-only prerequisites/identity checks; it does not install, start/stop services, enroll, scan, write host files, or certify compliance. Each report intentionally returns <code>NOT_RELEASE_READY</code>, with signed-release/hardware acceptance and agent-governance evidence blocked; exit code 2 is that gate, not a failed install. Service health, model inventory, supervisor state, or a heartbeat is not proof of owner-bound enrollment, a signed beacon, or a terminal execution receipt. For the Mac mini Edge, verify fresh signed sequence/nonce beacons and relay acknowledgement in the authenticated Hub roster; for every role, review owner-scoped Setup/lifecycle evidence separately. Do not run the five commands on one host as though that host represented five roles.
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">White-label governance is required for every role</p>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">
                    White-label profiles require configured, governed SpiderClaw coverage; an unavailable runtime or unsupported owner binding is NOT_READY, never a silently skipped checkbox. Sign in to the <a className="text-emerald-300 underline" href="https://kojieai.com/kojie">owner/operator console</a> and check the correct owner/workspace and target in its Setup/lifecycle view. Before any governed action, bind the verified actor/node identity, current bounded authority, applicable policy, and explicit human approval. Retain actual execution steps and tool results plus a terminal outcome (completed, denied, failed, expired, or interrupted); a heartbeat, plan, missing terminal event, or passive Pi2 observation is not execution proof.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">Receipt and mapping review</p>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">
                    Review provenance/integrity, sequence continuity, freshness, owner binding, and relay acknowledgement. Map retained evidence to canonical requirements using a versioned mapping basis and human review state. Draft/unapproved mappings, unsupported adapters, missing owner binding, unsigned/unverifiable evidence, or missing terminal receipts remain visible as NOT_READY. A mapping is not control implementation, compliance, or certification. The authenticated owner-scoped read-only endpoint is <code>GET /api/compliance-intelligence/pi-lifecycle/mine</code>; do not put bearer credentials in examples or notes.
                  </p>
                </div>
              </div>
            </motion.article>

            {/* ARTICLE 6 */}
            <motion.article id="evaluation-kit" variants={fadeUp} className="scroll-mt-40 mb-8 md:mb-12 rounded-xl border border-emerald-500/15 bg-white/3 p-5 md:p-9">
              <div className="flex flex-wrap items-center gap-4 mb-8">
                <span className="font-mono text-sm font-bold text-emerald-300">§6</span>
                <h2 className="font-semibold tracking-tight text-2xl md:text-4xl text-white m-0">Generic Linux Kit: Evaluation Only</h2>
                <ClaimSeal type="Disclosure" />
              </div>
              
              <div className="space-y-10 text-white/70 text-base leading-relaxed max-w-4xl">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="border rounded-xl border-white/10 bg-black/25 p-5 md:p-8 flex flex-col items-start hover:border-emerald-500/40 transition-colors group">
                    <Download className="h-8 w-8 text-emerald-300 mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-white mb-3 text-lg">SpiderClaw 1.0.0 Evaluation Kit</h3>
                    <p className="text-sm mb-8 flex-grow">Generic Linux installer kit. Save the download to a fresh, isolated Linux evaluation host only; it is not accepted Pi3 media.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit" download="spiderclaw-install-kit-1.0.0.tar.gz" className="w-full rounded-md text-center border border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-300 px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Kit
                    </a>
                  </div>
                  <div className="border rounded-xl border-white/10 bg-black/25 p-5 md:p-8 flex flex-col items-start hover:border-emerald-500/40 transition-colors group">
                    <FileCode2 className="h-8 w-8 text-emerald-300 mb-5 group-hover:scale-110 transition-transform" />
                    <h3 className="font-bold text-white mb-3 text-lg">SHA-256 Sidecar</h3>
                    <p className="text-sm mb-8 flex-grow">Integrity check against the downloaded kit bytes only. The sidecar is not a publisher signature or independent trust proof.</p>
                    <a href="/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit.sha256" download="spiderclaw-install-kit-1.0.0.tar.gz.sha256" className="w-full rounded-md text-center border border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-300 px-4 py-3 font-mono text-sm transition-colors uppercase tracking-widest font-bold">
                      Download Checksum
                    </a>
                  </div>
                </div>

                <div className="border rounded-lg border-white/10 bg-black/40 shadow-2xl relative mt-4">
                  <div className="flex items-center border-b border-white/10 bg-white/5 px-5 py-4">
                    <div className="flex gap-2">
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                      <div className="h-3 w-3 rounded-full bg-white/15" />
                    </div>
                    <div className="ml-5 font-mono text-[11px] text-white/70 uppercase tracking-widest font-bold">
                       Download, Inspect & Evaluate — No Pipe-to-Shell
                    </div>
                  </div>
                  <div className="p-4 md:p-8 font-mono text-[14px] leading-relaxed text-white/70 overflow-x-auto selection:bg-emerald-500/20 selection:text-emerald-300">
                    <p className="text-white/55 mb-2"># 1. Download the kit and sidecar using the buttons above into a new, empty directory</p>
                    <p className="text-white mb-6">mkdir -m 700 -p "$HOME/spiderclaw-eval-1.0.0"<br/>cd "$HOME/spiderclaw-eval-1.0.0"</p>
                    <p className="text-white/55 mb-2"># 2. Verify bytes, inspect the archive, then extract locally</p>
                    <p className="text-white mb-6">sha256sum -c spiderclaw-install-kit-1.0.0.tar.gz.sha256<br/>tar -tzf spiderclaw-install-kit-1.0.0.tar.gz<br/>tar -xzf spiderclaw-install-kit-1.0.0.tar.gz<br/>cd spiderclaw-install-kit-1.0.0</p>
                    <p className="text-white/55 mb-2"># 3. Review the kit's own instructions and nested runtime bytes</p>
                    <p className="text-white mb-6">sed -n '1,200p' INSTALL.md<br/>sed -n '1,220p' install-spiderclaw.sh<br/>sha256sum -c spiderclaw-1.0.0-linux.tar.gz.sha256<br/>tar -tzf spiderclaw-1.0.0-linux.tar.gz</p>
                    <p className="text-white/55 mb-2"># 4. Candidate-only verification; no sudo and no host installation</p>
                    <p className="text-white">bash install-spiderclaw.sh --dry-run</p>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 md:p-6">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">Optional install: isolated evaluation host only</p>
                  <p className="mt-3 text-sm">
                    Do not install this kit on Pi1, Pi2, or Pi3. The current installer is not a Pi-role installer and does not perform collision protection: it manages <code>spiderclaw.service</code>, port 8080, and writes the generic package/config paths. Proceed only on a newly provisioned, dedicated Linux evaluation machine after owner/change approval and a recoverable encrypted snapshot/backup. Its model must already be present in local Ollama; the sample below follows the published kit instructions.
                  </p>
                  <p className="mt-3 text-sm">
                    First confirm Linux, x86_64 or aarch64, systemd, Node.js 20+, curl, local Ollama/model readiness, free port 8080, and no existing SpiderClaw unit or state at <code>/opt/spiderclaw-package</code> or <code>/etc/spiderclaw</code>. These commands only inspect the host; any existing entry, listener, identity, or ambiguity is a stop condition—not permission to overwrite it.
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
                    Retain the host ID, approved change, command exit codes/output, archive and release hashes, local JSON receipt, service/model probe results, and recovery evidence. Verify service supervision survives an approved reboot test. <code>--verify-install</code> is an installed-file check, not a readiness probe; record NOT_READY if the API/Ollama/model status is unhealthy. The receipt is unsigned and is not the owner-bound action/terminal receipt required by white-label governance. Rollback is a separately approved state change and requires an existing verified previous release; it does not replace restoring the protected backup.
                  </p>
                </div>
              </div>
            </motion.article>

            {/* ATTESTATION & CTA */}
            <motion.div variants={fadeUp} className="mt-32 pt-16 border-t border-white/10 text-center max-w-4xl mx-auto">
              <p className="mb-10 text-lg md:text-xl text-white/70 leading-relaxed italic">
                This page documents the available unsigned Linux evaluation kit, its verified on-disk checks, and the gates still required for field acceptance. It does not attest a production Pi3 release, host installation, owner-bound execution, or compliance result.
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
                  Request Release & Acceptance Review
                </Link>
              </div>
            </motion.div>

          </motion.div>
        </div>
      </main>
    </>
  );
}