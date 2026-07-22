// BreadcrumbBar.tsx — atombeam-grid
// Thin breadcrumb row injected into the fixed header.
// Resolves Home > Category > Page for every route automatically.

import { Link, useLocation } from 'wouter';
import { ChevronRight, Home } from 'lucide-react';

// ── Label map ─────────────────────────────────────────────────────────────────
// Maps path → human label for the leaf node.
// Unknown paths fall back to slug→title-case auto-format.

const PAGE_LABELS: Record<string, string> = {
  // VeriGate
  '/verigate':                      'VeriGate',
  '/verigate-integration':          'Integration',
  '/verigate-atombeam':             'AtomBeam Gate',
  '/verigate-first-use-case':       'First Use Case',
  '/verigate-image':                'Image Governance',
  '/verigate-video':                'Video Governance',
  '/zeroclaw':                      'ZeroClaw',
  '/zeroclaw-compliance':           'Compliance Gate',
  '/zeroclaw-platforms':            'Platforms',
  '/zeroclaw-lite':                 'ZeroClaw Lite',
  // Nucleus Codec
  '/neurpac-how-it-works':          'Nucleus Codec',
  '/neurpac-telemetry':             'Telemetry',
  '/neurpac-testbed':               'PCM Testbed',
  '/neurpac-deployment':            'Deployment Evidence',
  '/neurpac-first-use-case':        'First Use Case',
  '/rtospcm':                       'RTOS PCM',
  '/rtos-compliance':               'RTOS Compliance',
  '/nuclear-telemetry':             'Nuclear Telemetry',
  '/nuclear-cap':                   'Nuclear CAP',
  // AI Governer
  '/ai-governer':                   'AI Governer',
  '/ai-governer-cyber':             'Cyber Governance',
  '/aigoverner-rtos':               'RTOS Testbed',
  '/aigoverner-rtos-maritime':      'RTOS Maritime',
  '/aigoverner-governance':         'Governance Layer',
  // Nucleus
  '/nucleus':                       'Nucleus',
  '/nucleus-aigoverner-rtos':       'AI Governer RTOS',
  '/nucleus-rtos-sdk':              'RTOS SDK',
  '/nucleus-rtos-maritime':         'RTOS Maritime',
  '/nucleus-llm-governance':        'LLM Governance',
  '/nucleus-ai-integrity':          'AI Integrity',
  '/nucleus-multi-agent':           'Multi-Agent Trust',
  '/nucleus-local-agent':           'Local Agent',
  '/nucleus-retro-gov':             'Retroactive Gov.',
  '/nucleus-continuous-gov':        'Continuous Gov.',
  '/nucleus-supply-chain':          'Supply Chain',
  '/nucleus-post-quantum':          'Post-Quantum',
  '/nucleus-deployment-auth':       'Deploy Auth',
  '/nucleus-federated-gov':         'Federated Gov.',
  '/nucleus-zk-proofs':             'ZK Proofs',
  '/nucleus-video-codec':           'Video Codec',
  '/nucleus-image-gov':             'Image Gov.',
  '/nucleus-human-oversight':       'Human Oversight',
  '/nucleus-embedded-ai':           'Embedded AI',
  '/nucleus-cybersecurity':         'Cybersecurity',
  '/nucleus-full-chain-core':       'Full-Chain Core',
  '/nucleus-full-chain-extended':   'Full-Chain Extended',
  '/nucleus-change-control':        'Change Control',
  '/nucleus-incident-mgmt':         'Incident Mgmt',
  '/nucleus-ai-gov-chain':          'AI Gov Chain',
  '/nucleus-drone-isr-gov':         'Drone ISR Gov.',
  '/nucleus-maritime-gov':          'Maritime Gov.',
  '/nucleus-vr-domain-gov':         'VR Domain Gov.',
  '/nucleus-isr-intel-gov':         'ISR Intel Gov.',
  '/nucleus-cross-domain-ops':      'Cross-Domain Ops',
  '/nucleus-ot-ai-command':         'OT / AI Command',
  '/nucleus-watchdog-gov':          'Watchdog Gov.',
  '/nucleus-physics-ai':            'Physics AI',
  '/nucleus-distributed-legal':     'Distributed Legal',
  // Domain hubs
  '/laser-photonics':               'Laser / Photonics',
  '/ot-ai-command':                 'OT / AI Command',
  '/watchdog-governance':           'Watchdog Governance',
  '/physics-informed-ai':           'Physics-Informed AI',
  '/spectral-pcm':                  'Spectral PCM',
  '/maritime':                      'Maritime',
  '/drone-isr':                     'Drone / ISR',
  '/satellite-telemetry':           'Satellite Telemetry',
  '/ot-compliance-l2':              'OT Compliance L2',
  '/ot-network-defense':            'OT Network Defense',
  // Evidence / compliance
  '/cmmc-evidence':                  'CMMC Evidence',
  '/offline-compliance-chain':       'Offline Compliance Chain',
  '/ai-governance-evidence':        'AI Governance Evidence',
  '/lifecycle-evidence-spine':      'Lifecycle Evidence',
  '/config-mgmt-evidence':          'Config Mgmt',
  '/incident-response-evidence':    'Incident Response',
  '/governance-spine':              'Governance Spine',
  '/readiness':                     'Readiness',
  '/accreditation':                 'Accreditation',
  '/cmii-vault':                    'CMII Vault',
  // Platform
  '/team':                          'Team',
  '/contact':                       'Contact',
  '/exec-deck':                     'Executive Deck',
  '/roi':                           'ROI Calculator',
  '/architecture':                  'Architecture',
  '/whitepaper':                    'Whitepaper',
  '/legal-verify':                  'Legal Verify',
};

