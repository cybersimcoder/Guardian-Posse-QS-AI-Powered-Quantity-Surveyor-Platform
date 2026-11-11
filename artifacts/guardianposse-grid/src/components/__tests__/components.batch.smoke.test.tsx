// ── Batch module-integrity smoke tests — guardianposse-grid components ─────────────
//
// Each test dynamically imports one component module and asserts:
//   1. The import does not throw.
//   2. The module exports at least one symbol.
//
// This catches import-time crashes (bad enum references, top-level await throws,
// missing peer-module, etc.) before any runtime scenario tests.

import { describe, it, expect, vi } from "vitest";

// ── Shared mock stubs ────────────────────────────────────────────────────────
// Components reference wouter, Clerk, and motion — stub the minimal surface.

vi.mock("wouter", () => ({
  useLocation: () => ["/", vi.fn()],
  useRoute:    () => [false, {}],
  Link:        ({ children }: any) => children,
  Route:       ({ children }: any) => children,
  Switch:      ({ children }: any) => children,
}));

vi.mock("@clerk/clerk-react", () => ({
  useUser:      () => ({ isSignedIn: false, user: null }),
  useAuth:      () => ({ isSignedIn: false, getToken: vi.fn() }),
  SignInButton:  ({ children }: any) => children,
  SignedIn:      ({ children }: any) => null,
  SignedOut:     ({ children }: any) => children,
  UserButton:    () => null,
}));

vi.mock("framer-motion", () => ({
  motion: new Proxy({}, { get: (_t, tag) => (p: any) => p.children ?? null }),
  AnimatePresence: ({ children }: any) => children,
  useAnimation: () => ({ start: vi.fn() }),
  useInView: () => false,
}));

// ── Utility ──────────────────────────────────────────────────────────────────

async function importComponent(path: string) {
  const mod = await import(/* @vite-ignore */ path);
  return mod;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

const COMPONENTS = [
  "AuditLogExportModal",
  "DoeEdgeAiModal",
  "DoeHubModal",
  "DoeMintPiModal",
  "DoePiTelemetryModal",
  "AIGovAmbient",
  "AiGovernanceSection",
  "Architecture",
  "BreadcrumbBar",
  "Calculator",
  "ChainPageHero",
  "Comparison",
  "ComplianceTerminal",
  "CtaBand",
  "DataCenterPsaModal",
  "DCPipeline",
  "DCReadinessCalculator",
  "DeploymentShowcaseModal",
  "DeploymentStack",
  "DonateButton",
  "DronesCertPipeline",
  "DroneSwarmModal",
  "Ecosystem",
  "Explainer",
  "Faq",
  "FeaturedArticle",
  "GpAiBrandBar",
  "GpStackModal",
  "Header",
  "Hero",
  "InnovationModal",
  "IPNotice",
  "LandingModal",
  "LatencyPath",
  "LegalPosture",
  "LiveProductCta",
  "MaritimeCertPosture",
  "MaritimeReadiness",
  "Markets",
  "PageMeta",
  "PatentPortfolio",
  "PcmBridgeModal",
  "PcmCellGrid",
  "PiGovernanceModal",
  "ProofMetrics",
  "RelayPulse",
  "RungBadge",
  "ScrollReveal",
  "SDAProof",
  "SecurityBenefit",
  "SignInPromptModal",
  "SpiderClawPaywallGate",
  "SpiderClawWorkModal",
  "UseCases",
  "ValidationMethod",
  "VcrDataCenterModal",
  "VcrEdgePiModal",
  "VcrGrandmasHouseModal",
  "VcrSpaceLaserModal",
  "VerigateSolution",
  "VerticalSectorHero",
  "VerticalSwitcher",
  "Visualizer",
];

describe("guardianposse-grid components — module-integrity batch smoke", () => {
  for (const name of COMPONENTS) {
    it(`${name} — imports without throwing and exports at least one symbol`, async () => {
      const mod = await importComponent(`../${name}.tsx`);
      expect(typeof mod).toBe("object");
      expect(Object.keys(mod).length).toBeGreaterThan(0);
    });
  }
});
