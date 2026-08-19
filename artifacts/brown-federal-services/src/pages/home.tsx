import { motion, type Variants } from 'framer-motion';
import {
  ShieldCheck, FileCheck2, Scale, Cpu, ArrowRight,
  CheckCircle2, Lock, Globe, Award, Users,
} from 'lucide-react';

// ── Brown Federal Services logo mark ──────────────────────────────────────────
function BfsLogo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="chrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D4DDE8" />
          <stop offset="40%" stopColor="#8BA0B8" />
          <stop offset="100%" stopColor="#4A6280" />
        </linearGradient>
        <linearGradient id="blueSide" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2680E8" />
          <stop offset="100%" stopColor="#0F4FA0" />
        </linearGradient>
        <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C0CEDD" />
          <stop offset="50%" stopColor="#6A8AAE" />
          <stop offset="100%" stopColor="#1A6FD6" />
        </linearGradient>
      </defs>
      {/* outer ring */}
      <circle cx="60" cy="60" r="56" stroke="url(#ring)" strokeWidth="5" fill="none" />
      {/* inner circle left half — chrome */}
      <path d="M60 12 A48 48 0 0 0 60 108 Z" fill="url(#chrome)" />
      {/* inner circle right half — blue */}
      <path d="M60 12 A48 48 0 0 1 60 108 Z" fill="url(#blueSide)" />
      {/* B letter (left, chrome background) */}
      <text x="34" y="74" fontSize="40" fontWeight="900" fill="#0A1628" fontFamily="Arial, sans-serif">B</text>
      {/* F letter (right, blue background) */}
      <text x="64" y="74" fontSize="40" fontWeight="900" fill="#E8F0FA" fontFamily="Arial, sans-serif">F</text>
      {/* center divider line */}
      <line x1="60" y1="12" x2="60" y2="108" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
    </svg>
  );
}

// ── fade-up animation helper ───────────────────────────────────────────────────
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 28 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.25, 0.4, 0.25, 1] } },
};
const stagger: Variants = { show: { transition: { staggerChildren: 0.12 } } };

// ── Section label ──────────────────────────────────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2 mb-5">
      <span className="w-2 h-2 rounded-full bg-[#1A6FD6]" />
      <span className="text-xs font-semibold tracking-[0.18em] uppercase text-[#6A9ED8]">{children}</span>
    </div>
  );
}

// ── Divider ────────────────────────────────────────────────────────────────────
function Divider() {
  return <div className="w-full h-px bg-gradient-to-r from-transparent via-[#1A6FD6]/25 to-transparent my-20" />;
}

