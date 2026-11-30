// Recruiter management/working styles → Gilbert's Motives cell mapping.
// Each style re-weights the Scorecard's A-ledger, picks a different headline
// metric, and highlights the BEM cell that style's exemplar performer leans on.
// Single source of truth — change weights here, the Scorecard adapts.

export type StyleId = "hunter" | "closer" | "curator" | "operator";

export type BemCell = "Data" | "Instruments" | "Incentives" | "Knowledge" | "Capacity" | "Motives";

export interface Accomplishments {
  verifiedContacts: number;
  totalContacts: number;
  stagedCandidates: number;
  advancedCandidates: number;
  scoutsDefined: number;
  totalRuns: number;
  draftsProduced: number;
}

export interface Behavior {
  apolloCredits: number;
  manualSearchMinutes: number;
  pipelineMinutes: number;
  totalMinutes: number;
  totalCost: number;
}

export interface StyleConfig {
  id: StyleId;
  label: string;
  tagline: string;
  motiveQuote: string;
  bemLever: BemCell;
  weights: {
    verifiedContact: number;
    stagedCandidate: number;
    advancedCandidate: number;
    scoutDefined: number;
    draftProduced: number;
  };
  headline: {
    label: string;
    unit: string;
    compute: (a: Accomplishments, b: Behavior) => number | null;
    format: (v: number) => string;
  };
}

const safe = (num: number, denom: number): number | null => (denom > 0 ? num / denom : null);

export function weightedA(a: Accomplishments, style: StyleConfig): number {
  const w = style.weights;
  return (
    a.verifiedContacts * w.verifiedContact +
    a.stagedCandidates * w.stagedCandidate +
    a.advancedCandidates * w.advancedCandidate +
    a.scoutsDefined * w.scoutDefined +
    a.draftsProduced * w.draftProduced
  );
}

export const STYLES: Record<StyleId, StyleConfig> = {
  hunter: {
    id: "hunter",
    label: "Hunter",
    tagline: "High-volume sourcing. New verified contacts are the win.",
    motiveQuote: "Net-new doors opened per credit spent.",
    bemLever: "Instruments",
    weights: {
      verifiedContact: 5,
      stagedCandidate: 1,
      advancedCandidate: 2,
      scoutDefined: 1,
      draftProduced: 1,
    },
    headline: {
      label: "Contacts per credit",
      unit: "verified / credit",
      compute: (a, b) => safe(a.verifiedContacts, Math.max(1, b.apolloCredits)),
      format: (v) => v.toFixed(2),
    },
  },
  closer: {
    id: "closer",
    label: "Closer",
    tagline: "Relationships and conversions. The hire is the only true accomplishment.",
    motiveQuote: "Advance rate from staged to interview-or-better.",
    bemLever: "Incentives",
    weights: {
      verifiedContact: 1,
      stagedCandidate: 2,
      advancedCandidate: 8,
      scoutDefined: 1,
      draftProduced: 2,
    },
    headline: {
      label: "Advance rate",
      unit: "advanced / staged",
      compute: (a) => safe(a.advancedCandidates, a.stagedCandidates),
      format: (v) => (v * 100).toFixed(0) + "%",
    },
  },
  curator: {
    id: "curator",
    label: "Curator",
    tagline: "Precision over volume. Fewer leads, every one defensible.",
    motiveQuote: "Signal density — share of contacts that clear the bar.",
    bemLever: "Knowledge",
    weights: {
      verifiedContact: 4,
      stagedCandidate: 5,
      advancedCandidate: 6,
      scoutDefined: 3,
      draftProduced: 1,
    },
    headline: {
      label: "Signal density",
      unit: "verified / total contacts",
      compute: (a) => safe(a.verifiedContacts, a.totalContacts),
      format: (v) => (v * 100).toFixed(0) + "%",
    },
  },
  operator: {
    id: "operator",
    label: "Operator",
    tagline: "Engineer the ratio itself. Drive B down for any A.",
    motiveQuote: "Worthy-performance ratio — accomplishments per credit-minute.",
    bemLever: "Data",
    weights: {
      verifiedContact: 3,
      stagedCandidate: 2,
      advancedCandidate: 5,
      scoutDefined: 1,
      draftProduced: 1,
    },
    headline: {
      label: "W · A / B",
      unit: "accomplishment units / credit-minute",
      // Derived from this style's own weights — single source of truth.
      compute: (a, b) => safe(weightedA(a, STYLES.operator), b.totalCost),
      format: (v) => v.toFixed(2),
    },
  },
};

export const STYLE_LIST: StyleConfig[] = [STYLES.operator, STYLES.hunter, STYLES.closer, STYLES.curator];

const STORAGE_KEY = "kojie-talent-scout:recruiter-style";

export function loadStyle(): StyleId {
  if (typeof window === "undefined") return "operator";
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw && raw in STYLES) return raw as StyleId;
  return "operator";
}

export function saveStyle(id: StyleId) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, id);
}
