// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://hub.example.test/"}
/**
 * Smoke test — guardian-qs homepage (Hub)
 *
 * Guards against regressions where a newly merged hub component causes a
 * blank screen.  Two crash patterns have occurred historically:
 *
 *   1. A newly imported component throws during render, blanking the whole page.
 *   2. A component assumes a fully-shaped API response and throws on null data.
 *
 * This test renders Hub in jsdom, stubs outbound fetch calls, and asserts:
 *   A. The render completes without throwing.
 *   B. At least one h1 heading is visible in the output.
 *
 * All canvas/WebGL sub-components and all modals are stubbed so the test is
 * fast (< 10 s) and isolates the Hub page itself.  Individual components have
 * their own unit tests.
 *
 * No auth is required — the public hero section (h1 "Guardian Posse™") is
 * sufficient to confirm the page is alive.
 */

import React from "react";
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, cleanup, within, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ── jsdom stubs ────────────────────────────────────────────────────────────────

// framer-motion animate calls trigger matchMedia queries in jsdom — stub it
// before any imports so the import-time side-effects don't throw.
beforeAll(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }
});

// ── fetch stub — all hub API calls should fail gracefully ─────────────────────
vi.stubGlobal(
  "fetch",
  vi.fn(() => Promise.reject(new Error("stubbed – no network in tests"))),
);

// ── Module mocks (heavy / canvas / WebGL components) ─────────────────────────

// The app supplies React Query's provider. This provider-free page smoke test
// exercises the real panel's unavailable state without making network calls.
// Its live, refresh and export paths have focused component tests.
vi.mock("@/hooks/use-landing-telemetry", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/use-landing-telemetry")>("@/hooks/use-landing-telemetry");
  return {
    ...actual,
    useLandingTelemetry: () => ({
      data: undefined, isPending: false, isError: true, isFetching: false,
      error: new Error("Fixture: telemetry unavailable"), refetch: vi.fn(),
    }),
  };
});

// framer-motion: forward children; suppress animation side-effects in jsdom.
vi.mock("framer-motion", () => {
  const React = require("react");
  const passthrough = ({ children, ...rest }: React.PropsWithChildren<Record<string, unknown>>) =>
    React.createElement("div", rest, children);
  const motionProxy = new Proxy(passthrough, {
    get: (_target, prop) => {
      if (prop === "div" || prop === "span" || prop === "a" || prop === "section") {
        return passthrough;
      }
      return passthrough;
    },
  });
  return {
    motion: motionProxy,
    AnimatePresence: ({ children }: React.PropsWithChildren<object>) => React.createElement(React.Fragment, null, children),
    useAnimation: () => ({ start: vi.fn(), stop: vi.fn(), set: vi.fn() }),
    useMotionValue: (initial: number) => ({ get: () => initial, set: vi.fn(), onChange: vi.fn() }),
    useTransform: () => ({ get: () => 0 }),
    useScroll: () => ({ scrollY: { get: () => 0 } }),
    useInView: () => false,
    useReducedMotion: () => true,
  };
});

// PcmCellGrid uses canvas — stub to avoid "canvas is not supported" errors.
vi.mock("@/components/branding/PcmCellGrid", () => ({
  PcmCellGrid: () => null,
}));

// GpPlatformMap may use canvas/WebGL.
vi.mock("@/components/GpPlatformMap", () => ({
  default: () => null,
}));

// PlatformPipeline is heavy; isolate it.
vi.mock("@/components/PlatformPipeline", () => ({
  PlatformPipeline: () => null,
}));

// Modal components — all start closed; stub them to return null so we don't
// need to satisfy their deep dependency trees.
vi.mock("@/components/LinacPsaModal", () => ({ default: () => null }));
vi.mock("@/components/PiGovernanceModal", () => ({ PiGovernanceModal: () => null }));
vi.mock("@/components/DroneSwarmModal", () => ({ DroneSwarmModal: () => null }));
vi.mock("@/components/DataCenterModal", () => ({ DataCenterModal: () => null }));
vi.mock("@/components/DataCenterMeshModal", () => ({ DataCenterMeshModal: () => null }));
vi.mock("@/components/GovernanceFlowModal", () => ({ GovernanceFlowModal: () => null }));
vi.mock("@/components/PiEdgeAIModal", () => ({ PiEdgeAIModal: () => null }));
vi.mock("@/components/SecureLawInfraModal", () => ({ SecureLawInfraModal: () => null }));
vi.mock("@/components/GpStackModal", () => ({ default: () => null }));

// SiteMeta injects <head> tags; irrelevant here.
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));

// DonateButton may call stripe — stub.
vi.mock("@/components/DonateButton", () => ({ default: () => null }));

// Auth — unauthenticated non-admin visitor (the public hero is sufficient).
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "",
    signOut: vi.fn(),
    isLoaded: true,
    isSignedIn: false,
  }),
  isOfflineMode: false,
  AuthContext: { Consumer: ({ children }: { children: (v: unknown) => React.ReactNode }) => children({}) },
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
}));

// ── Subject under test ────────────────────────────────────────────────────────
// Import Hub AFTER all vi.mock() calls so mocks are in place before the
// module is evaluated.
import HubPage from "../hub";

