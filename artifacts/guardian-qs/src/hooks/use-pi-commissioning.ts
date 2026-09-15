import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

const API = getApiBase();

export type CommissioningState =
  | "NOT_COMMISSIONED"
  | "INSTALLER_ISSUED"
  | "TELEMETRY_ACCEPTED"
  | "LIVE"
  | "STALE"
  | "ACTION_REQUIRED";

export interface CommissioningFleetStatus {
  role: string;
  name: string;
  installerTarget: string;
  state: CommissioningState;
  installerIssuedAt: string | null;
  firstTelemetryAt: string | null;
  lastTelemetryAt: string | null;
  reportedNodeId: string | null;
  receiptType: string;
  telemetryAccepted: boolean;
}

export interface CommissioningEvent {
  role: string;
  eventType: string;
  fromState: string | null;
  toState: string | null;
  reportedNodeId: string | null;
  receiptId: number | null;
  occurredAt: string;
}

export interface CommissioningAlert {
  role: string;
  alertType: string;
  severity: string;
  message: string;
  reportedNodeId: string | null;
  observedAt: string | null;
  resolvedAt: string | null;
}

export function usePiCommissioningData() {
  return useQuery<{
    ok: boolean;
    fleet: CommissioningFleetStatus[];
    events: CommissioningEvent[];
  }>({
    queryKey: ["pi-commissioning"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/pi-commissioning`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch commissioning data");
      return res.json();
    },
    refetchInterval: 15_000,
  });
}

export function usePiCommissioningAlerts() {
  return useQuery<{ ok: boolean; alerts: CommissioningAlert[] }>({
    queryKey: ["pi-commissioning", "alerts"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/pi-commissioning/alerts`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch commissioning alerts");
      return res.json();
    },
    refetchInterval: 15_000,
  });
}

export function useIssueInstaller() {
  const queryClient = useQueryClient();
  return useMutation<{
    ok: boolean;
    installer: {
      role: string;
      target: string;
      scriptUrl: string;
      issuedAt: string;
      expiresAt: string;
      reissued: boolean;
    };
  }, Error, { role: string; reissue?: boolean }>({
    mutationFn: async ({ role, reissue }) => {
      const res = await fetch(`${API}/api/pi-commissioning/${role}/installer`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ reissue }),
      });
      if (!res.ok) throw new Error("Failed to issue installer");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pi-commissioning"] });
    },
  });
}

export function useRunHealthSweep() {
  const queryClient = useQueryClient();
  return useMutation<{
    ok: boolean;
    checkedAt: string;
    statuses: CommissioningFleetStatus[];
  }, Error, void>({
    mutationFn: async () => {
      const res = await fetch(`${API}/api/pi-commissioning/health-sweep`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to run health sweep");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pi-commissioning"] });
      queryClient.invalidateQueries({ queryKey: ["pi-commissioning", "alerts"] });
    },
  });
}
