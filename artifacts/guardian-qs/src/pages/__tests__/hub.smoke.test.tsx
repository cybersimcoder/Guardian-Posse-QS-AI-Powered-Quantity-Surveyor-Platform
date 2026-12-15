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

// framer-motion: forward children; suppress animation side-effects in jsdom.
vi.mock("framer-motion", () => {
  const React = require("react");
  const MOTION_PROPS = new Set(["initial", "animate", "exit", "transition", "variants", "whileHover", "whileTap", "whileInView", "whileFocus", "viewport", "layout", "layoutId"]);
  const cache = new Map<string, unknown>();
  const make = (tag: string) => {
    if (!cache.has(tag)) {
      const C = ({ children, ...rest }: React.PropsWithChildren<Record<string, unknown>>) => {
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rest)) if (!MOTION_PROPS.has(k)) clean[k] = v;
        return React.createElement(tag, clean, children);
      };
      cache.set(tag, C);
    }
    return cache.get(tag);
  };
  const motionProxy = new Proxy(make("div") as object, {
    get: (_target, prop) => make(typeof prop === "string" ? prop : "div"),
  });
  return {
    motion: motionProxy,
    AnimatePresence: ({ children }: React.PropsWithChildren<object>) => React.createElement(React.Fragment, null, children),
    useReducedMotion: () => true,
    useAnimation: () => ({ start: vi.fn(), stop: vi.fn(), set: vi.fn() }),
    useMotionValue: (initial: number) => ({ get: () => initial, set: vi.fn(), onChange: vi.fn() }),
    useTransform: () => ({ get: () => 0 }),
    useScroll: () => ({ scrollY: { get: () => 0 } }),
    useInView: () => false,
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
import Hub from "../hub";
import { DESTINATION_GROUPS, destinationTestId } from "../../components/home/ecosystemData";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClients: QueryClient[] = [];
function HubHarness() {
  const [client] = React.useState(() => {
    const c = new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } });
    queryClients.push(c);
    return c;
  });
  return <QueryClientProvider client={client}><Hub /></QueryClientProvider>;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

afterEach(() => {
  cleanup();
  queryClients.splice(0).forEach((c) => c.clear());
});