// ── Category prefixes ─────────────────────────────────────────────────────────
// For leaf pages, detect the parent category by prefix.
// Longer prefixes must come BEFORE shorter ones.

interface Category { label: string; href: string }

const CATEGORY_PREFIXES: Array<{ prefix: string } & Category> = [
  { prefix: '/aigoverner-rtos-maritime', label: 'AI Governer', href: '/ai-governer' },
  { prefix: '/aigoverner-rtos',          label: 'AI Governer', href: '/ai-governer' },
  { prefix: '/aigoverner-governance',    label: 'AI Governer', href: '/ai-governer' },
  { prefix: '/ai-governer-cyber',        label: 'AI Governer', href: '/ai-governer' },
  { prefix: '/ai-governer',             label: 'AI Governer', href: '/ai-governer' },
  { prefix: '/nucleus-aigoverner',       label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-rtos',             label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-llm',              label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-ai',              label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-multi',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-local',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-retro',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-continuous',      label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-supply',          label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-post',            label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-deployment',      label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-federated',       label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-zk',             label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-video',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-image',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-human',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-embedded',        label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-cyber',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-full',            label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-change',          label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-incident',        label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-drone',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-maritime',        label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-vr',              label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-isr',             label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-cross',           label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-ot',              label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-watchdog',        label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-physics',         label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus-distributed',     label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/nucleus',                 label: 'Nucleus',     href: '/nucleus' },
  { prefix: '/verigate-',              label: 'VeriGate',    href: '/verigate' },
  { prefix: '/zeroclaw-',              label: 'ZeroClaw',    href: '/zeroclaw' },
  { prefix: '/neurpac-',               label: 'Nucleus Codec',     href: '/neurpac-how-it-works' },
  { prefix: '/nuclear-',               label: 'Nuclear',     href: '/nuclear-telemetry' },
  { prefix: '/rtos',                   label: 'RTOS',        href: '/rtospcm' },
  { prefix: '/ot-',                    label: 'OT / ICS',    href: '/ot-compliance-l2' },
  { prefix: '/pcm-',                   label: 'PCM Evidence',href: '/cmmc-evidence' },
  { prefix: '/laser-',                 label: 'Photonics',   href: '/laser-photonics' },
  { prefix: '/lifecycle-',             label: 'Lifecycle',   href: '/lifecycle-evidence-spine' },
  { prefix: '/cmmc-',                  label: 'CMMC',        href: '/cmmc-evidence' },
  { prefix: '/ai-governance',          label: 'AI Governance',href: '/ai-governance-evidence' },
];

// ── Slug formatter ────────────────────────────────────────────────────────────

function slugToTitle(slug: string): string {
  return slug
    .replace(/^\//, '')
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ── Crumb resolver ────────────────────────────────────────────────────────────

type Crumb = { label: string; href: string };

function resolveCrumbs(path: string): Crumb[] {
  if (path === '/' || path === '') return [];

  const label = PAGE_LABELS[path] ?? slugToTitle(path);

  // Find parent category
  const cat = CATEGORY_PREFIXES.find(c => path.startsWith(c.prefix) && path !== c.href);

  const crumbs: Crumb[] = [{ label: 'Home', href: '/' }];

  if (cat && cat.href !== path) {
    const catLabel = PAGE_LABELS[cat.href] ?? cat.label;
    crumbs.push({ label: catLabel, href: cat.href });
  }

  crumbs.push({ label, href: path });
  return crumbs;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function BreadcrumbBar() {
  const [location] = useLocation();

  const crumbs = resolveCrumbs(location);
  if (crumbs.length <= 1) return null; // hide on home

  return (
    <div className="hidden md:flex items-center gap-1 h-7 border-t border-border/15 bg-background/40 px-6 overflow-x-auto scrollbar-none">
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <span key={crumb.href} className="flex items-center gap-1 shrink-0">
            {i === 0 ? (
              <Link href={crumb.href} className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground transition-colors">
                <Home className="w-2.5 h-2.5" />
              </Link>
            ) : isLast ? (
              <span className="text-[10px] font-mono font-semibold text-foreground/80 truncate max-w-[220px]">
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} className="text-[10px] font-mono text-muted-foreground/60 hover:text-muted-foreground transition-colors truncate max-w-[160px]">
                {crumb.label}
              </Link>
            )}
            {!isLast && <ChevronRight className="w-2.5 h-2.5 text-border/60 shrink-0" />}
          </span>
        );
      })}
    </div>
  );
}
