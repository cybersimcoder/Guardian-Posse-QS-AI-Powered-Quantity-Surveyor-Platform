import { useQuery, useMutation } from '@tanstack/react-query';

// ─── Pi Node Status ───────────────────────────────────────────────────────────

export type PiNodeStatus = {
  ok: boolean;
  generatedAt: string;
  hardware: {
    tier: string | null;
    totalRamMb: number | null;
    boardModel: string | null;
    cryptoOffload: boolean | null;
    profiledAt: string | null;
  };
  codebook: {
    tier: string | null;
    hash: string | null;
    adaptedAt: string | null;
  };
  patch: {
    currentVersion: string | null;
    lastPatchTs: string | null;
    lastPatchStatus: string | null;
    recencyStatus: 'green' | 'amber' | 'red' | 'unknown';
  };
  network: { deviceCount: number };
  dataQuality: {
    hwProfile: boolean;
    codebookProfile: boolean;
    patchState: boolean;
    sdepReceipt: boolean;
  };
};

export const getPiNodeStatusQueryKey = () => ['piNodeStatus'];

export function useGetPiNodeStatus(options?: { query?: Record<string, unknown> }) {
  return useQuery<PiNodeStatus>({
    queryKey: getPiNodeStatusQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/pi-node/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PiNodeStatus>;
    },
    refetchInterval: 30_000,
    retry: 1,
    ...options?.query,
  });
}

export type FpeDashboard = { totalProjects: number, activeProjects: number, totalActivities: number, projectsWithSimulation: number, portfolioHealthSummary: { green: number, yellow: number, red: number }, recentProjects: any[], avgSpi: number, avgCpi: number };
export type FpeProject = { id: number, name: string, description?: string, dataDate: string, status: string, totalActivities: number, subprojects: string[], hasSimulation: boolean };
export type FpeActivity = { id: number, projectId: number, activityId: string, wbsCode?: string, activityName: string, subproject?: string, percentComplete?: number, optimisticDuration?: number, mostLikelyDuration?: number, pessimisticDuration?: number, riskLevel?: string, totalFloat?: number, isCritical: boolean };
export type FpeActivityUpdateRiskLevel = "low" | "medium" | "high" | "critical";
export type ImportFpeFileBodyFileType = "xer" | "p6xml" | "csv_schedule" | "csv_cost" | "excel" | "json" | "wbs";
export type FpeExportRequestFormat = string;
export type FpeExportRequestConfidenceLevel = string;
export type FpeInterrelationNode = { id: string, label: string, subproject?: string, isCritical: boolean, totalFloat: number, uncertaintyScore: number, riskLevel?: string };
export type FpeSimulationRequestDistributionType = string;

export const getGetFpeDashboardQueryKey = () => ['fpeDashboard'];
export function useGetFpeDashboard(options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeDashboardQueryKey(),
    queryFn: () => ({
      totalProjects: 12,
      activeProjects: 8,
      totalActivities: 45020,
      projectsWithSimulation: 3,
      portfolioHealthSummary: { green: 6, yellow: 4, red: 2 },
      recentProjects: [
        { id: 1, name: 'Hanford Tank Farm C-104', description: 'Retrieval ops', dataDate: '2025-01-01', status: 'active', totalActivities: 450, subprojects: ['C104-A'], hasSimulation: true }
      ],
      avgSpi: 0.95,
      avgCpi: 1.02
    }),
    ...options?.query
  });
}

export const getListFpeProjectsQueryKey = () => ['fpeProjects'];
export function useListFpeProjects(options?: any) {
  return useQuery<FpeProject[]>({
    queryKey: getListFpeProjectsQueryKey(),
    queryFn: () => [
      { id: 1, name: 'Hanford Tank Farm C-104', description: 'Retrieval ops', dataDate: '2025-01-01', status: 'active', totalActivities: 450, subprojects: ['C104-A'], hasSimulation: true }
    ],
    ...options?.query
  });
}

export const getGetFpeProjectQueryKey = (id: number) => ['fpeProject', id];
export function useGetFpeProject(id: number, options?: any) {
  return useQuery<FpeProject>({
    queryKey: getGetFpeProjectQueryKey(id),
    queryFn: () => ({ id, name: `Project ${id}`, description: 'Mock project', dataDate: '2025-01-01', status: 'active', totalActivities: 450, subprojects: ['Sub-1', 'Sub-2'], hasSimulation: true }),
    ...options?.query
  });
}

export function useCreateFpeProject() {
  return useMutation<any, any, any>({
    mutationFn: async (vars: any) => ({ id: Math.floor(Math.random()*1000), ...vars.data, status: 'active', totalActivities: 0, subprojects: [], hasSimulation: false })
  });
}

export function useImportFpeFile() {
  return useMutation<any, any, any>({
    mutationFn: async (vars: any) => ({ fileId: 1, activitiesImported: 100, subprojectsFound: ['A'], warnings: [], parseTimeMs: 100 })
  });
}

export function useDeleteFpeProject() {
  return useMutation<any, any, any>({
    mutationFn: async (vars: any) => true
  });
}

export const getListFpeActivitiesQueryKey = (id: number, params?: any) => ['fpeActivities', id, params];
export function useListFpeActivities(id: number, params?: any, options?: any) {
  return useQuery<FpeActivity[]>({
    queryKey: getListFpeActivitiesQueryKey(id, params),
    queryFn: () => [
      { id: 1, projectId: id, activityId: 'A1000', activityName: 'Mobilize', percentComplete: 100, isCritical: false, optimisticDuration: 10, mostLikelyDuration: 12, pessimisticDuration: 15, totalFloat: 10, riskLevel: 'low' },
      { id: 2, projectId: id, activityId: 'A1010', activityName: 'Excavation', percentComplete: 50, isCritical: true, optimisticDuration: 20, mostLikelyDuration: 25, pessimisticDuration: 40, totalFloat: 0, riskLevel: 'high' },
    ],
    ...options?.query
  });
}

