import { normalizeHubApiUrl } from "./hub-connection";

export type PreflightStatus = "pass" | "warn" | "fail";

export type PreflightCheck = {
  id: "local-runtime" | "hub-health" | "release-catalogue";
  label: string;
  status: PreflightStatus;
  summary: string;
  guidance?: string;
};

export type HubPreflightReport = {
  checkedAt: string;
  hubApiBase: string;
  desktop: {
    version: string;
    platform: NodeJS.Platform;
    arch: string;
  };
  updateStatus: "current" | "update_available" | "candidate_guidance" | "unavailable";
  catalogueReleaseId: string | null;
  publisherVerified: boolean;
  downloadUrl: string | null;
  setupPath: string | null;
  checks: PreflightCheck[];
  sanitizedSummaryText: string;
};

export type PreflightJsonRequest = (
  url: string,
  init: RequestInit,
) => Promise<{ response: Response; data: unknown }>;

type PlatformEntry = {
  id?: string;
  os?: string;
  label?: string;
  version?: string;
  availability?: string;
  availabilityLabel?: string;
  downloadUrl?: string | null;
  setupPath?: string | null;
  publisherVerification?: { verified?: boolean; note?: string };
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function platformKey(os: NodeJS.Platform): "windows" | "macos" | "linux" {
  if (os === "win32") return "windows";
  if (os === "darwin") return "macos";
  return "linux";
}

function formatError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return "Network request failed";
}

function formatSanitizedReport(report: Omit<HubPreflightReport, "sanitizedSummaryText">): string {
  const lines = [
    "GPJacob Desktop — Sanitized VPN & Hub Preflight Report",
    `Checked: ${report.checkedAt}`,
    `Desktop: v${report.desktop.version} (${report.desktop.platform}/${report.desktop.arch})`,
    `Hub API: ${report.hubApiBase}`,
    `Update status: ${report.updateStatus}${report.catalogueReleaseId ? ` (${report.catalogueReleaseId})` : ""}`,
    `Publisher verified: ${report.publisherVerified ? "yes" : "no (candidate/unsigned)"}`,
    "",
    "Checks:",
  ];
  for (const check of report.checks) {
    lines.push(`- [${check.status.toUpperCase()}] ${check.label}: ${check.summary}`);
    if (check.guidance) lines.push(`  Next step: ${check.guidance}`);
  }
  lines.push(
    "",
    "Read-only VPN/Hub preflight check. No credentials, tokens, or project records included. No update was downloaded or executed.",
  );
  return lines.join("\n");
}

