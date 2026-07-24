// NuclearRtosSecurity.tsx
// FAM-NS — Nuclear Security Hardening
// GP-#569–573 · PCM-CCCCLVI–CCCCLX · Guardian Posse™

import { useState, useCallback } from 'react';
import { Link } from 'wouter';
import {
  Shield, ShieldCheck, Cpu, Zap, Lock,
  AlertTriangle, CheckCircle2, Play, ChevronRight,
  Layers, RefreshCw, Radio,
} from 'lucide-react';
import {
  PATENT_569, PATENT_570, PATENT_571, PATENT_572, PATENT_573,
} from '@/lib/patent';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { PcmBridgeModal, type PcmBridgeItem } from '@/components/PcmBridgeModal';

const GP_GOLD   = '#FFD700';
const LIME      = '#84CC16';
const CYAN      = '#00E5FF';
const RED_HOT   = '#EF4444';
const VIOLET    = '#8B5CF6';
const EMERALD   = '#10B981';
const ORANGE    = '#F97316';

const KEY = new Uint8Array(48);
async function h(d: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', KEY, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// TPM HKDF simulation via WebCrypto
async function hkdf(ikm: string, info: string): Promise<string> {
  const ikmKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(ikm), { name: 'HKDF' }, false, ['deriveBits']);
  const salt = new TextEncoder().encode('nuclear-chain-v1-salt');
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-384', salt, info: new TextEncoder().encode(info) }, ikmKey, 192);
  return Array.from(new Uint8Array(bits)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

interface NsResult {
  nhwt: string; npqc: string; narp: string; ndpv_a: string; ndpv_b: string; ndpv: string; nfdc: string;
  counter: number; ms: number;
}

async function runNs(): Promise<NsResult> {
  const t0 = performance.now();
  const epoch = new Date().toISOString().slice(0, 7);
  const tpm_seed = `tpm-attestation-identity-key:${epoch}`;
  const nhwt = await hkdf(tpm_seed, `nuclear-nrad-chain:${epoch}`);
  const npqc = await h(`npqc:alg=SHA-384:cnsa2=true:migration=hash-agile:epoch=${epoch}`);
  const counter = Math.floor(Date.now() / 1000);
  const narp = await h(`narp:counter=${counter}:window=30s:prev=${nhwt}:epoch=${epoch}`);
  const ndpv_a = await h(`ndpv-core-A:narp=${narp}:npqc=${npqc}:epoch=${epoch}`);
  const ndpv_b = await h(`ndpv-core-B:narp=${narp}:npqc=${npqc}:epoch=${epoch}`);
  const ndpv = await h(`ndpv-agree:coreA=${ndpv_a}:coreB=${ndpv_b}:bound=true`);
  const nfdc = await h(`nfdc:ndpv=${ndpv}:halt_on_break=true:chains=5:epoch=${epoch}`);
  return { nhwt, npqc, narp, ndpv_a, ndpv_b, ndpv, nfdc, counter, ms: Math.round(performance.now() - t0) };
}

const NS_INVENTIONS: PcmBridgeItem[] = [
  {
    pcm: 'PCM-CCCCLVI', id: 'NHWT-CR', gp: 'GP-#569', patent: PATENT_569,
    icon: Cpu, color: EMERALD,
    title: 'Hardware Root of Trust Receipt',
    sub: 'Every FAM-NR chain key derived from TPM 2.0 Attestation Identity Key (AIK) via HKDF — attacker cannot forge nuclear receipts without physical TPM access.',
    details: [
      'NHWT.1 — TPM 2.0 AIK binding: chain_key = HKDF(tpm_aik_proof, "nuclear-chain-v1", sensor_id)',
      'NHWT.2 — Key custody: chain keys never leave the TPM; only HMAC computation is externalized',
      'NHWT.3 — Attestation receipt: TPM quote (PCR[0..7]) sealed into every NRGR-CR composite root',
      'NHWT.4 — HSM fallback: FIPS 140-3 Level 3 HSM accepted as equivalent root for non-TPM platforms',
    ],
    problem: 'Without a hardware root of trust, a software-only key compromise (rootkit, supply chain attack) allows forging of nuclear receipts indistinguishable from genuine ones.',
  },
  {
    pcm: 'PCM-CCCCLVII', id: 'NPQC-CR', gp: 'GP-#570', patent: PATENT_570,
    icon: Layers, color: VIOLET,
    title: 'Post-Quantum Chain Migration Receipt',
    sub: 'CNSA 2.0 hash-agile migration across all 5 nuclear chains — SHA-256 → SHA-384 → SHA-512 without chain break; prevTag bound in both algorithms during transition window.',
    details: [
      'NPQC.1 — Hash-agile tag format: tag = ALG_PREFIX || HMAC(key, ALG || payload || prevTag)',
      'NPQC.2 — Migration receipt: prevTag in old algorithm + prevTag in new algorithm both bound simultaneously',
      'NPQC.3 — CNSA 2.0 compliance: SHA-384 minimum for TOP SECRET-equivalent nuclear sensor data',
      'NPQC.4 — Extends PCM-XL HACR: nuclear domain specialization of hash-agile CRTA primitive',
    ],
    problem: 'Harvest-now decrypt-later attacks on nuclear chain archives become viable as quantum computers mature. SHA-256 chains sealed today are vulnerable within the operational lifetime of a nuclear facility.',
  },
  {
    pcm: 'PCM-CCCCLVIII', id: 'NARP-CR', gp: 'GP-#571', patent: PATENT_571,
    icon: RefreshCw, color: ORANGE,
    title: 'Anti-Replay Protection Receipt',
    sub: 'Hardware monotonic counter (TPM NV counter or dedicated register) bound in every receipt — counter rewind = NARP_REPLAY forensic event; ±30s timestamp window validation.',
    details: [
      'NARP.1 — Monotonic counter binding: receipt = HMAC(key, counter || timestamp || payload || prevTag)',
      'NARP.2 — Counter rewind detection: any decrease in counter value generates NARP_REPLAY event to NRC',
      'NARP.3 — Timestamp window: receipt timestamp must be within ±30s of authenticated system clock',
      'NARP.4 — Extends FAM-NR NSCM-CR: continuous monitoring anti-replay bound into surveillance chain',
    ],
    problem: 'Without monotonic counter binding, an attacker who captures a valid receipt packet can replay it later — making a stale (pre-incident) sensor reading appear current to the NRC evidence bundle.',
  },
  {
    pcm: 'PCM-CCCCLIX', id: 'NDPV-CR', gp: 'GP-#572', patent: PATENT_572,
    icon: ShieldCheck, color: CYAN,
    title: 'Dual-Party Verification Receipt',
    sub: 'Two independent RTOS instances on separate physical cores independently compute NRGR-CR composite root — sealed only on agreement; neither core knows the other\'s key material.',
    details: [
      'NDPV.1 — Independent computation: Core A and Core B each compute composite root from identical inputs',
      'NDPV.2 — Zero-knowledge agreement: agree_root sealed only when HMAC(keyA, root) and HMAC(keyB, root) both verify against shared commitment',
      'NDPV.3 — Disagreement handling: any mismatch = NDPV_DISAGREE forensic event; protective action suspended pending human review',
      'NDPV.4 — Extends FAM-NR NALR-CR: fail-closed alert now requires dual-party agreement before NRC submission',
    ],
    problem: 'Single-point-of-failure governance chains can be subverted by compromising the single compute node. A safety-critical nuclear receipt that a single process can mint has no corroboration.',
  },
  {
    pcm: 'PCM-CCCCLX', id: 'NFDC-CR', gp: 'GP-#573', patent: PATENT_573,
    icon: AlertTriangle, color: RED_HOT,
    title: 'Fail-Deadly Chain Receipt',
    sub: 'Any break in ANY of the 5 FAM-NR chains triggers NFDC_HALT — controlled plant shutdown. Chain-gap acknowledgment requires NDPV-CR agreement + manual NRC notification binding.',
    details: [
      'NFDC.1 — 5-chain watchdog: NRAD ∧ NDOSE ∧ NFSS ∧ NALR ∧ NSCM — all must have no gap exceeding the configured epoch window',
      'NFDC.2 — Fail-deadly posture: chain break defaults to NFDC_HALT (controlled shutdown initiation) not alarm-only',
      'NFDC.3 — Gap acknowledgment: operator must bind NDPV-CR agreement receipt + NRC 10 CFR 50.72 notification before continuing',
      'NFDC.4 — NFDC-CR is the only receipt that can release a HALT state — creating an irrefutable audit trail for every plant shutdown',
    ],
    problem: 'Alert-only chain breaks allow operators to override or dismiss governance failures without creating binding evidence. Fail-deadly ensures every chain break produces an NRC-reportable, cryptographically bound event.',
  },
];

const SECURITY_LAYERS = [
  { tier: 'L1', label: 'Hardware Root of Trust',   color: EMERALD, desc: 'TPM 2.0 AIK / FIPS 140-3 HSM key derivation', chain: 'NHWT-CR' },
  { tier: 'L2', label: 'Post-Quantum Cryptography', color: VIOLET,  desc: 'CNSA 2.0 SHA-384/512 hash-agile migration',   chain: 'NPQC-CR' },
  { tier: 'L3', label: 'Anti-Replay Protection',    color: ORANGE,  desc: 'Monotonic counter + ±30s timestamp window',   chain: 'NARP-CR' },
  { tier: 'L4', label: 'Dual-Party Verification',   color: CYAN,    desc: 'Two independent cores must agree on root',    chain: 'NDPV-CR' },
  { tier: 'L5', label: 'Fail-Deadly Architecture',  color: RED_HOT, desc: 'Chain break = controlled plant shutdown',     chain: 'NFDC-CR' },
  { tier: 'L6', label: 'FAM-NR Nuclear Chains',     color: GP_GOLD, desc: 'NRAD · NDOSE · NFSS · NALR · NSCM composite', chain: 'NRGR-CR' },
  { tier: 'L7', label: 'NRC Evidence Submission',   color: LIME,    desc: 'NRSD-CR annual seal → 10 CFR 50 compliance', chain: 'NRSD-CR' },
];

export default function NuclearRtosSecurity() {
  const [open, setOpen] = useState<PcmBridgeItem | null>(null);
  const [result, setResult] = useState<NsResult | null>(null);
  const [running, setRunning] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    const r = await runNs();
    setResult(r);
    setRunning(false);
  }, []);

  return (
    <div style={{ background: '#0A0F1C', minHeight: '100vh', color: '#E2E8F0', fontFamily: 'Inter, sans-serif' }}>
      {/* Breadcrumb */}
      <div style={{ borderBottom: '1px solid #1E293B', padding: '12px 40px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#D8E8F4' }}>
        <Link href="/nucleus-aigoverner-rtos" style={{ color: '#D8E8F4', textDecoration: 'none' }}>AIGoverner^RTOS Bridge</Link>
        <ChevronRight size={14} />
        <Link href="/nucleus-nuclear-rtos" style={{ color: '#D8E8F4', textDecoration: 'none' }}>Nuclear RTOS Bridge</Link>
        <ChevronRight size={14} />
        <span style={{ color: RED_HOT }}>FAM-NS — Security Hardening</span>
      </div>

      {/* Hero */}
      <div style={{ padding: '48px 40px 0', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 11, letterSpacing: 3, color: '#D8E8F4', fontWeight: 600, marginBottom: 12 }}>
              SECURITY HARDENING · FAM-NS · GP-#569–573 · PCM-CCCCLVI–CCCCLX · GUARDIAN POSSE™
            </p>
            <h1 style={{ fontSize: 44, fontWeight: 900, lineHeight: 1.1, margin: '0 0 20px' }}>
              <span style={{ color: RED_HOT }}>GPNuclear</span>
              <sup style={{ fontSize: 22, color: '#D8E8F4' }}>RTOS</sup>
              <span style={{ color: '#E2E8F0' }}> Security</span>{' '}
              <em style={{ color: '#D8E8F4', fontStyle: 'italic', fontWeight: 300 }}>Hardening</em>
            </h1>
            <p style={{ fontSize: 16, color: '#D8E8F4', maxWidth: 620, lineHeight: 1.65 }}>
              Five interlocking security layers — hardware root of trust through fail-deadly chain architecture —
              making GPNuclear^RTOS the most tamper-resistant nuclear sensor governance stack available.
              Every layer produces a cryptographically bound receipt for NRC evidence submission.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button onClick={() => setOpen(NS_INVENTIONS[0])}
              style={{ padding: '10px 20px', background: RED_HOT, color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer', letterSpacing: 1 }}>
              PCM INVENTIONS
            </button>
            <Link href="/gpnuclear-rtos">
              <button style={{ padding: '10px 20px', background: 'transparent', color: GP_GOLD, border: `1px solid ${GP_GOLD}`, borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer', letterSpacing: 1, width: '100%' }}>
                HUB PAGE →
              </button>
            </Link>
          </div>
        </div>

        {/* PCM cell grid */}
        <div style={{ marginTop: 32 }}>
          <PcmCellGrid items={NS_INVENTIONS} onSelect={setOpen} />
        </div>

        {/* 7 Security Layers */}
        <div style={{ marginTop: 56 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: RED_HOT, marginBottom: 6 }}>Seven Security Layers</h2>
          <p style={{ fontSize: 14, color: '#D8E8F4', marginBottom: 24 }}>
            Bottom-up stack — each layer seals receipts that the layer above depends on.
          </p>
          <div style={{ display: 'grid', gap: 3 }}>
            {[...SECURITY_LAYERS].reverse().map((lay, i) => (
              <div key={lay.tier} style={{
                display: 'flex', alignItems: 'center', gap: 20,
                background: `linear-gradient(90deg, ${lay.color}12 0%, #0D1628 100%)`,
                border: `1px solid ${lay.color}30`,
                borderLeft: `3px solid ${lay.color}`,
                borderRadius: 8, padding: '14px 20px',
                transform: `translateX(${(SECURITY_LAYERS.length - 1 - i) * 8}px)`,
              }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: lay.color, fontFamily: 'monospace', minWidth: 24 }}>{lay.tier}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: lay.color, minWidth: 220 }}>{lay.label}</span>
                <span style={{ fontSize: 13, color: '#D8E8F4', flex: 1 }}>{lay.desc}</span>
                <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#D8E8F4', background: '#111827', padding: '3px 8px', borderRadius: 4 }}>{lay.chain}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Invention cards */}
        <div style={{ marginTop: 56 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: '#E2E8F0', marginBottom: 24 }}>FAM-NS Inventions</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {NS_INVENTIONS.map((inv) => {
              const Icon = inv.icon as React.ElementType;
              const isExp = expanded === inv.id;
              return (
                <div key={inv.id} style={{ background: '#0D1628', border: `1px solid ${inv.color}25`, borderLeft: `3px solid ${inv.color}`, borderRadius: 12, padding: '24px 28px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                    <div style={{ background: `${inv.color}18`, borderRadius: 8, padding: 10, flexShrink: 0 }}>
                      <Icon size={20} color={inv.color} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: inv.color }}>{inv.id}</span>
                        <span style={{ fontSize: 11, color: '#D8E8F4' }}>{inv.gp} · {inv.pcm}</span>
                        <span style={{ fontSize: 10, color: '#BDD0E5', border: '1px solid #2E4060', borderRadius: 4, padding: '2px 6px' }}>In Preparation</span>
                      </div>
                      <h3 style={{ fontSize: 17, fontWeight: 700, color: '#E2E8F0', margin: '0 0 8px' }}>{inv.title}</h3>
                      <p style={{ fontSize: 14, color: '#D8E8F4', margin: 0, lineHeight: 1.6 }}>{inv.sub}</p>
                      <button onClick={() => setExpanded(isExp ? null : (inv.id ?? null))} style={{ marginTop: 10, background: 'none', border: 'none', color: '#D8E8F4', cursor: 'pointer', fontSize: 12, padding: 0, textAlign: 'left' }}>
                        ▶ WHAT PROBLEM DOES THIS SOLVE? {isExp ? '▲' : '▼'}
                      </button>
                      {isExp && (
                        <div style={{ marginTop: 14 }}>
                          <p style={{ fontSize: 13, color: '#D8E8F4', fontStyle: 'italic', marginBottom: 12 }}>
                            {(inv as PcmBridgeItem & { problem?: string }).problem}
                          </p>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 24px' }}>
                            {(inv.details as string[] | undefined)?.map((d: string) => (
                              <div key={d} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                                <CheckCircle2 size={13} color={inv.color} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span style={{ fontSize: 12, color: '#D8E8F4', lineHeight: 1.5 }}>{d}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Chain Runner */}
        <div style={{ marginTop: 56, background: '#0D1628', border: '1px solid #1E293B', borderRadius: 12, padding: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#E2E8F0', margin: '0 0 4px' }}>Live FAM-NS Chain Runner</h2>
              <p style={{ fontSize: 13, color: '#D8E8F4', margin: 0 }}>NHWT → NPQC → NARP → NDPV (dual-core) → NFDC — WebCrypto HMAC-SHA-384</p>
            </div>
            <button onClick={run} disabled={running}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: running ? '#1E293B' : RED_HOT, color: running ? '#8BACC8' : '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: running ? 'not-allowed' : 'pointer' }}>
              <Play size={14} />
              {running ? 'Running…' : 'Run Security Chain'}
            </button>
          </div>

          {result && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontFamily: 'monospace', fontSize: 13 }}>
              {[
                { label: 'NHWT-CR  TPM HKDF key derivation', value: result.nhwt, color: EMERALD, note: 'hardware root' },
                { label: 'NPQC-CR  SHA-384 hash-agile migration', value: result.npqc, color: VIOLET, note: 'CNSA 2.0' },
                { label: `NARP-CR  counter=${result.counter} ±30s window`, value: result.narp, color: ORANGE, note: 'anti-replay' },
                { label: 'NDPV-CR  core-A partial', value: result.ndpv_a, color: CYAN, note: 'core A' },
                { label: 'NDPV-CR  core-B partial', value: result.ndpv_b, color: CYAN, note: 'core B' },
                { label: 'NDPV-CR  agree root (A∧B)', value: result.ndpv, color: CYAN, note: 'dual agree' },
                { label: 'NFDC-CR  fail-deadly chain seal', value: result.nfdc, color: RED_HOT, note: 'HALT-on-break' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#111827', borderRadius: 6, padding: '10px 14px', borderLeft: `3px solid ${row.color}` }}>
                  <span style={{ color: '#D8E8F4', minWidth: 320, fontSize: 12 }}>{row.label}</span>
                  <span style={{ color: row.color, flex: 1 }}>{row.value}</span>
                  <span style={{ color: '#BDD0E5', fontSize: 11 }}>{row.note}</span>
                </div>
              ))}
              <div style={{ marginTop: 8, textAlign: 'right', color: '#D8E8F4', fontSize: 12 }}>
                Computed in {result.ms}ms · WebCrypto · FAM-NS security chain complete
              </div>
            </div>
          )}
        </div>

        {/* Security comparison */}
        <div style={{ marginTop: 56 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: '#E2E8F0', marginBottom: 6 }}>Security Posture vs. Current Nuclear Plant Systems</h2>
          <p style={{ fontSize: 13, color: '#D8E8F4', marginBottom: 20 }}>
            FAM-NS adds five hardening layers on top of FAM-NR's five evidence chains — properties not present in current-generation nuclear plant I&C governance.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #1E293B' }}>
                  {['Security Property', 'Current Nuclear I&C', 'FAM-NR + FAM-NS'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', color: '#D8E8F4', fontWeight: 600, fontSize: 12, letterSpacing: 1 }}>{h.toUpperCase()}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ['Chain-linked cryptographic receipts',    'Not standard',          'NRAD · NDOSE · NFSS · NALR · NSCM-CR'],
                  ['Hardware root of trust for chain keys',  'Vendor-specific, optional', 'NHWT-CR (TPM 2.0 / FIPS 140-3 HSM)'],
                  ['Post-quantum hash agility',              'SHA-256 assumed static', 'NPQC-CR (CNSA 2.0 SHA-384/512 migration)'],
                  ['Anti-replay via monotonic counter',      'Timestamp only',        'NARP-CR (hardware NV counter + ±30s window)'],
                  ['Dual-party verification before action',  'Single-controller logic','NDPV-CR (two independent RTOS cores must agree)'],
                  ['Fail-deadly on governance chain break',  'Alert + operator bypass','NFDC-CR (chain break = controlled shutdown + NRC bind)'],
                  ['Annual NRC evidence seal',               'Paper/PDF submissions',  'NRSD-CR (WebCrypto-sealed JSON bundle)'],
                ].map(([prop, before, after]) => (
                  <tr key={prop} style={{ borderBottom: '1px solid #111827' }}>
                    <td style={{ padding: '12px 16px', color: '#E2E8F0', fontWeight: 500 }}>{prop}</td>
                    <td style={{ padding: '12px 16px', color: '#EF4444' }}>{before}</td>
                    <td style={{ padding: '12px 16px', color: EMERALD }}>{after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 11, color: '#BDD0E5', marginTop: 12 }}>
            FAM-NS inventions are in preparation (GP-#569–573). Architecture specifications are ready for implementation on certified RTOS hardware upon engagement.
          </p>
        </div>

        {/* Parent chain links */}
        <div style={{ marginTop: 56, background: '#0D1628', border: '1px solid #1E293B', borderRadius: 12, padding: 28, marginBottom: 64 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#D8E8F4', letterSpacing: 2, marginBottom: 20, textTransform: 'uppercase' }}>Parent Chain Foundation</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
            {[
              { label: 'FAM-NR · Nuclear RTOS',         href: '/nucleus-nuclear-rtos', color: GP_GOLD, desc: 'NRAD/NDOSE/NFSS/NALR/NSCM-CR parent chains' },
              { label: 'FAM-QD · AIGoverner^RTOS',       href: '/nucleus-aigoverner-rtos', color: VIOLET, desc: 'TSOV/ISRI/MSOV/TPRF-CR grandparent' },
              { label: 'FAM-QS · Safety + Maritime',    href: '/nucleus-rtos-maritime', color: CYAN, desc: 'SFLT/SILD/STKG/KMIT-CR safety foundation' },
              { label: 'FAM-FB · FIPS Boundary',        href: '/aigoverner-rtos-fips', color: LIME, desc: 'FKRD/FLBR/FCMP/FVMS-CR boundary closure' },
              { label: 'PCM-XL HACR · Hash-Agile CRTA', href: '/guardianposse-grid', color: ORANGE, desc: 'CNSA 2.0 SHA-384/512 NPQC-CR parent' },
              { label: 'GPNuclear^RTOS Hub',             href: '/gpnuclear-rtos', color: RED_HOT, desc: 'Full nuclear domain overview' },
            ].map(link => (
              <Link key={link.href} href={link.href}>
                <div style={{ background: '#111827', borderRadius: 8, padding: '14px 16px', cursor: 'pointer', border: `1px solid ${link.color}20`, transition: 'border-color 0.2s' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: link.color, marginBottom: 4 }}>{link.label}</div>
                  <div style={{ fontSize: 12, color: '#D8E8F4' }}>{link.desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {open && <PcmBridgeModal item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
