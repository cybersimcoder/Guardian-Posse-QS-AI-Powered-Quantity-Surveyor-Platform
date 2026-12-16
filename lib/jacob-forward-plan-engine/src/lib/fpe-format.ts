// Shared formatting + visual-language helpers for the Forward Plan Engine.

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatCurrency(n?: number | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatNumber(n?: number | null, decimals = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDays(n?: number | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const rounded = Math.round(n);
  return `${rounded} ${Math.abs(rounded) === 1 ? 'day' : 'days'}`;
}

export function formatPercent(n?: number | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${n.toFixed(1)}%`;
}

export function formatIndex(n?: number | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toFixed(2);
}

// HSL triples (no hsl() wrapper) matching the app's chart tokens.
export const HEALTH_HSL: Record<string, string> = {
  green: '150 52% 45%',
  yellow: '38 95% 56%',
  red: '4 72% 55%',
};

export const RISK_HSL: Record<string, string> = {
  low: '150 52% 45%',
  medium: '38 95% 56%',
  high: '24 90% 58%',
  critical: '4 72% 55%',
};

export function healthLabel(status?: string | null): string {
  switch (status) {
    case 'green':
      return 'On Track';
    case 'yellow':
      return 'At Risk';
    case 'red':
      return 'Critical';
    default:
      return 'Unknown';
  }
}

export function riskLabel(level?: string | null): string {
  switch (level) {
    case 'low':
      return 'Low';
    case 'medium':
      return 'Medium';
    case 'high':
      return 'High';
    case 'critical':
      return 'Critical';
    default:
      return 'Unrated';
  }
}

export function indexTone(value?: number | null): 'good' | 'watch' | 'bad' {
  if (value === null || value === undefined || Number.isNaN(value)) return 'watch';
  if (value >= 1.0) return 'good';
  if (value >= 0.92) return 'watch';
  return 'bad';
}

export function toneHsl(tone: 'good' | 'watch' | 'bad'): string {
  if (tone === 'good') return HEALTH_HSL.green;
  if (tone === 'watch') return HEALTH_HSL.yellow;
  return HEALTH_HSL.red;
}

export function projectStatusLabel(status?: string | null): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'completed':
      return 'Completed';
    case 'archived':
      return 'Archived';
    default:
      return status ?? 'Unknown';
  }
}

export const FILE_TYPE_LABELS: Record<string, string> = {
  xer: 'Primavera P6 (.XER)',
  p6xml: 'Primavera P6 (.XML)',
  csv_schedule: 'Schedule CSV',
  csv_cost: 'Cost CSV',
  excel: 'Excel Workbook',
  json: 'JSON',
  wbs: 'WBS Export',
  cobra_backup: 'Cobra Backup (.bkcp / Cobra .bak)',
};

export const EXPORT_FORMAT_LABELS: Record<string, string> = {
  xer: 'Primavera P6 — XER',
  p6xml: 'Primavera P6 — XML',
  cobra_csv: 'Deltek Cobra — CSV',
  cobra_xml: 'Deltek Cobra — XML',
  excel: 'Excel Workbook',
};