describe("Hub homepage — smoke", () => {
  it("leads with real workflow navigation and keeps reference links in the footer", () => {
    render(<HubHarness />);
    const nav = screen.getByRole("navigation", { name: "Hub workflow" });
    expect(within(nav).getByRole("link", { name: "Projects" }).getAttribute("href")).toBe("#start-project");
    expect(within(nav).getByRole("link", { name: "Tools" }).getAttribute("href")).toBe("#next-section");
    expect(within(nav).getByRole("link", { name: "Hub & Pi setup" }).getAttribute("href")).toBe("#hub-infrastructure");
    expect(within(nav).getByRole("link", { name: "Open Hub" }).getAttribute("href")).toBe(`${import.meta.env.BASE_URL}sign-in?next=%2Fkojie`);
    const references = screen.getByRole("contentinfo", { name: "Company and reference resources" });
    expect(within(references).getByRole("navigation", { name: "Guardian Posse company" })).toBeTruthy();
    const entry = screen.getByTestId("home-start-here");
    expect(entry.compareDocumentPosition(screen.getByTestId("home-meet-jacob")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(entry).getByTestId("project-flow-steps").querySelectorAll("li")).toHaveLength(4);
    expect(screen.queryByText("Design preview · not connected")).toBeNull();
  });

  it("reopens the real hardware setup group from task navigation", () => {
    render(<HubHarness />);
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(document.getElementById("hub-infrastructure")).toBeNull();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Hub workflow" })).getByRole("link", { name: "Hub & Pi setup" }));
    const hardware = document.getElementById("hub-infrastructure")!;
    expect(hardware).toBeTruthy();
    expect(within(hardware).getByRole("link", { name: "Add a Pi" }).getAttribute("href")).toBe("/guardianposse-grid/pi-fleet");
    expect(within(hardware).getByRole("link", { name: "Edge Control Center" }).getAttribute("href")).toBe("/sovereign-hub");
    expect(within(screen.getByTestId("landing-hero")).getByTestId("hero-start-project").getAttribute("href")).toBe("/dashboard?start=project");
  });
  it("introduces the approved Jacob character and links his real product and Hub pages", () => {
    render(<HubHarness />);
    const introduction = screen.getByTestId("home-meet-jacob");
    expect(within(introduction).getByRole("heading", { name: "Say hello to Jacob." })).toBeTruthy();
    const jacob = within(introduction).getByRole("img", { name: /Jacob.*yellow-and-navy workwear/ });
    expect(jacob.getAttribute("src")).toContain("jacob-nuclear-landing");
    expect(within(introduction).getByRole("link", { name: "Meet Jacob" }).getAttribute("href")).toBe("/lsoa-desktop-agent/");
    expect(within(introduction).getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("href")).toBe("/lsoa-dashboard");
    expect(within(introduction).getByText(/not compliance determinations or certification/)).toBeTruthy();
    expect(screen.getByTestId("landing-brand-alliance")).toBeTruthy();
  });

  it("offers Jacob setup and honestly labelled prerequisite downloads without replacing project entry", () => {
    render(<HubHarness />);
    const hero = screen.getByTestId("landing-hero");
    const esp = within(hero).getByRole("complementary");
    expect(within(esp).getByRole("heading", { name: "Install Jacob Desktop" })).toBeTruthy();
    expect(within(esp).getByText("Jacob Desktop")).toBeTruthy();
    expect(within(esp).getByText("Guardian Hub")).toBeTruthy();
    expect(within(esp).getByText("Pi 1 & Pi 2")).toBeTruthy();
    expect(within(esp).getByTestId("img-esp-jacob").querySelector("img")?.alt).toMatch(/desktop agent/);
    expect(within(esp).getByTestId("text-esp-jacob").textContent).toContain("not live device status");
    expect(esp.querySelector("svg[aria-hidden='true']")).toBeTruthy();
    expect(within(esp).getByText(/they do not install Jacob/)).toBeTruthy();
    expect(within(esp).getByRole("link", { name: "Set up Jacob Desktop" }).getAttribute("href")).toBe("/lsoa-desktop-agent/#install");
    for (const [name, url, file] of [
      ["macOS / Linux prep (.sh)", "/api/lsoa/install.sh", "lsoa-install.sh"],
      ["Windows prep (.ps1)", "/api/lsoa/install.ps1", "lsoa-install.ps1"],
    ]) {
      const download = within(esp).getByRole("link", { name });
      expect(download.getAttribute("href")).toBe(url);
      expect(download.getAttribute("download")).toBe(file);
    }
    expect(within(esp).getByTestId("text-esp-scope").textContent).toContain("Pi enrollment and assessment authorization are separate");
    const contact = within(esp).getByRole("link", { name: /Discuss CMMC scope/ });
    expect(contact.getAttribute("href")).toBe("https://calendly.com/guardianposse/30min");
    expect(contact.getAttribute("rel")).toBe("noopener noreferrer");
    expect(within(hero).getByTestId("hero-start-project")).toBeTruthy();
    expect(within(hero).getByTestId("hero-open-project")).toBeTruthy();
    expect(within(hero).getByTestId("hero-white-label")).toBeTruthy();
  });
  it("links the television feature and clearly labels the CCP exam milestone", () => {
    render(<HubHarness />);
    expect(screen.getByTestId("link-discoveries-today").getAttribute("href")).toBe("https://discoveriestoday.com/10-24-26/");
    expect(screen.getByTestId("link-company-milestones").getAttribute("href")).toMatch(/\/about#company-milestones$/);
    expect(screen.getByTestId("link-company-milestones").textContent).toContain("CMMC CCP exam passed");
  });
  it("explains every ecosystem destination and retains the existing routes", () => {
    render(<HubHarness />);
    expect(screen.getByTestId("hero-ecosystem-positioning").textContent).toContain("Nuclear operators · DOE contractors · Engineering teams");
    expect(screen.getByRole("heading", { name: "CMMC & Cybersecurity" })).toBeTruthy();
    for (const destination of DESTINATION_GROUPS.flatMap(group => group.items)) {
      const link = screen.getByTestId(destinationTestId(destination));
      expect(link.getAttribute("href")).toBe(destination.href);
      expect(link.textContent).toContain(destination.purpose);
      expect(link.textContent).toContain(destination.opens);
      expect(document.getElementById(link.getAttribute("aria-describedby")!)).toBeTruthy();
    }
    expect(screen.getByTestId("link-tool--guardianposse-grid-pi-fleet").getAttribute("href")).toBe("/guardianposse-grid/pi-fleet");
    expect(screen.getByTestId("link-add-a-pi").getAttribute("href")).toBe("/guardianposse-grid/pi-fleet");
  });
  it("reopens the directory when Browse applications follows a collapsed directory", () => {
    render(<HubHarness />);
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(screen.queryByTestId("home-full-library")).toBeNull();
    fireEvent.click(screen.getByTestId("link-start-browse"));
    expect(screen.getByTestId("home-full-library")).toBeTruthy();
    expect(document.getElementById("next-section")).toBeTruthy();
    expect(screen.getByTestId("link-start-radiological-demo").getAttribute("href")).toBe("/radiological-survey-demo");
    expect(screen.getByTestId("link-start-calendly").getAttribute("href")).toBe("https://calendly.com/guardianposse/30min");
  });
  it("keeps partner information separate from claims of simulated execution", () => {
    render(<HubHarness />);
    const partner = screen.getByRole("button", { name: "Brown Federal Services" });
    expect(partner.textContent).toContain("partner overview");
    fireEvent.click(partner);
    expect(screen.getByRole("link", { name: /brownfederalservices.com/i }).getAttribute("href"))
      .toBe("https://brownfederalservices.com");
  });
  it(
    "renders without throwing and contains at least one h1 heading",
    () => {
      // render() throws synchronously if the component tree crashes.
      expect(() => render(<HubHarness />)).not.toThrow();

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
      render(<HubHarness />);

      // Vite's runtime-error modal uses role='dialog' with a specific aria-label;
      // absence of any element containing 'runtime error' text is sufficient.
      const errorOverlay = document.querySelector(
        "[data-plugin-runtime-error-modal], [aria-label*='error' i], .vite-error-overlay",
      );
      expect(errorOverlay).toBeNull();
    },
    25_000,
  );

  it("keeps the default landing on the two pillars with working links", () => {
    render(<HubHarness />);
    expect(screen.getByTestId("link-ai-governance-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    const whiteLabel = within(screen.getByTestId("landing-hero")).getByRole("link", { name: "Governance WhiteLabel" });
    expect(whiteLabel.getAttribute("href")).toBe("/sovereign-wl-composer/launch");
    expect(screen.getByTestId("link-cyber-doc-upload").getAttribute("href")).toBe("/cyber-doc-upload");
    expect(screen.getByTestId("home-full-library")).toBeTruthy();
    expect(screen.getByRole("link", { name: "MARSSIM" }).getAttribute("href")).toBe("/kojie-tools/marssim-software");
    expect(screen.getByRole("link", { name: "Talent Scout" }).getAttribute("href")).toBe("/talent-scout/");
    expect(screen.getByRole("link", { name: "Guardian CRM" }).getAttribute("href")).toBe("/guardian-crm/");
    expect(screen.getByRole("link", { name: "Calculator bundle" }).getAttribute("href")).toBe("/kojie-tools/");
  });

  it("launches the real AI Governor rather than the retired compliance URL", () => {
    render(<HubHarness />);
    fireEvent.click(screen.getByTestId("button-open-ai-governer"));
    const dialog = screen.getByRole("dialog", { name: "Launch AI Governer" });
    const link = within(dialog).getByRole("link", { name: /Sign In to Launch AI Governer/i });
    expect(link.getAttribute("href")).toContain("/ai-governance-evidence/ai-governor");
    expect(link.getAttribute("href")).not.toBe("/zeroclaw-compliance");
  });

  it("lets the operator collapse and reopen visible platform navigation", () => {
    render(<HubHarness />);
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(screen.queryByTestId("home-full-library")).toBeNull();
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    expect(screen.getByTestId("home-full-library")).toBeTruthy();
  });

  it("keeps Guardian Posse primary with the approved BFS secondary mark", () => {
    render(<HubHarness />);

    const alliance = screen.getByTestId("landing-brand-alliance");
    const allianceQueries = within(alliance);
    expect(allianceQueries.getByText("Guardian Posse™")).toBeTruthy();
    expect(alliance.textContent).not.toContain("Guardian QS workspace");
    expect(alliance.getAttribute("aria-label")).toContain("Brown Federal Services");
    expect(allianceQueries.getByAltText("Guardian Posse").getAttribute("src")).toMatch(/guardian-posse-logo\.png$/);
    const bfsLogo = allianceQueries.getByAltText("Brown Federal Services");
    const gpLogo = allianceQueries.getByAltText("Guardian Posse");
    expect(bfsLogo.getAttribute("src")).toMatch(/brown-federal-services-logo-gold\.png$/);
    expect(bfsLogo.className).toBe(gpLogo.className);
    expect(bfsLogo.className).not.toContain("bg-black");
    expect(allianceQueries.getByTestId("landing-bfs-secondary").contains(
      allianceQueries.getByAltText("Brown Federal Services"),
    )).toBe(true);
    expect(allianceQueries.queryByText("AI Governer™ Certified")).toBeNull();
  });

  it("does not render the four removed landing hero actions", () => {
    render(<HubHarness />);
    for (const id of ["hero-ai-governance-evidence", "hero-catalogue", "hero-open-hub", "hero-add-a-pi"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.getByTestId("link-ai-governance-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    expect(screen.getByTestId("link-product-catalogue").getAttribute("href")).toBe("/products");
  });

  it("links the landing hero Contact us action to the existing Calendly booking page", () => {
    render(<HubHarness />);
    const link = screen.getByTestId("hero-contact-us");
    expect(link.textContent).toBe("Contact us ");
    expect(link.getAttribute("href")).toBe("https://calendly.com/guardianposse/30min");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });
  it("puts Governance WhiteLabel alongside the two project actions, distinct from the CMMC product", () => {
    render(<HubHarness />);
    const whiteLabel = within(screen.getByTestId("landing-hero")).getByRole("link", { name: "Governance WhiteLabel" });
    expect(whiteLabel.getAttribute("href")).toBe("/sovereign-wl-composer/launch");
    expect(whiteLabel.parentElement).toBe(screen.getByTestId("hero-start-project").parentElement);
    expect(whiteLabel.parentElement).toBe(screen.getByTestId("hero-open-project").parentElement);
    expect(whiteLabel.parentElement).not.toBe(screen.getByTestId("hero-support-links"));
  });
  it("makes the nuclear air-monitoring sandbox visible without opening the product library", () => {
    render(<HubHarness />);
    fireEvent.click(screen.getByTestId("button-toggle-library"));
    const section = screen.getByTestId("home-nuclear-air-monitoring");
    expect(section.textContent).toContain("Nuclear workflows · Sandbox");
    expect(section.textContent).toContain("13 monitors");
    expect(within(section).getByTestId("link-air-monitoring-sandbox").getAttribute("href")).toBe("/air-monitoring-sandbox");
    expect(screen.queryByTestId("home-full-library")).toBeNull();
  });
  it("places Governance Telemetry alongside Contact us and links the registered page", () => {
    render(<HubHarness />);
    const link = screen.getByTestId("hero-governance-telemetry");
    expect(link.textContent).toContain("Governance Telemetry");
    expect(link.getAttribute("href")).toBe("/office-governance-demo");
    expect(link.parentElement).toBe(screen.getByTestId("hero-contact-us").parentElement);
  });

  it("introduces nuclear projects without the telemetry panel or demo callouts", () => {
    render(<HubHarness />);
    const hero = screen.getByTestId("landing-hero");
    expect(within(hero).getByRole("heading", { level: 1 }).textContent)
      .toBe("Nuclear work, governed from project to evidence.");
    expect(screen.getByTestId("hero-deployment-options").textContent).toBe("On-Premises. Air-Gapped Options Available.");
    expect(within(hero).getByText(/Offline capabilities depend on the installed package/)).toBeTruthy();
    const symbol = within(within(hero).getByTestId("landing-brand-alliance")).getByTestId("gp-trefoil");
    expect(symbol.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("hero-deployment-note").textContent).toContain("Offline capabilities depend on the installed package.");
    const nav = screen.getByRole("navigation", { name: "Guardian Posse company" });
    expect(within(nav).getAllByRole("link").map(link => link.textContent)).toEqual(["Guardian Posse Software", "About", "Services", "Regulations", "Trust", "CMMC White Label", "Log in to Hub"]);
    expect(within(nav).getByRole("link", { name: "Log in to Hub" }).getAttribute("href"))
      .toBe(`${import.meta.env.BASE_URL}sign-in?next=%2Fkojie`);
    expect(within(nav).getByRole("link", { name: "Regulations" }).getAttribute("href")).toBe("/kojie-tools/regulations-library");
    expect(within(nav).getByRole("link", { name: "Guardian Posse — back to start" }).getAttribute("href")).toBe("/");
    expect(within(nav).getByRole("link", { name: "About" }).getAttribute("href")).toBe("/about");
    expect(within(nav).getByRole("link", { name: "Regulations" }).getAttribute("href")).toBe("/kojie-tools/regulations-library");
    expect(screen.queryByTestId("landing-telemetry")).toBeNull();
    expect(screen.queryByTestId("hero-demo-qualifier")).toBeNull();
    expect(screen.queryByTestId("hero-radiological-demo")).toBeNull();
    expect(within(hero).queryByText(/Demonstration on a fixed reference dataset/i)).toBeNull();
    expect(within(hero).queryByRole("link", { name: /survey-to-evidence demo/i })).toBeNull();
    expect(screen.queryByTestId("pcm-governance-schematic")).toBeNull();
  });

  it("links the VeriGate product to its registered artifact route when the library is open", () => {
    render(<HubHarness />);
    expect(screen.getByTestId("hub-product-guardian-posse-verigate").getAttribute("href"))
      .toBe("/guardianposse-grid/verigate");
  });
});
