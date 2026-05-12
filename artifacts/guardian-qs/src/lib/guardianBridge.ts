/**
 * guardianBridge — Reverse-direction cross-app bridges (Guardian QS → Kojie).
 *
 * Publishes the active Guardian QS project context to localStorage so that
 * Kojie Tools calculators (Hotspot Evaluator, Scan MDC, Air Sample, etc.)
 * can offer one-click prefill of facility, primary isotope and DCGL_W when
 * the user opens a calculator in the same browser session.
 *
 * Mirrors the producer side of the existing Kojie → Guardian bridges; storage
 * key is namespaced "guardian_bridge_*" so consumers can distinguish source.
 */

const KEY = "guardian_bridge_project_context";

export interface GuardianContextBridgeData {
  projectId?: number;
  facilityName: string;
  licenseNumber: string;
  phase: string;
  primaryIsotope: string;
  isotopes: string[];
  dcglValues: Record<string, number>;
  dcglUnits: string;
}

export const bridgeGuardianContext = {
  save(data: GuardianContextBridgeData): void {
    try {
      // Suppress noise: nothing to publish unless we have at least a facility
      // name OR an isotope list — empty hubs should not poke the bridge.
      if (!data.facilityName && data.isotopes.length === 0) {
        try { localStorage.removeItem(KEY); } catch {}
        return;
      }
      localStorage.setItem(KEY, JSON.stringify({ ...data, _ts: Date.now() }));
    } catch {}
  },
  clear(): void {
    try { localStorage.removeItem(KEY); } catch {}
  },
};
