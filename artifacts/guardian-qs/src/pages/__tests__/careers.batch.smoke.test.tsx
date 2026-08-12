// ── Batch module-integrity smoke — guardian-qs pages/careers ─────────────────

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

describe("guardian-qs pages/careers — module-integrity batch smoke", () => {
  it("careers/index — imports without throwing and exports at least one symbol", async () => {
    const mod = await import(/* @vite-ignore */ `../careers/index.tsx`);
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