export function useUpdateFpeActivity() {
  return useMutation<any, any, any>({ mutationFn: async () => true });
}

export const getGetFpeVarianceQueryKey = (id: number) => ['fpeVariance', id];
export function useGetFpeVariance(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeVarianceQueryKey(id),
    queryFn: () => ({
      projectId: id,
      dataDate: '2025-01-01',
      overallSv: -15, overallSpi: 0.95, overallCv: 50000, overallCpi: 1.05, overallBac: 1000000, overallEac: 950000, overallEtc: 500000,
      bySubproject: [
        { subproject: 'Sub-1', activityCount: 100, sv: -10, spi: 0.9, cv: -20000, cpi: 0.95, bac: 500000, eac: 520000, percentComplete: 45, criticalCount: 5, healthStatus: 'yellow' }
      ],
      svTrend: [{ period: 'Jan', value: 0 }, { period: 'Feb', value: -5 }, { period: 'Mar', value: -15 }],
      cpiTrend: [{ period: 'Jan', value: 1.0 }, { period: 'Feb', value: 1.02 }, { period: 'Mar', value: 1.05 }]
    }),
    ...options?.query
  });
}

export const getGetFpeInterrelationsQueryKey = (id: number) => ['fpeInterrelations', id];
export function useGetFpeInterrelations(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeInterrelationsQueryKey(id),
    queryFn: () => ({
      projectId: id,
      nodes: [
        { id: 'A1000', label: 'Mobilize', isCritical: false, totalFloat: 10, uncertaintyScore: 0.1, riskLevel: 'low' },
        { id: 'A1010', label: 'Excavation', isCritical: true, totalFloat: 0, uncertaintyScore: 0.8, riskLevel: 'high' }
      ],
      edges: [{ from: 'A1000', to: 'A1010', lag: 0, relationshipType: 'FS', isCritical: false }],
      criticalPath: ['A1010'],
      longestPath: 450,
      floatDistribution: { negative: 0, zero: 45, low: 100, medium: 200, high: 105 }
    }),
    ...options?.query
  });
}

export const getGetFpeSimulationQueryKey = (id: number) => ['fpeSimulation', id];
export function useGetFpeSimulation(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeSimulationQueryKey(id),
    queryFn: () => ({
      id: 1, projectId: id, runCount: 1000, distributionType: 'pert_beta',
      p10FinishDate: '2025-10-01', p50FinishDate: '2025-11-15', p80FinishDate: '2025-12-20', p90FinishDate: '2026-01-10',
      p10TotalCost: 900000, p50TotalCost: 950000, p80TotalCost: 1050000, p90TotalCost: 1100000,
      meanDurationDays: 465.5, stdDevDays: 25.2,
      completionDistribution: [
        { label: 'Oct', count: 100, cumulative: 100 },
        { label: 'Nov', count: 500, cumulative: 600 },
        { label: 'Dec', count: 300, cumulative: 900 },
        { label: 'Jan', count: 100, cumulative: 1000 }
      ],
      costDistribution: [],
      sCurveData: [
        { date: 'Oct', p10: 10, p50: 5, p80: 2, p90: 1 },
        { date: 'Nov', p10: 80, p50: 50, p80: 20, p90: 10 },
        { date: 'Dec', p10: 100, p50: 95, p80: 80, p90: 60 }
      ],
      runDurationMs: 1500, createdAt: new Date().toISOString()
    }),
    ...options?.query
  });
}

export function useRunFpeSimulation() {
  return useMutation<any, any, any>({ mutationFn: async (vars: any) => ({ runCount: vars.data.runCount }) });
}

export const getGetFpeTornadoQueryKey = (id: number) => ['fpeTornado', id];
export function useGetFpeTornado(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeTornadoQueryKey(id),
    queryFn: () => ({
      projectId: id, baselineDurationDays: 450,
      items: [
        { activityId: 'A1010', activityName: 'Excavation', subproject: 'Sub-1', lowImpactDays: -10, highImpactDays: 25, swingDays: 35, sensitivityRank: 1 }
      ]
    }),
    ...options?.query
  });
}

export const getGetFpeForwardPlanQueryKey = (id: number) => ['fpeForwardPlan', id];
export function useGetFpeForwardPlan(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeForwardPlanQueryKey(id),
    queryFn: () => ({
      projectId: id, dataDate: '2025-01-01',
      milestones: [
        { activityId: 'M100', name: 'Project Complete', subproject: 'Sub-1', baselineDate: '2025-11-01', p10Date: '2025-10-15', p50Date: '2025-11-15', p80Date: '2025-12-10', p90Date: '2025-12-30', floatDays: 0, isCritical: true, riskLevel: 'high' }
      ],
      ganttBands: [
        { subproject: 'Sub-1', p10Start: '2025-01-01', p50Start: '2025-01-01', p80Start: '2025-01-01', p10Finish: '2025-10-15', p50Finish: '2025-11-15', p80Finish: '2025-12-10', activityCount: 100, healthStatus: 'yellow' }
      ],
      recommendedFinishDate: '2025-12-10', confidenceStatement: 'P80 confidence indicates completion by Dec 10'
    }),
    ...options?.query
  });
}

export function useExportFpeProject() {
  return useMutation<any, any, any>({ mutationFn: async () => new Blob(['mock data'], { type: 'text/plain' }) });
}
