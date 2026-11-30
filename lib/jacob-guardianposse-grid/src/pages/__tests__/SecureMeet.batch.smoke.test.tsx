// ── Batch module-integrity smoke — guardianposse-grid SecureMeet pages ─────────────

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SecureMeetPreJoin from "../SecureMeet/PreJoin";
import SecureMeetLanding from "../SecureMeet/Landing";
import SecureMeetRoom from "../SecureMeet/Room";

vi.mock("wouter", () => ({
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ roomId: "test-room" }),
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
// mock getUserMedia so it fails predictably for our tests
if (!global.navigator) {
  (global as any).navigator = {};
}
Object.defineProperty(global.navigator, 'mediaDevices', {
  value: {
    getUserMedia: vi.fn(() => Promise.reject(new Error("Camera access denied"))),
    getDisplayMedia: vi.fn(() => Promise.reject(new Error("Screen access denied"))),
  },
  writable: true,
  configurable: true,
});

describe("guardianposse-grid pages/SecureMeet — module-integrity batch smoke", () => {
  it("SecureMeet/Landing — has no MBBG-CR background claim", async () => {
    render(<SecureMeetLanding />);
    expect(screen.queryByText(/MBBG-CR/i)).toBeNull();
    expect(screen.queryByText(/Background/i)).toBeNull();
  });

  it("SecureMeet/PreJoin — has no background selector and shows camera failure", async () => {
    render(<SecureMeetPreJoin />);
    expect(screen.queryByText(/MBBG-CR/i)).toBeNull();
    expect(screen.queryByText(/Virtual Background/i)).toBeNull();
    // Since getUserMedia is mocked to reject, it should render the failure UI
    expect(await screen.findByText("Camera / Mic Access Denied")).not.toBeNull();
  });

  it("SecureMeet/Room — has no background transcript claim and shows camera failure", async () => {
    render(<SecureMeetRoom />);
    expect(screen.queryByText(/MBKG-CR sealed/i)).toBeNull();
    // getUserMedia is rejected here too, should have the Retry button
    expect(await screen.findByRole("button", { name: "Retry" })).not.toBeNull();
  });
});
