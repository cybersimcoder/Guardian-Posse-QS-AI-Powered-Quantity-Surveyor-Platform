// OfflineGovernanceProof.tsx
// FAM-PG — Offline Governance Proof Chain
// GP-#605–#608 · PCM-CCCCXCII–CCCCXCV

import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { SpiderClawPaywallGate } from '@/components/SpiderClawPaywallGate';
import {
  Lock, Shield, Link2, Download, Wifi, WifiOff, QrCode, Network,
  CheckCircle2, AlertTriangle, ArrowRight, Terminal, FileCheck2,
  ChevronRight, Activity, Layers, Cpu, HardDrive,
} from 'lucide-react';
import { PATENT_605, PATENT_606, PATENT_607, PATENT_608 } from '@/lib/patent';

const BASE = import.meta.env.BASE_URL;

// ─── Mock chain receipts for the live demo ────────────────────────────────────
const CHAIN_RECEIPTS = [
  {
    seq:       1,
    id:        'scan-20260722-001',
    ts:        '2026-07-22T06:00:01Z',
    practices: 12,
    passed:    11,
    hmac:      'a7f3c9d1e4b2f8a5c6d7e8f9',
    prevHash:  'GENESIS',
    label:     'Genesis',
    color:     'border-emerald-500/60 bg-emerald-500/5',
    dot:       'bg-emerald-500',
    text:      'text-emerald-400',
  },
  {
    seq:       2,
    id:        'scan-20260722-002',
    ts:        '2026-07-22T10:00:02Z',
    practices: 12,
    passed:    12,
    hmac:      'b8e4d2c5f9a1b3c4d5e6f7a8',
    prevHash:  'a7f3c9d1…',
    label:     'Scan 2',
    color:     'border-cyan-500/60 bg-cyan-500/5',
    dot:       'bg-cyan-500',
    text:      'text-cyan-400',
  },
  {
    seq:       3,
    id:        'scan-20260722-003',
    ts:        '2026-07-22T14:00:03Z',
    practices: 12,
    passed:    12,
    hmac:      'c9f5e3d6a2b4c5d6e7f8a9b0',
    prevHash:  'b8e4d2c5…',
    label:     'Scan 3',
    color:     'border-violet-500/60 bg-violet-500/5',
    dot:       'bg-violet-500',
    text:      'text-violet-400',
  },
  {
    seq:       4,
    id:        'scan-20260722-004',
    ts:        '2026-07-22T18:00:04Z',
    practices: 12,
    passed:    12,
    hmac:      'd0a6f4e7b3c5d6e7f8a9b0c1',
    prevHash:  'c9f5e3d6…',
    label:     'Chain tip',
    color:     'border-primary/60 bg-primary/5',
    dot:       'bg-primary',
    text:      'text-primary',
  },
];

