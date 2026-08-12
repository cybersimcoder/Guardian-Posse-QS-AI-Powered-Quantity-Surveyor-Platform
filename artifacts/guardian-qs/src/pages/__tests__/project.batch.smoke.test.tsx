// ── Batch module-integrity smoke — guardian-qs pages/project ─────────────────
// Each test dynamically imports one project sub-page and asserts it exports
// at least one symbol without throwing at import time.

import { describe, it, expect, vi } from "vitest";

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
  SignedIn:      () => null,
  SignedOut:     ({ children }: any) => children,
  UserButton:    () => null,
}));
vi.mock("framer-motion", () => ({
  motion: new Proxy({}, { get: (_t, tag) => (p: any) => p.children ?? null }),
  AnimatePresence: ({ children }: any) => children,
  useAnimation:    () => ({ start: vi.fn() }),
  useInView:       () => false,
}));

const PROJECT_PAGES = [
  "alara",
  "ask",
  "asset-register",
  "baseline-compare",
  "baselines",
  "char-survey",
  "claims",
  "cm-vault",
  "compliance-trail",
  "contingency-plan",
  "controls",
  "cybersecurity",
  "dwp",
  "enclave",
  "fssr",
  "hsa",
  "index",
  "intel-notes",
  "issue-log",
  "llrw-manifest",
  "loop-datasheets",
  "loop-performance",
  "marssim",
  "measurements",
  "monte-carlo",
  "monthly-report",
  "oee-dashboard",
  "parts-inventory",
  "pcm-cmii",
  "pcm-spine",
  "photos",
  "pm-schedules",
  "predictive-signals",
  "remediation-verify",
  "restricted-release",
  "rfi-log",
  "risk-report",
  "risk",
  "rp-annual-report",
  "rwp",
  "submittals",
  "supply-chain",
  "survey-plan",
  "survey-units",
  "tag-register",
  "variations",
  "waste-char",
  "work-orders",
];

describe("guardian-qs pages/project — module-integrity batch smoke", () => {
  for (const name of PROJECT_PAGES) {
    it(`project/${name} — imports without throwing and exports at least one symbol`, async () => {
      const mod = await import(/* @vite-ignore */ `../project/${name}.tsx`);
      expect(typeof mod).toBe("object");
      expect(Object.keys(mod).length).toBeGreaterThan(0);
    });
  }
});
