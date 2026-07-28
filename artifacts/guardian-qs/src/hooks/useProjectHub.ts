/**
 * useProjectHub
 *
 * Fetches the shared Project Data Hub from the site-brief API.
 * Used by all document pages to auto-fill common fields and avoid
 * copy-paste between documents.
 *
 * Returns a typed ProjectHub object + save mutation.
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { bridgeGuardianContext } from "@/lib/guardianBridge";

const API_BASE = getApiBase();

export interface ProjectHub {
  id?: number;
  // Site Identity
  facilityName: string;
  licenseNumber: string;
  docketNumber: string;
  licenseeName: string;
  address: string;
  state: string;
  nrcRegion: string;
  reactorType: string;
  shutdownDate: string;
  // Radiological
  isotopes: string[];
  dcglValues: Record<string, number>;
  dcglUnits: string;
  dcglMethodology: string;
  backgroundLevel: string;
  // Decommissioning Program
  phase: string;
  decommAlternative: string;
  projectedTerminationDate: string;
  // Financial
  totalCostEstimate: string;
  contingencyPct: string;
  trustFundBalance: string;
  // Waste
  disposalFacility: string;
  wasteVolumeEstimate: string;
  primaryWasteClass: string;
  // Personnel
  rpsName: string;
  rpManager: string;
  rpSupervisor: string;
  rso: string;
  siteVP: string;
  contactEmail: string;
  // Organizations
  clientOrg: string;
  consultantOrg: string;
}

const EMPTY_HUB: ProjectHub = {
  facilityName: "", licenseNumber: "", docketNumber: "", licenseeName: "",
  address: "", state: "", nrcRegion: "", reactorType: "", shutdownDate: "",
  isotopes: [], dcglValues: {}, dcglUnits: "dpm/100cm²", dcglMethodology: "",
  backgroundLevel: "", phase: "", decommAlternative: "", projectedTerminationDate: "",
  totalCostEstimate: "", contingencyPct: "", trustFundBalance: "",
  disposalFacility: "", wasteVolumeEstimate: "", primaryWasteClass: "",
  rpsName: "", rpManager: "", rpSupervisor: "", rso: "", siteVP: "",
  contactEmail: "", clientOrg: "", consultantOrg: "",
};

function normalize(raw: Record<string, unknown> | null | undefined): ProjectHub {
  if (!raw) return EMPTY_HUB;
  return {
    id: raw.id as number | undefined,
    facilityName: (raw.facilityName as string) ?? "",
    licenseNumber: (raw.licenseNumber as string) ?? "",
    docketNumber: (raw.docketNumber as string) ?? "",
    licenseeName: (raw.licenseeName as string) ?? "",
    address: (raw.address as string) ?? "",
    state: (raw.state as string) ?? "",
    nrcRegion: (raw.nrcRegion as string) ?? "",
    reactorType: (raw.reactorType as string) ?? "",
    shutdownDate: (raw.shutdownDate as string) ?? "",
    isotopes: Array.isArray(raw.isotopes) ? raw.isotopes : [],
    dcglValues: (raw.dcglValues as Record<string, number>) ?? {},
    dcglUnits: (raw.dcglUnits as string) ?? "dpm/100cm²",
    dcglMethodology: (raw.dcglMethodology as string) ?? "",
    backgroundLevel: (raw.backgroundLevel as string) ?? "",
    phase: (raw.phase as string) ?? "",
    decommAlternative: (raw.decommAlternative as string) ?? "",
    projectedTerminationDate: (raw.projectedTerminationDate as string) ?? "",
    totalCostEstimate: (raw.totalCostEstimate as string) ?? "",
    contingencyPct: (raw.contingencyPct as string) ?? "",
    trustFundBalance: (raw.trustFundBalance as string) ?? "",
    disposalFacility: (raw.disposalFacility as string) ?? "",
    wasteVolumeEstimate: (raw.wasteVolumeEstimate as string) ?? "",
    primaryWasteClass: (raw.primaryWasteClass as string) ?? "",
    rpsName: (raw.rpsName as string) ?? "",
    rpManager: (raw.rpManager as string) ?? "",
    rpSupervisor: (raw.rpSupervisor as string) ?? "",
    rso: (raw.rso as string) ?? "",
    siteVP: (raw.siteVP as string) ?? "",
    contactEmail: (raw.contactEmail as string) ?? "",
    clientOrg: (raw.clientOrg as string) ?? "",
    consultantOrg: (raw.consultantOrg as string) ?? "",
  };
}

export function useProjectHub(projectId?: number | null) {
  const qc = useQueryClient();
  const params = projectId ? `?projectId=${projectId}` : "";

  const query = useQuery({
    queryKey: ["project-hub", projectId ?? "global"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/site-brief${params}`, { headers: apiHeaders() });
      if (!res.ok) return EMPTY_HUB;
      const data = await res.json();
      return normalize(data.brief);
    },
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: async (hub: Partial<ProjectHub>) => {
      const res = await fetch(`${API_BASE}/api/site-brief`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...hub, projectId: projectId ?? undefined }),
      });
      if (!res.ok) throw new Error("Save failed");
      return (await res.json()).brief;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-hub"] });
    },
  });

  const hub = query.data ?? EMPTY_HUB;
  const hasData = !!(query.data?.facilityName || query.data?.licenseNumber);

  // ── B15 producer (cross-app, Guardian → Kojie) ─────────────────────────────
  // Publish active project context so Kojie calculators can offer one-click
  // prefill. Only publishes when the hub actually has data; clears otherwise.
  // Re-runs only when meaningful identity/radiological fields change.
  useEffect(() => {
    if (!hasData) { bridgeGuardianContext.clear(); return; }
    bridgeGuardianContext.save({
      projectId: hub.id,
      facilityName: hub.facilityName,
      licenseNumber: hub.licenseNumber,
      phase: hub.phase,
      primaryIsotope: hub.isotopes[0] ?? "",
      isotopes: hub.isotopes,
      dcglValues: hub.dcglValues,
      dcglUnits: hub.dcglUnits,
    });
  }, [hasData, hub.id, hub.facilityName, hub.licenseNumber, hub.phase,
      hub.isotopes, hub.dcglValues, hub.dcglUnits]);

  return {
    hub,
    isLoaded: query.isSuccess,
    isLoading: query.isLoading,
    hasData,
    save: mutation.mutateAsync,
    isSaving: mutation.isPending,
  };
}