// ── Outcome card ───────────────────────────────────────────────────────────────
function OutcomeCard({
  icon: Icon, title, body, delay = 0,
}: { icon: React.ElementType; title: string; body: string; delay?: number }) {
  return (
    <motion.div
      variants={fadeUp}
      className="group relative rounded-xl border border-[#1A6FD6]/15 bg-[#0A1628]/60 p-7
                 hover:border-[#1A6FD6]/45 hover:bg-[#0F1F3A]/80 transition-all duration-300"
    >
      <div className="w-11 h-11 rounded-lg bg-[#1A6FD6]/10 border border-[#1A6FD6]/20
                      flex items-center justify-center mb-5
                      group-hover:bg-[#1A6FD6]/20 transition-colors">
        <Icon className="w-5 h-5 text-[#1A6FD6]" />
      </div>
      <h3 className="text-white font-semibold text-base mb-2 leading-snug">{title}</h3>
      <p className="text-[#7A9ABE] text-sm leading-relaxed">{body}</p>
    </motion.div>
  );
}

// ── Capability pill ────────────────────────────────────────────────────────────
function CapPill({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 text-sm text-[#A8C0D8]">
      <CheckCircle2 className="w-4 h-4 text-[#1A6FD6] shrink-0" />
      {children}
    </div>
  );
}

// ── Main home page ─────────────────────────────────────────────────────────────
export default function Home() {
  return (
    <div className="relative min-h-screen bg-[#050D1A] text-[#E8EDF4] overflow-x-hidden">

      {/* ── Nav ── */}
      <nav className="relative z-20 flex items-center justify-between px-8 py-5 border-b border-[#1A6FD6]/10">
        <div className="flex items-center gap-3">
          <BfsLogo size={38} />
          <div>
            <p className="text-white font-bold text-sm leading-none tracking-wide">BROWN FEDERAL</p>
            <p className="text-[#5A7EA8] text-[10px] tracking-[0.18em] uppercase">S E R V I C E S</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] uppercase
                           text-[#1A6FD6] border border-[#1A6FD6]/30 rounded-full px-3 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1A6FD6] animate-pulse" />
            Federal Evidence Intelligence
          </span>
          <a
            href="https://brownfederalservices.com"
            target="_blank"
            rel="noreferrer"
            className="hidden lg:inline text-[#7A9ABE] hover:text-white text-xs transition-colors"
          >
            brownfederalservices.com ↗
          </a>
          <a
            href="/brown-federal-demo"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A6FD6]/35 bg-[#1A6FD6]/10
                       px-3 py-2 text-xs font-semibold text-[#DDEBFA] transition-colors
                       hover:border-[#2680E8] hover:bg-[#1A6FD6]/20"
          >
            Live Demo <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-8 pt-24 pb-20">
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="show"
        >
          <motion.div variants={fadeUp}>
            <SectionLabel>Federal Intelligence · Verified at Every Step</SectionLabel>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="font-serif text-5xl sm:text-6xl lg:text-7xl font-bold leading-[1.05] mb-8"
          >
            Your mission doesn't need{' '}
            <span className="text-[#1A6FD6]">more reports.</span>
            <br />
            It needs receipts.
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="text-[#7A9ABE] text-lg sm:text-xl leading-relaxed max-w-2xl mb-6"
          >
            Federal programs face mounting compliance demands with shrinking margins and zero
            tolerance for error. Brown Federal Services delivers intelligence that doesn't just
            document what happened — it seals every finding into a tamper-evident record the moment
            it's made.
          </motion.p>

          <motion.p
            variants={fadeUp}
            className="text-white font-semibold text-lg sm:text-xl leading-relaxed max-w-2xl mb-8"
          >
            No compliance theater. No hallucinated authority. No gaps an auditor can exploit.
          </motion.p>

          <motion.div variants={fadeUp} className="mb-12 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <a
              href="/brown-federal-demo"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1A6FD6] px-6 py-3.5 text-sm
                         font-semibold text-white transition-colors hover:bg-[#2680E8]"
            >
              Enter Live Demo <ArrowRight className="h-4 w-4" />
            </a>
            <span className="text-xs leading-relaxed text-[#5F82A9]">
              Public, read-only workspace · Synthetic federal-program data
            </span>
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-wrap gap-8 text-sm">
            {[
              'CMMC L2 · NIST 800-171',
              'DCAA Audit Ready',
              'NRC / DOE Regulatory',
              'ATO Evidence Chain',
              'OT / ICS Security',
            ].map((tag) => (
              <div key={tag} className="flex items-center gap-2 text-[#8BA0B8]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1A6FD6]" />
                {tag}
              </div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      <Divider />

      {/* ── The compliance gap ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-8 pb-20">
        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-80px' }}
        >
          <motion.div variants={fadeUp}>
            <SectionLabel>The Federal Compliance Gap</SectionLabel>
          </motion.div>
          <motion.h2 variants={fadeUp} className="font-serif text-4xl sm:text-5xl font-bold leading-tight mb-6">
            When the auditor walks in,<br />
            <span className="text-[#1A6FD6]">the evidence is already sealed.</span>
          </motion.h2>
          <motion.p variants={fadeUp} className="text-[#7A9ABE] text-lg leading-relaxed max-w-3xl mb-14">
            Most federal contractors hand auditors a stack of reports generated the week before.
            The auditor's job is to find the gap between what the report says and what actually
            happened. Brown Federal Services closes that gap before it opens — with a continuous,
            CRTA-sealed evidence chain that runs from the first system scan to the final regulatory
            submittal.
          </motion.p>

          <motion.div
            variants={stagger}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            <OutcomeCard
              icon={ShieldCheck}
              title="Evidence that survives scrutiny"
              body="Every compliance finding is sealed into a tamper-evident receipt at the moment of discovery — not assembled after the fact."
            />
            <OutcomeCard
              icon={FileCheck2}
              title="Regulatory submittals on time"
              body="NRC, DOE, EPA, DCAA — deadline intelligence that tracks every open submittal and surfaces slip risk before it becomes a penalty."
            />
            <OutcomeCard
              icon={Scale}
              title="Audit-ready from day one"
              body="Your team isn't preparing for the next audit. It is operating in a posture where any audit can start any day."
            />
            <OutcomeCard
              icon={Cpu}
              title="OT and ICS under control"
              body="SCADA, PLC, and industrial control systems characterized and hardened — with CMMC L2 evidence harvested from the network itself."
            />
            <OutcomeCard
              icon={Lock}
              title="No gaps an adversary can use"
              body="Continuous posture monitoring that flags control drift the moment it appears — not when the next assessment cycle runs."
            />
            <OutcomeCard
              icon={Globe}
              title="Provable across the full supply chain"
              body="Prime and sub-contractor compliance chains that give contracting officers a single, verifiable posture view — no self-reported data accepted."
            />
          </motion.div>
        </motion.div>
      </section>

      <Divider />

      {/* ── What your program gains ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-8 pb-20">
        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-80px' }}
        >
          <motion.div variants={fadeUp}>
            <SectionLabel>What Your Program Gains</SectionLabel>
          </motion.div>
          <motion.h2 variants={fadeUp} className="font-serif text-4xl sm:text-5xl font-bold leading-tight mb-4">
            Intelligence that{' '}
            <span className="text-[#1A6FD6]">closes contracts,</span>
            <br className="hidden sm:block" />
            not just checklists.
          </motion.h2>
          <motion.p variants={fadeUp} className="text-[#7A9ABE] text-lg leading-relaxed max-w-2xl mb-12">
            Brown Federal Services brings compliance, regulatory, operational, and evidence
            intelligence into one defensible delivery model — built for the outcomes that win,
            protect, and retain federal contracts.
          </motion.p>

          <motion.div variants={fadeUp} className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="space-y-4">
              <p className="text-white font-semibold text-sm tracking-wide uppercase mb-4">
                Compliance & Regulatory
              </p>
              <CapPill>CMMC L2 — 110-practice evidence chain, harvested from live infrastructure</CapPill>
              <CapPill>NIST 800-171 / 800-82 posture with machine-verified control mapping</CapPill>
              <CapPill>NRC / DOE license termination schedule intelligence</CapPill>
              <CapPill>DCAA-ready cost and schedule convergence reports</CapPill>
              <CapPill>MARSSIM final status survey evidence packaging</CapPill>
              <CapPill>RCRA / CERCLA / NEPA regulatory deadline tracking</CapPill>
            </div>
            <div className="space-y-4">
              <p className="text-white font-semibold text-sm tracking-wide uppercase mb-4">
                Operations & Intelligence
              </p>
              <CapPill>Earned Value Management — SPI / CPI with Monte Carlo forward projections</CapPill>
              <CapPill>Pi-harvested field data: radiation, tank monitoring, RFID, OT telemetry</CapPill>
              <CapPill>Spend forensics — 7-check clean data pipeline with CRTA-sealed receipts</CapPill>
              <CapPill>Sovereign Desktop Agent — offline-capable site intelligence with no cloud dependency</CapPill>
              <CapPill>Verified Legal AI — every citation independently re-checked, chain of custody sealed</CapPill>
              <CapPill>AI governance evidence ready for SOC II, EU AI Act, NIST AI RMF</CapPill>
            </div>
          </motion.div>
        </motion.div>
      </section>

      <Divider />

      {/* ── Brown Federal advantage ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-8 pb-24">
        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-80px' }}
          className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center"
        >
          <div>
            <motion.div variants={fadeUp}>
              <SectionLabel>The Brown Federal Advantage</SectionLabel>
            </motion.div>
            <motion.h2
              variants={fadeUp}
              className="font-serif text-4xl sm:text-5xl font-bold leading-tight mb-6"
            >
              Federal relationships.<br />
              <span className="text-[#1A6FD6]">Provable results.</span>
            </motion.h2>
            <motion.p variants={fadeUp} className="text-[#7A9ABE] text-lg leading-relaxed mb-8">
              Brown Federal Services combines decades of federal contracting relationships and
              domain expertise with an evidence architecture that makes every engagement
              defensible, documented, and proven.
            </motion.p>
            <motion.p variants={fadeUp} className="text-[#7A9ABE] text-lg leading-relaxed mb-10">
              Your team walks into every contract review, audit, and renewal with evidence already
              sealed — not scrambled together at the last minute.
            </motion.p>
            <motion.a
              variants={fadeUp}
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 bg-[#1A6FD6] hover:bg-[#2680E8] text-white
                         font-semibold px-7 py-3.5 rounded-lg transition-colors text-sm"
            >
              Connect with Brown Federal <ArrowRight className="w-4 h-4" />
            </motion.a>
          </div>

          <motion.div variants={fadeUp} className="space-y-4">
            {[
              { icon: Award,       label: 'Federal contract compliance, from proposal to closeout' },
              { icon: Users,       label: 'Sales and consulting support for every engagement stage' },
              { icon: ShieldCheck, label: 'Audit defense posture built into daily operations' },
              { icon: FileCheck2,  label: 'Regulatory submittal intelligence across NRC, DOE, EPA, DCAA' },
              { icon: Lock,        label: 'Classified and sensitive program data — never leaves your perimeter' },
              { icon: Cpu,         label: 'OT / ICS / SCADA — secured and compliance-evidenced' },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-start gap-4 rounded-xl border border-[#1A6FD6]/12
                           bg-[#0A1628]/40 px-5 py-4 hover:border-[#1A6FD6]/30 transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-[#1A6FD6]/10 border border-[#1A6FD6]/20
                                flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#1A6FD6]" />
                </div>
                <p className="text-[#A8C0D8] text-sm leading-relaxed">{label}</p>
              </div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* ── Footer ── */}
      <footer className="relative z-10 border-t border-[#1A6FD6]/10 px-8 py-10">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BfsLogo size={28} />
            <div>
              <p className="text-white font-bold text-xs leading-none">BROWN FEDERAL SERVICES</p>
              <p className="text-[#4A6A8E] text-[10px] mt-0.5">brownfederalservices.com</p>
            </div>
          </div>
          <p className="text-[#3A5A7E] text-xs text-center">
            Federal evidence intelligence · CRTA-sealed · Tamper-evident · Offline-capable
          </p>
        </div>
      </footer>
    </div>
  );
}
