// ── Batch module-integrity smoke — guardian-qs pages/partners ─────────────────
// Tests that each partner page imports without throwing and exports a component.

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

const PARTNER_PAGES = [
  "brown-ai",
  "nls",
  "whitelabel-policy",
  "whitelabel-program",
];

describe("guardian-qs pages/partners — module-integrity batch smoke", () => {
  for (const name of PARTNER_PAGES) {
    it(`${name} — imports without throwing and exports at least one symbol`, async () => {
      const mod = await import(/* @vite-ignore */ `../partners/${name}.tsx`);
      expect(typeof mod).toBe("object");
      expect(Object.keys(mod).length).toBeGreaterThan(0);
    });
  }
});
