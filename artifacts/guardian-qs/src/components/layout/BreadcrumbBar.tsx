// BreadcrumbBar.tsx — guardian-qs
// Resolves Home > Section > Page breadcrumb from the current route.
// Sits between the VerificationBar and main content in AppLayout.

import { Link, useLocation, useRoute } from 'wouter';
import { ChevronRight, Home } from 'lucide-react';

// ── Label maps ────────────────────────────────────────────────────────────────

const PAGE_LABELS: Record<string, string> = {
  '/':                    'Hub',
  '/dashboard':           'Dashboard',
  '/intelligence':        'Intelligence',
  '/field-mode':          'Field Mode',
  '/ai-console':          'AI Console',
  '/roles':               'Roles',
  '/projects':            'Projects',
  '/settings':            'Settings',
  '/team':                'Team',
  '/legal':               'Legal',
  // Calculators
  '/calc/alara':          'ALARA Calculator',
  '/calc/marssim':        'MARSSIM Calculator',
  '/calc/dose-rate':      'Dose Rate',
  '/calc/waste-char':     'Waste Characterisation',
  '/calc/survey-unit':    'Survey Unit',
  '/calc/fsr':            'Final Status Report',
  '/calc/unrestricted-use': 'Unrestricted Use',
  '/calc/dcgl':           'DCGL',
  // SpiderClaw / compliance
  '/zeroclaw-compliance': 'SpiderClaw Compliance',
  '/zeroclaw-platforms':  'SpiderClaw Platforms',
  '/cmmc-evidence':       'CMMC Evidence',
  '/security-briefing':   'Security Briefing',
  // Other top-level
  '/hub':                 'Hub',
  '/pcm-cmii':            'PCM · CMII',
  '/pcm-authority-continuity': 'PCM · Authority Continuity',
  '/pcm-blockchain-anchoring': 'PCM · Blockchain Anchoring',
};

// Sub-page labels within a project context
const PROJECT_SUB_LABELS: Record<string, string> = {
  '':                   'Overview',
  'photos':             'Photos',
  'ask':                'Ask AI',
  'measurements':       'Measurements',
  'claims':             'Progress Claims',
  'marssim':            'MARSSIM Survey',
  'alara':              'ALARA Dashboard',
  'timeline':           'Timeline',
  'risk':               'Risk Register',
  'predictive-signals': 'Predictive Signals',
  'issue-log':          'Issue Log',
  'variations':         'Variations',
  'submittals':         'Submittals',
  'rfi-log':            'RFI Log',
  'risk-report':        'Risk Report',
  'report':             'Project Report',
  'loop-datasheets':    'Loop Datasheets',
  'tag-register':       'Tag Register',
  'loop-performance':   'Loop Performance',
  'asset-register':     'Asset Register',
  'work-orders':        'Work Orders',
  'pm-schedules':       'PM Schedules',
  'parts-inventory':    'Parts Inventory',
  'compliance-trail':   'Compliance Trail',
  'oee-dashboard':      'OEE Dashboard',
  'controls':           'Project Controls',
  'cm-vault':           'CM Vault',
  'cybersecurity':      'Cybersecurity',
  'monte-carlo':        'Monte Carlo',
  'supply-chain':       'Supply Chain',
  'intel-notes':        'Intel Notes',
  'baselines':          'Baselines',
  'baseline-compare':   'Baseline Compare',
  'fssr':               'FSSR',
  'rwp':                'Radiation Work Permits',
  'survey-plan':        'Survey Plan',
  'dwp':                'DWP',
  'survey-units':       'Survey Units',
  'hsa':                'HSA Builder',
  'waste-char':         'Waste Char',
  'boq':                'Bill of Quantities',
  'schedule':           'Schedule',
  'evm':                'EVM Dashboard',
  'commissioning':      'Commissioning',
  'handover':           'Handover',
};

function slugToTitle(s: string): string {
  return s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// ── Component ─────────────────────────────────────────────────────────────────

type Crumb = { label: string; href: string };

export function BreadcrumbBar() {
  const [location] = useLocation();

  const [isProjectRoute, projectParams] = useRoute('/projects/:id/:sub*');
  const [isProjectRoot]                 = useRoute('/projects/:id');
  const [isCalcRoute,   calcParams]     = useRoute('/calc/:slug');
  const [isRolesRoute,  rolesParams]    = useRoute('/roles/:slug');

  if (location === '/' || location === '') return null;

  const crumbs: Crumb[] = [{ label: 'Hub', href: '/' }];

  if (isProjectRoute && projectParams) {
    const { id, sub } = projectParams as { id: string; sub?: string };
    crumbs.push({ label: 'Projects', href: '/projects' });
    crumbs.push({ label: `Project ${id.slice(0, 6)}…`, href: `/projects/${id}` });
    if (sub) {
      const subLabel = PROJECT_SUB_LABELS[sub] ?? slugToTitle(sub);
      crumbs.push({ label: subLabel, href: `/projects/${id}/${sub}` });
    }
  } else if (isProjectRoot) {
    crumbs.push({ label: 'Projects', href: '/projects' });
  } else if (isCalcRoute && calcParams) {
    const { slug } = calcParams as { slug: string };
    crumbs.push({ label: 'Calculators', href: '/dashboard' });
    const calcLabel = PAGE_LABELS[`/calc/${slug}`] ?? slugToTitle(slug);
    crumbs.push({ label: calcLabel, href: `/calc/${slug}` });
  } else if (isRolesRoute && rolesParams) {
    const { slug } = rolesParams as { slug: string };
    crumbs.push({ label: 'Roles', href: '/roles' });
    crumbs.push({ label: slugToTitle(slug), href: `/roles/${slug}` });
  } else {
    const label = PAGE_LABELS[location] ?? slugToTitle(location.replace(/^\//, ''));
    crumbs.push({ label, href: location });
  }

  // Only render if there's something to show beyond Hub
  if (crumbs.length <= 1) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="shrink-0 flex items-center gap-1 px-4 md:px-8 h-8 border-b border-border/40 bg-background/60 backdrop-blur-sm overflow-x-auto scrollbar-none"
    >
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <span key={`${crumb.href}-${i}`} className="flex items-center gap-1 shrink-0">
            {i === 0 ? (
              <Link href={crumb.href} className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors">
                <Home className="w-3 h-3" />
              </Link>
            ) : isLast ? (
              <span className="text-[10px] font-mono font-semibold text-foreground/80 max-w-[200px] truncate">
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} className="text-[10px] font-mono text-muted-foreground/55 hover:text-primary transition-colors max-w-[140px] truncate">
                {crumb.label}
              </Link>
            )}
            {!isLast && <ChevronRight className="w-2.5 h-2.5 text-border/50 shrink-0" />}
          </span>
        );
      })}
    </nav>
  );
}
