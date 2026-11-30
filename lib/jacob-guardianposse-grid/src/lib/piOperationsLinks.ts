// Single source of truth for Pi operation destinations. Grid routes are verified
// against App.tsx (/pi-fleet, /installer-pi); QS routes are root-mounted siblings
// and must be reached with plain document anchors, never wouter Link.
import { PROJECT_PATH } from "@workspace/brand-tokens/brand-baseline";
export type PiBridgeKind = "telemetry" | "fleet" | "install" | "enroll" | "operate";
export interface PiBridgeLink {
  id: string;
  label: string;
  kind: PiBridgeKind;
  app: "grid" | "qs";
  path: string;
  desc: string;
  auth?: string;
}

export const KIND_LABEL: Record<PiBridgeKind, string> = {
  telemetry: "Read-only telemetry",
  fleet: "Status and enrollment",
  install: "Instructions",
  enroll: "Enrollment",
  operate: "Operator actions",
};

export const PI_BRIDGE_LINKS: PiBridgeLink[] = [
  { id: "qs-projects", label: "Start a project", kind: "operate", app: "qs", path: PROJECT_PATH[0].href,
    desc: "Open the QS project workspace. Local installations use your configured QS address.", auth: "QS sign-in required" },
  { id: "grid-fleet", label: "Pi Fleet dashboard", kind: "fleet", app: "grid", path: "/pi-fleet",
    desc: "Signed presence, evidence panels and the Add a Pi enrollment wizard for your account.", auth: "Sign-in required for fleet data" },
  { id: "grid-installer", label: "InstallerPi simulation", kind: "install", app: "grid", path: "/installer-pi",
    desc: "Illustrative walkthrough only. It writes no media and enrolls nothing." },
  { id: "qs-telemetry", label: "Hub Pi telemetry", kind: "fleet", app: "qs", path: "/pi-telemetry",
    desc: "Hub telemetry, Pi 2 enrollment and command-lifecycle history. Actions remain permission-gated.", auth: "Hub sign-in required" },
  { id: "qs-readiness", label: "Mac Hub readiness", kind: "telemetry", app: "qs", path: "/mac-hub-readiness",
    desc: "Observed fleet state and retained Nucleus receipts; not installation acceptance." },
  { id: "qs-install", label: "Full Hub install guide", kind: "install", app: "qs", path: "/full-hub-install",
    desc: "Public step-by-step installation instructions for the Hub." },
  { id: "qs-crossover", label: "Pi crossover provisioning", kind: "enroll", app: "qs", path: "/pi-crossover-provision",
    desc: "Provision a Pi over a direct cable link.", auth: "Operator access" },
  { id: "qs-fleet-ops", label: "Fleet ops panel", kind: "operate", app: "qs", path: "/fleet-ops-panel",
    desc: "Where fleet commands are issued. Authority is checked there, not here.", auth: "Operator access" },
  { id: "qs-kojie", label: "Kojie Hub", kind: "operate", app: "qs", path: "/kojie",
    desc: "Operator command center for Hub and Edge tools.", auth: "Authorized operators only" },
];

/** Addresses are navigation preferences, never credentials or execution authority. */
export function normalizeQsHubOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.search || url.hash || url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Hosted QS is root-mounted; native Grid must use an explicit QS origin. */
export function resolvePiBridgeHref(
  link: PiBridgeLink,
  baseUrl: string,
  localHub?: { enabled: boolean; qsOrigin: string },
): string | undefined {
  if (link.app === "qs") {
    if (!localHub?.enabled) return link.path;
    const origin = normalizeQsHubOrigin(localHub.qsOrigin);
    return origin ? `${origin}${link.path}` : undefined;
  }
  return `${baseUrl.replace(/\/$/, "")}${link.path}`;
}