// ─── Animated hash chain visualiser ──────────────────────────────────────────
function ChainDemo() {
  const [active, setActive] = useState(3);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setVerifying(true);
      setTimeout(() => {
        setActive(a => (a <= 0 ? 3 : a - 1));
        setVerifying(false);
      }, 600);
    }, 2400);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="rounded-2xl border border-border bg-[#0a0d14] p-6 md:p-8 overflow-hidden relative">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.05),_transparent_60%)] pointer-events-none" />

      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-xs font-mono text-emerald-400 uppercase tracking-widest">
          SCHC-CR · Chain verification · Live
        </span>
        <span className="ml-auto text-xs font-mono text-muted-foreground/50">
          {verifying ? 'Verifying prevHash…' : 'Chain intact ✓'}
        </span>
      </div>

      {/* Chain */}
      <div className="space-y-3">
        {[...CHAIN_RECEIPTS].reverse().map((r, ri) => {
          const idx = 3 - ri;
          const isActive = idx === active;
          return (
            <div key={r.seq}>
              <motion.div
                animate={{ opacity: isActive ? 1 : 0.45, scale: isActive ? 1 : 0.985 }}
                transition={{ duration: 0.35 }}
                className={`rounded-xl border p-4 font-mono text-xs transition-all cursor-pointer ${r.color} ${isActive ? 'shadow-[0_0_20px_rgba(56,189,248,0.1)]' : ''}`}
                onClick={() => setActive(idx)}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${r.dot}`} />
                    <span className={`font-bold ${r.text}`}>{r.label}</span>
                    <span className="text-muted-foreground/60">#{r.seq}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground/60">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500/70" />
                    <span>{r.passed}/{r.practices} practices</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-muted-foreground/70">
                  <div><span className="text-muted-foreground/40">id: </span>{r.id}</div>
                  <div><span className="text-muted-foreground/40">ts: </span>{r.ts.replace('T', ' ').replace('Z', '')}</div>
                  <div><span className="text-muted-foreground/40">hmac: </span><span className={r.text}>{r.hmac}</span></div>
                  <div>
                    <span className="text-muted-foreground/40">prevHash: </span>
                    <span className={isActive ? 'text-yellow-400/90 animate-pulse' : 'text-muted-foreground/50'}>
                      {r.prevHash}
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Connector */}
              {ri < CHAIN_RECEIPTS.length - 1 && (
                <div className="flex items-center gap-2 px-4 py-1">
                  <div className="flex-1 h-px bg-gradient-to-r from-border/60 to-transparent" />
                  <AnimatePresence>
                    {isActive && verifying && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        className="text-yellow-400/70 font-mono text-[13px] px-2 py-0.5 rounded border border-yellow-400/20 bg-yellow-400/5"
                      >
                        checking prevHash ↑
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <Link2 className="w-3 h-3 text-muted-foreground/30 shrink-0" />
                  <div className="flex-1 h-px bg-gradient-to-l from-border/60 to-transparent" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-border/30 text-[13px] font-mono text-muted-foreground/40 flex items-center gap-4 flex-wrap">
        <span>Chain length: 4 · Genesis: a7f3c9d1… · Tip: d0a6f4e7…</span>
        <span className="ml-auto text-emerald-400/50">✓ No gaps detected · Continuous since 2026-07-22T06:00Z</span>
      </div>
    </div>
  );
}

// ─── AGPP package file tree visual ───────────────────────────────────────────
const AGPP_FILES = [
  { name: 'receipts.json',         icon: FileCheck2,  desc: 'All scan receipts, genesis → tip',  color: 'text-cyan-400' },
  { name: 'chain-manifest.json',   icon: Link2,       desc: 'Tip hash, genesis hash, length',     color: 'text-emerald-400' },
  { name: 'device-cert.pem',       icon: Shield,      desc: 'Self-signed device identity cert',   color: 'text-violet-400' },
  { name: 'verify.html',           icon: CheckCircle2,desc: 'Zero-dependency offline verifier',   color: 'text-yellow-400' },
  { name: 'coverage-map.json',     icon: Layers,      desc: 'CMMC L1 practice → receipt mapping', color: 'text-primary' },
  { name: 'package-receipt.json',  icon: Lock,        desc: 'AGPP-CR sealing the export event',   color: 'text-rose-400' },
];

// ─── Main page ────────────────────────────────────────────────────────────────
const MECHANISMS = [
  {
    receipt: 'SCHC-CR',
    gp:      'GP-#605',
    icon:    Link2,
    color:   'border-cyan-500/35 bg-cyan-500/5',
    badge:   'text-cyan-400 border-cyan-500/30 bg-cyan-500/8',
    title:   'Hash Chain Continuity',
    tagline: 'Every scan links to the previous one',
    body:    "Each receipt commits to the HMAC-SHA-256 hash of the preceding receipt via a prevHash field. The chain proves CONTINUOUS monitoring — not just a point-in-time snapshot. An auditor verifies three values (tip hash, genesis hash, length) to confirm the full archive is intact. Retroactive insertion breaks the chain immediately.",
    claims: [
      'Chain binding: prevHash = HMAC(prior receipt bytes)',
      'Genesis anchor: first receipt binds the device identity key provisioned at install',
      'Gap detection: timestamp delta > interval × grace → SCHC-GAP record emitted',
      'Three-value audit: tip + genesis + length → independent archive verification',
    ],
  },
  {
    receipt: 'AGPP-CR',
    gp:      'GP-#606',
    icon:    Download,
    color:   'border-emerald-500/35 bg-emerald-500/5',
    badge:   'text-emerald-400 border-emerald-500/30 bg-emerald-500/8',
    title:   'Air-Gap Proof Package',
    tagline: 'One file. USB. Auditor verifies offline.',
    body:    "A signed, self-contained evidence bundle — all receipts, the chain manifest, device identity cert, coverage map, and an embedded zero-dependency HTML verifier — packaged for export to USB, email, or print. The verifier lets any auditor drag-and-drop the JSON and confirm every hash without system access, internet, or any installed software.",
    claims: [
      'Complete bundle: every receipt from genesis to tip, no external lookups',
      'Embedded verifier: single-file HTML, zero dependencies, works in any browser',
      'Package integrity: Merkle root over all receipt hashes included',
      'Export receipt: AGPP-CR seals the export event at a specific chain position',
    ],
  },
  {
    receipt: 'PHAR-CR',
    gp:      'GP-#607',
    icon:    QrCode,
    color:   'border-violet-500/35 bg-violet-500/5',
    badge:   'text-violet-400 border-violet-500/30 bg-violet-500/8',
    title:   'Physical Anchor Receipt',
    tagline: 'Print the hash. Photograph it. Court-admissible.',
    body:    "The receipt hash encodes into a QR code (ISO/IEC 18004) containing the HMAC hash, ISO 8601 timestamp, device ID, and chain sequence number. Printing and photographing the QR creates a physical timestamp anchor independent of any digital system. Useful for classified environments with no digital transfer path, regulatory submissions by fax, or notarized evidence submission.",
    claims: [
      'QR encoding: hash + timestamp + device ID + chain seq per ISO/IEC 18004',
      'Physical timestamp: QR print event recorded as PHAR-CR in the chain',
      'No-system verification: scan QR → check hash against published root',
      'Chain position: sequence number in QR locates receipt without full scan',
    ],
  },
  {
    receipt: 'XNWT-CR',
    gp:      'GP-#608',
    icon:    Network,
    color:   'border-yellow-500/35 bg-yellow-500/5',
    badge:   'text-yellow-400 border-yellow-500/30 bg-yellow-500/8',
    title:   'Cross-Node Witness Token',
    tagline: 'Nodes witness each other. LAN only. No internet.',
    body:    "Multi-node deployments (e.g., multiple Raspberry Pi nodes across a facility) exchange chain tip hashes over the LOCAL NETWORK only — no internet, no central authority. Each node embeds neighboring nodes' chain tips as witness fields in its own receipt. Post-hoc tampering with one node's archive is detectable from any peer node's witness records.",
    claims: [
      'LAN-only witness exchange: nodes discover peers via mDNS, zero internet',
      'Mutual anchoring: each receipt contains a witnesses map of peer → peer-tip-hash',
      'Tamper detection: discrepancy between archive and peer witness records is detectable',
      'Witness receipt: XNWT-CR seals the exchange event with the witnessed node set',
    ],
  },
];

// Patent stage display
function PatentBadge({ status }: { status: typeof PATENT_605 }) {
  const map: Record<string, { label: string; cls: string }> = {
    preparing:  { label: 'Preparing',      cls: 'border-muted text-muted-foreground' },
    submitted:  { label: 'Filed',          cls: 'border-amber-500/40 text-amber-400' },
    pending:    { label: 'Patent Pending', cls: 'border-emerald-500/40 text-emerald-400' },
    granted:    { label: 'Granted',        cls: 'border-primary/40 text-primary' },
  };
  const s = map[status.stage] ?? map.preparing;
  return (
    <span className={`text-[13px] font-mono px-2 py-0.5 rounded border ${s.cls} bg-background/50`}>
      {s.label}
    </span>
  );
}

export default function OfflineGovernanceProof() {
  const patents = [PATENT_605, PATENT_606, PATENT_607, PATENT_608];

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ══════════════════════════════════════════════════════════════ HERO */}
      <section className="relative overflow-hidden border-b border-border/60 bg-[#060911]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.08),transparent_65%)] pointer-events-none" />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)',
            backgroundSize: '44px 44px',
            color: 'rgb(56,189,248)',
            maskImage: 'radial-gradient(ellipse at top, black, transparent 70%)',
          }}
        />

        <div className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/35 bg-cyan-500/8 px-4 py-1.5 text-sm font-mono text-cyan-400 mb-6">
              <Lock className="h-3.5 w-3.5" />
              FAM-PG · GP-#605–#608 · PCM-CCCCXCII–CCCCXCV
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight mb-5">
              Prove governance when the{' '}
              <span className="text-cyan-400">network is dark</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-4">
              Four patent-pending mechanisms so SpiderClaw customers can hand an auditor
              irrefutable, independently verifiable compliance proof — without any network
              connection, cloud service, or system access.
            </p>
            <p className="text-sm text-muted-foreground/60 max-w-2xl mx-auto leading-relaxed mb-10">
              Hash chain continuity proves continuous monitoring.
              The Air-Gap Proof Package gives auditors a self-contained verifiable bundle.
              Physical Anchor Receipts create court-admissible physical timestamps.
              Cross-Node Witness tokens let nodes prove each other's integrity on LAN only.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href="/on-prem-deploy"
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/25 transition-all">
                <Download className="h-4 w-4" />
                Install SpiderClaw
              </Link>
              <Link href="/spiderclaw"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all">
                SpiderClaw overview
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════ FOUR MECHANISMS */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12 text-center"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              FAM-PG · Four Proof Mechanisms
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold">
              One install.{' '}
              <span className="text-primary">Four ways to prove it.</span>
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
              Each mechanism addresses a different audit scenario. They stack — a customer
              can use all four simultaneously, and the evidence from each is independently
              verifiable by any auditor without system access.
            </p>
          </motion.div>

          <div className="grid lg:grid-cols-2 gap-6">
            {MECHANISMS.map((m, i) => {
              const Icon = m.icon;
              return (
                <motion.div
                  key={m.receipt}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.5, delay: (i % 2) * 0.08 }}
                  className={`rounded-2xl border p-7 ${m.color}`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${m.badge}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[13px] font-mono px-2 py-0.5 rounded border ${m.badge}`}>
                            {m.receipt}
                          </span>
                          <span className="text-[13px] font-mono text-muted-foreground/50">{m.gp}</span>
                        </div>
                        <h3 className="font-display font-bold text-base">{m.title}</h3>
                      </div>
                    </div>
                    <PatentBadge status={patents[i]} />
                  </div>

                  <p className={`text-xs font-mono mb-3 ${m.badge.split(' ')[0]}`}>{m.tagline}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-5">{m.body}</p>

                  <div className="space-y-1.5">
                    {m.claims.map(c => (
                      <div key={c} className="flex items-start gap-2 text-xs text-muted-foreground/75">
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary/50" />
                        {c}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════ LIVE CHAIN DEMO */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-card/30 via-background to-background">
        <div className="mx-auto max-w-5xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-10"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              SCHC-CR · Hash Chain Demo
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              The chain in action
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              Each scan receipt embeds the HMAC hash of the previous receipt. Click any receipt
              to inspect it. The highlighted <span className="text-yellow-400/80 font-mono">prevHash</span> shows the link that makes
              retroactive insertion or deletion cryptographically detectable.
            </p>
          </motion.div>
          <ChainDemo />
        </div>
      </section>

      {/* ════════════════════════════════════════ AGPP PACKAGE CONTENTS */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              AGPP-CR · Air-Gap Proof Package
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              What your auditor receives
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              SpiderClaw packages all of the following into a single signed archive — exportable
              to a USB drive, emailed as an attachment, or transferred by any out-of-band method.
              No network, no system access required to verify any of it.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* File tree */}
            <div className="rounded-2xl border border-emerald-500/20 bg-[#060f0a] p-6 font-mono text-sm">
              <div className="flex items-center gap-2 mb-4 text-muted-foreground/50 text-xs">
                <HardDrive className="w-3.5 h-3.5" />
                spiderclaw-proof-bundle-2026-07-22.zip
              </div>
              <div className="space-y-1">
                {AGPP_FILES.map((f, i) => {
                  const Icon = f.icon;
                  return (
                    <motion.div
                      key={f.name}
                      initial={{ opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.07 }}
                      className="flex items-start gap-3 py-2.5 px-3 rounded-lg hover:bg-white/3 transition-colors"
                    >
                      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${f.color}`} />
                      <div>
                        <div className={`text-sm font-mono ${f.color}`}>{f.name}</div>
                        <div className="text-xs text-muted-foreground/50 mt-0.5">{f.desc}</div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
              <div className="mt-4 pt-3 border-t border-border/30 flex items-center gap-2 text-[13px] text-muted-foreground/40">
                <Lock className="w-3 h-3" />
                Bundle sealed with AGPP-CR · Merkle root over all receipt hashes
              </div>
            </div>

            {/* What the auditor does */}
            <div className="space-y-4">
              <h3 className="font-display font-bold text-lg">What the auditor does</h3>
              {[
                {
                  step: '01',
                  icon: Download,
                  head: 'Receive the package',
                  body: 'Accept the ZIP via USB, email, or any out-of-band transfer. No network, no VPN, no system credentials required.',
                },
                {
                  step: '02',
                  icon: CheckCircle2,
                  head: 'Open verify.html in any browser',
                  body: 'The embedded verifier has zero external dependencies. Drag-and-drop receipts.json — it checks every prevHash in under a second.',
                },
                {
                  step: '03',
                  icon: Shield,
                  head: 'Review coverage-map.json',
                  body: 'Every CMMC L1 practice maps to the exact receipt that covers it. The auditor sees which practices were monitored on which dates.',
                },
                {
                  step: '04',
                  icon: FileCheck2,
                  head: 'Verify the package receipt',
                  body: 'package-receipt.json (AGPP-CR) lets Nucleus confirm the export was complete — no receipts omitted from the bundle.',
                },
              ].map(s => {
                const Icon = s.icon;
                return (
                  <motion.div
                    key={s.step}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: parseInt(s.step) * 0.08 }}
                    className="flex items-start gap-4 rounded-xl border border-border bg-card/40 p-4"
                  >
                    <div className="shrink-0 w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <div className="text-[13px] font-mono text-muted-foreground/50 mb-0.5">Step {s.step}</div>
                      <div className="font-medium text-sm mb-1">{s.head}</div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{s.body}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════ XNWT MULTI-NODE */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-yellow-500/3 via-background to-background">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="grid lg:grid-cols-2 gap-12 items-center"
          >
            <div>
              <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-yellow-400 mb-3">
                XNWT-CR · Cross-Node Witness
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
                Multiple nodes.{' '}
                <span className="text-yellow-400">No central authority.</span>
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed mb-6">
                When you run SpiderClaw across multiple devices — three Raspberry Pis
                across a facility floor, for example — each node discovers peers via mDNS
                on the LAN and embeds their current chain tip hashes as witness fields in
                its own receipts.
              </p>
              <p className="text-muted-foreground text-sm leading-relaxed mb-6">
                This means Node A's archive is witnessed by Node B and C. If someone
                deletes or alters Node A's receipts after the fact, the discrepancy is
                visible in B and C's witness records — without any central log server,
                cloud service, or internet connection.
              </p>
              <div className="space-y-2">
                {[
                  'Peer discovery via mDNS — LAN only, zero internet',
                  'Every receipt embeds neighbor chain tips at scan time',
                  'Tamper in one node is detectable from any peer archive',
                  'XNWT-CR receipt seals each witness exchange event',
                ].map(item => (
                  <div key={item} className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-yellow-500/70 shrink-0" />
                    <span className="text-foreground/80">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Node diagram */}
            <div className="rounded-2xl border border-yellow-500/20 bg-[#0c0c08] p-8 font-mono text-xs">
              <div className="text-center text-muted-foreground/40 text-[13px] uppercase tracking-widest mb-6">
                Facility LAN · No internet required
              </div>
              <div className="flex items-center justify-around gap-4 mb-6">
                {['pi4-node-01', 'pi4-node-02', 'pi4-node-03'].map((node, i) => (
                  <div key={node} className="flex flex-col items-center gap-2">
                    <motion.div
                      animate={{ boxShadow: ['0 0 0px rgba(234,179,8,0)', '0 0 14px rgba(234,179,8,0.25)', '0 0 0px rgba(234,179,8,0)'] }}
                      transition={{ duration: 2.4, delay: i * 0.8, repeat: Infinity }}
                      className="w-14 h-14 rounded-xl border border-yellow-500/30 bg-yellow-500/8 flex items-center justify-center"
                    >
                      <Cpu className="w-7 h-7 text-yellow-400/80" />
                    </motion.div>
                    <span className="text-yellow-400/60 text-[13px]">{node}</span>
                    <span className="text-muted-foreground/40 text-[13px]">tip: {['d0a6…', 'e1b7…', 'f2c8…'][i]}</span>
                  </div>
                ))}
              </div>
              {/* Witness lines */}
              <div className="text-center space-y-1 text-muted-foreground/50 text-[13px]">
                <div className="flex items-center gap-2 justify-center">
                  <span className="text-yellow-400/50">node-01</span>
                  <Activity className="w-3 h-3 text-yellow-400/30 animate-pulse" />
                  <span>witnesses</span>
                  <Activity className="w-3 h-3 text-yellow-400/30 animate-pulse" />
                  <span className="text-yellow-400/50">node-02, node-03</span>
                </div>
                <div className="flex items-center gap-2 justify-center">
                  <span className="text-yellow-400/50">node-02</span>
                  <Activity className="w-3 h-3 text-yellow-400/30 animate-pulse" />
                  <span>witnesses</span>
                  <Activity className="w-3 h-3 text-yellow-400/30 animate-pulse" />
                  <span className="text-yellow-400/50">node-01, node-03</span>
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-border/20 text-[13px] text-muted-foreground/35 text-center">
                <WifiOff className="w-3 h-3 inline mr-1.5 text-muted-foreground/40" />
                All exchange is LAN-only · XNWT-CR seals each event
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════ CTA */}
      <section className="py-20 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              Ready to prove yours
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              One install. All four mechanisms. Immediate.
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed mb-8 max-w-xl mx-auto">
              SpiderClaw ships with SCHC, AGPP, PHAR, and XNWT built in.
              No additional configuration for the chain. The Air-Gap Proof Package
              generates on the first export command after install.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
              <Link href="/on-prem-deploy"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors">
                <Download className="w-4 h-4" />
                Install SpiderClaw
              </Link>
              <a
                href="/partners/brown-ai"
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/8 px-6 py-3 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/15 transition-colors"
              >
                See the BFS AI Services partner story
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            <SpiderClawPaywallGate label="install command" showInstallToken>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/8 px-4 py-2 text-xs font-mono text-primary/80">
                <Terminal className="w-3.5 h-3.5 text-primary" />
                curl -fsSL https://kojie.works/spiderclaw/install.sh | bash
              </div>
            </SpiderClawPaywallGate>

            {/* Patent note */}
            <p className="mt-8 text-[13px] text-muted-foreground/40 leading-relaxed">
              FAM-PG · SCHC-CR (GP-#605) · AGPP-CR (GP-#606) · PHAR-CR (GP-#607) · XNWT-CR (GP-#608) ·
              PCM-CCCCXCII–CCCCXCV · stage: preparing · Guardian Posse LLC
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