export async function runHubPreflight(
  input: {
    hubUrl: string;
    currentVersion: string;
    platform: NodeJS.Platform;
    arch: string;
    localModelOk: boolean;
    localModelSummary: string;
    now?: () => string;
  },
  request: PreflightJsonRequest,
): Promise<HubPreflightReport> {
  const hubApiBase = normalizeHubApiUrl(input.hubUrl);
  if (!hubApiBase) {
    throw new Error("Enter the Hub API URL (ending in /api) before running VPN / Hub preflight.");
  }

  const checkedAt = input.now ? input.now() : new Date().toISOString();
  const checks: PreflightCheck[] = [
    {
      id: "local-runtime",
      label: "Local AI runtime",
      status: input.localModelOk ? "pass" : "warn",
      summary: input.localModelSummary,
      guidance: input.localModelOk
        ? undefined
        : "Start Ollama locally and pull an approved local model if you plan to run offline chat.",
    },
  ];

  // 1. Check Hub reachability over VPN / loopback via read-only /healthz.
  let hubReachable = false;
  try {
    const { response } = await request(`${hubApiBase}/healthz`, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
    });
    if (response.ok) {
      hubReachable = true;
      checks.push({
        id: "hub-health",
        label: "Hub & VPN reachability",
        status: "pass",
        summary: `Reached ${hubApiBase}/healthz (HTTP ${response.status}).`,
      });
    } else {
      checks.push({
        id: "hub-health",
        label: "Hub & VPN reachability",
        status: "fail",
        summary: `Hub responded with HTTP ${response.status} at ${hubApiBase}/healthz.`,
        guidance: "Confirm the Hub API service is running and that your VPN or reverse proxy routes /api to the API listener.",
      });
    }
  } catch (error) {
    checks.push({
      id: "hub-health",
      label: "Hub & VPN reachability",
      status: "fail",
      summary: `Could not reach ${hubApiBase}/healthz (${formatError(error)}).`,
      guidance: "Verify your approved VPN connection is active, the Hub host resolves, and HTTPS is reachable from this machine.",
    });
  }

  // 2. Compare running Desktop version against the Hub's read-only release catalogue.
  let updateStatus: HubPreflightReport["updateStatus"] = "unavailable";
  let catalogueReleaseId: string | null = null;
  let publisherVerified = false;
  let downloadUrl: string | null = null;
  let setupPath: string | null = null;

  if (!hubReachable) {
    checks.push({
      id: "release-catalogue",
      label: "Desktop release & update check",
      status: "warn",
      summary: "Skipped release catalogue check because the Hub was not reachable.",
      guidance: "Resolve Hub & VPN reachability first, then run preflight again.",
    });
  } else {
    try {
      const { response, data } = await request(`${hubApiBase}/kojie/release-catalogue`, {
        method: "GET",
        headers: { Accept: "application/json" },
        redirect: "error",
      });
      if (!response.ok) {
        checks.push({
          id: "release-catalogue",
          label: "Desktop release & update check",
          status: "warn",
          summary: `Release catalogue returned HTTP ${response.status}.`,
          guidance: "Update the Hub to a release that serves /api/kojie/release-catalogue.",
        });
      } else {
        const catalogue = asObject(data);
        const schema = typeof catalogue.schema === "string" ? catalogue.schema : null;
        const product = typeof catalogue.product === "string" ? catalogue.product : null;
        if (schema !== "gp.gpjacob.release-catalogue.v1" || product !== "GPJacob") {
          checks.push({
            id: "release-catalogue",
            label: "Desktop release & update check",
            status: "warn",
            summary: `Unrecognized release catalogue payload (schema: ${schema ?? "missing"}, product: ${product ?? "missing"}).`,
            guidance: "Verify the Hub URL points to a GPJacob Reporting Hub serving gp.gpjacob.release-catalogue.v1.",
          });
        } else {
          catalogueReleaseId = typeof catalogue.releaseId === "string" ? catalogue.releaseId : null;
          const roles = asObject(catalogue.roles);
          const desktopRole = asObject(roles["jacob-desktop"]);
          const platforms = Array.isArray(desktopRole.platforms)
            ? desktopRole.platforms as PlatformEntry[]
            : [];
          const targetId = platformKey(input.platform);
          const match = platforms.find((p) => p?.id === targetId || p?.os === input.platform);

          if (!match) {
            checks.push({
              id: "release-catalogue",
              label: "Desktop release & update check",
              status: "warn",
              summary: `Catalogue ${catalogueReleaseId ?? "(unversioned)"} has no entry for ${targetId}.`,
              guidance: "Check the Hub release catalogue for supported desktop platforms.",
            });
          } else {
            publisherVerified = Boolean(match.publisherVerification?.verified);
            downloadUrl = typeof match.downloadUrl === "string" && match.downloadUrl.trim()
              ? match.downloadUrl.trim()
              : null;
            setupPath = typeof match.setupPath === "string" && match.setupPath.trim()
              ? match.setupPath.trim()
              : null;
            const catalogueVersion = typeof match.version === "string" ? match.version : "unknown";
            const availability = typeof match.availabilityLabel === "string"
              ? match.availabilityLabel
              : (typeof match.availability === "string" ? match.availability : "candidate");

            if (downloadUrl && publisherVerified) {
              const sameVersion = catalogueVersion === input.currentVersion;
              updateStatus = sameVersion ? "current" : "update_available";
              checks.push({
                id: "release-catalogue",
                label: "Desktop release & update check",
                status: sameVersion ? "pass" : "warn",
                summary: sameVersion
                  ? `Running v${input.currentVersion}, matching published ${match.label ?? targetId} release (${catalogueReleaseId ?? catalogueVersion}).`
                  : `Running v${input.currentVersion}; published ${match.label ?? targetId} release v${catalogueVersion} is available.`,
                guidance: sameVersion
                  ? undefined
                  : "Download the signed release manually from the Hub install page and verify its SHA-256 before replacing this app.",
              });
            } else {
              updateStatus = "candidate_guidance";
              checks.push({
                id: "release-catalogue",
                label: "Desktop release & update check",
                status: "pass",
                summary: `Hub catalogue ${catalogueReleaseId ?? "(candidate)"} reports ${match.label ?? targetId}: ${availability} (v${catalogueVersion}; running native agent v${input.currentVersion}).`,
                guidance: "No signed direct download is published yet; use the QA package or setup guide from the Hub and verify SHA-256 manually.",
              });
            }
          }
        }
      }
    } catch (error) {
      checks.push({
        id: "release-catalogue",
        label: "Desktop release & update check",
        status: "warn",
        summary: `Could not read /kojie/release-catalogue (${formatError(error)}).`,
        guidance: "Verify the Hub API is up to date and reachable over your VPN.",
      });
    }
  }

  const baseReport = {
    checkedAt,
    hubApiBase,
    desktop: {
      version: input.currentVersion,
      platform: input.platform,
      arch: input.arch,
    },
    updateStatus,
    catalogueReleaseId,
    publisherVerified,
    downloadUrl,
    setupPath,
    checks,
  };

  return {
    ...baseReport,
    sanitizedSummaryText: formatSanitizedReport(baseReport),
  };
}
