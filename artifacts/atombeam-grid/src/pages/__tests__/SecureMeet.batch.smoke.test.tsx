// ── Batch module-integrity smoke — atombeam-grid SecureMeet pages ─────────────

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

describe("atombeam-grid pages/SecureMeet — module-integrity batch smoke", () => {
  it("SecureMeet/Landing — imports without throwing", async () => {
    const mod = await import(/* @vite-ignore */ "../SecureMeet/Landing.tsx");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });

  it("SecureMeet/PreJoin — imports without throwing", async () => {
    const mod = await import(/* @vite-ignore */ "../SecureMeet/PreJoin.tsx");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });

  it("SecureMeet/Room — imports without throwing", async () => {
    const mod = await import(/* @vite-ignore */ "../SecureMeet/Room.tsx");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