function Hub() {
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><HubPage /></QueryClientProvider>;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

afterEach(() => {
  cleanup();
});

describe("Hub homepage — smoke", () => {
  it(
    "renders without throwing and contains at least one h1 heading",
    () => {
      // render() throws synchronously if the component tree crashes.
      expect(() => render(<Hub />)).not.toThrow();

      // The hero section always renders an h1 regardless of auth or API state.
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings.length).toBeGreaterThanOrEqual(1);
      expect(headings[0].textContent).toBeTruthy();
    },
    25_000,
  );

  it(
    "does not show a runtime-error overlay after mount",
    () => {
      render(<Hub />);

      // Vite's runtime-error modal uses role='dialog' with a specific aria-label;
      // absence of any element containing 'runtime error' text is sufficient.
      const errorOverlay = document.querySelector(
        "[data-plugin-runtime-error-modal], [aria-label*='error' i], .vite-error-overlay",
      );
      expect(errorOverlay).toBeNull();
      expect(screen.getByTestId("landing-telemetry")).toBeTruthy();
    },
    25_000,
  );

  it("keeps the default landing on the two pillars with working links", () => {
    render(<Hub />);
    expect(screen.getByTestId("link-ai-governance-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    expect(screen.getByTestId("link-customer-workspaces").getAttribute("href")).toBe("/sovereign-wl-composer/launch");
    expect(screen.getByTestId("link-cyber-doc-upload").getAttribute("href")).toBe("/cyber-doc-upload");
    expect(screen.getByTestId("home-full-library")).toBeTruthy();
    expect(screen.getByRole("link", { name: "MARSSIM" }).getAttribute("href")).toBe("/kojie-tools/marssim-software");
    expect(screen.getByRole("link", { name: "Talent Scout" }).getAttribute("href")).toBe("/talent-scout/");
    expect(screen.getByRole("link", { name: "Guardian CRM" }).getAttribute("href")).toBe("/guardian-crm/");
    expect(screen.getByRole("link", { name: "Calculator bundle" }).getAttribute("href")).toBe("/kojie-tools/");
  });

  it("launches the real AI Governor rather than the retired compliance URL", () => {
    render(<Hub />);
    fireEvent.click(screen.getByTestId("button-open-ai-governer"));
    const dialog = screen.getByRole("dialog", { name: "Launch AI Governer" });
    const link = within(dialog).getByRole("link", { name: /Sign In to Launch AI Governer/i });
    expect(link.getAttribute("href")).toContain("/ai-governance-evidence/ai-governor");
    expect(link.getAttribute("href")).not.toBe("/zeroclaw-compliance");
  });

  it("lets the operator collapse and reopen visible platform navigation", () => {
    render(<Hub />);
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(screen.queryByTestId("home-full-library")).toBeNull();
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(screen.getByTestId("home-full-library")).toBeTruthy();
  });

  it("keeps Guardian Posse primary with the approved BFS secondary mark", () => {
    render(<Hub />);

    const alliance = screen.getByTestId("landing-brand-alliance");
    const allianceQueries = within(alliance);
    expect(allianceQueries.getByText("Guardian Posse™")).toBeTruthy();
    expect(alliance.textContent).not.toContain("Guardian QS workspace");
    expect(alliance.getAttribute("aria-label")).toContain("Brown Federal Services");
    expect(allianceQueries.getByAltText("Guardian Posse").getAttribute("src")).toMatch(/guardian-posse-logo\.png$/);
    const bfsLogo = allianceQueries.getByAltText("Brown Federal Services");
    const gpLogo = allianceQueries.getByAltText("Guardian Posse");
    expect(bfsLogo.getAttribute("src")).toMatch(/brown-federal-services-logo-transparent\.png$/);
    expect(bfsLogo.className).toBe(gpLogo.className);
    expect(bfsLogo.className).not.toContain("bg-black");
    expect(allianceQueries.getByTestId("landing-bfs-secondary").contains(
      allianceQueries.getByAltText("Brown Federal Services"),
    )).toBe(true);
    expect(allianceQueries.queryByText("AI Governer™ Certified")).toBeNull();
  });

  it("does not render the four removed landing hero actions", () => {
    render(<Hub />);
    for (const id of ["hero-ai-governance-evidence", "hero-catalogue", "hero-open-hub", "hero-add-a-pi"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.getByTestId("link-ai-governance-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    expect(screen.getByTestId("link-product-catalogue").getAttribute("href")).toBe("/products");
  });

  it("links the landing hero Contact us action to the existing Calendly booking page", () => {
    render(<Hub />);
    const link = screen.getByTestId("hero-contact-us");
    expect(link.textContent).toBe("Contact us ");
    expect(link.getAttribute("href")).toBe("https://calendly.com/guardianposse/30min");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("keeps the readable governance banner outside the faded background layer", () => {
    render(<Hub />);
    const banner = screen.getByRole("figure", { name: "Illustrative PCM governance: policy, decision, receipt" });
    expect(screen.getByTestId("landing-hero").contains(banner)).toBe(true);
    expect(screen.getByTestId("landing-pcm-layer").contains(banner)).toBe(false);
    expect(banner.className).not.toContain("hidden");
  });

  it("makes the project-first headline and real project action primary", () => {
    render(<Hub />);
    const hero = screen.getByTestId("landing-hero");
    expect(within(hero).getByRole("heading", { level: 1 }).textContent)
      .toBe("Start a project. Bring your data. Keep control.");
    expect(screen.getByTestId("hero-start-project").getAttribute("href")).toBe("/dashboard?start=project");
    expect(screen.getByTestId("hero-radiological-demo").getAttribute("href")).toBe("/demo-station");
  });

  it("links the VeriGate product to its registered artifact route when the library is open", () => {
    render(<Hub />);
    expect(screen.getByTestId("hub-product-guardian-posse-verigate").getAttribute("href"))
      .toBe("/guardianposse-grid/verigate");
  });
});
