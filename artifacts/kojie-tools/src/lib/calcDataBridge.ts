const TTL_MS = 24 * 60 * 60 * 1000;

function isExpired(ts: number): boolean {
  return Date.now() - ts > TTL_MS;
}

function save<T extends object>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ...data, _ts: Date.now() }));
  } catch {}
}

function load<T>(key: string): (T & { _ts: number }) | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts: number };
    if (isExpired(data._ts)) { localStorage.removeItem(key); return null; }
    return data;
  } catch { return null; }
}

export interface DcglBridgeData {
  isotope: string;
  dcglW: number;
  unit: string;
}

export interface SmearBridgeData {
  nuclide: string;
  ciM3: number;
  uciG: number;
  material: string;
}

export interface SmearInputBridgeData {
  dpmPer100: number;
  groupId: string;
  groupLabel: string;
}

export interface SampleSizeBridgeData {
  nmin: number;
  isotope: string;
  dcglW: number;
}

const K = {
  dcgl: "kojie_bridge_dcgl",
  smear: "kojie_bridge_smear",
  smearInput: "kojie_bridge_smear_input",
  sampleSize: "kojie_bridge_sample_size",
} as const;

export const bridgeDcgl = {
  save: (data: DcglBridgeData) => save(K.dcgl, data),
  load: () => load<DcglBridgeData>(K.dcgl),
  clear: () => { try { localStorage.removeItem(K.dcgl); } catch {} },
};

export const bridgeSmear = {
  save: (data: SmearBridgeData) => save(K.smear, data),
  load: () => load<SmearBridgeData>(K.smear),
  clear: () => { try { localStorage.removeItem(K.smear); } catch {} },
};

export const bridgeSmearInput = {
  save: (data: SmearInputBridgeData) => save(K.smearInput, data),
  load: () => load<SmearInputBridgeData>(K.smearInput),
  clear: () => { try { localStorage.removeItem(K.smearInput); } catch {} },
};

export const bridgeSampleSize = {
  save: (data: SampleSizeBridgeData) => save(K.sampleSize, data),
  load: () => load<SampleSizeBridgeData>(K.sampleSize),
  clear: () => { try { localStorage.removeItem(K.sampleSize); } catch {} },
};

export interface EvmBridgeData {
  bac: number;
  periods?: number;
}

const K_EVM = "kojie_bridge_evm";

export const bridgeEvm = {
  save: (data: EvmBridgeData) => save(K_EVM, data),
  load: () => load<EvmBridgeData>(K_EVM),
  clear: () => { try { localStorage.removeItem(K_EVM); } catch {} },
};

export interface FaultCurrentBridgeData {
  Isc_kA: number;
  voltage_V: number;
  phase: "3ph" | "1ph";
  Isc_panel_kA?: number | null;
}

const K_FAULT = "kojie_bridge_fault_current";

export const bridgeFaultCurrent = {
  save: (data: FaultCurrentBridgeData) => save(K_FAULT, data),
  load: () => load<FaultCurrentBridgeData>(K_FAULT),
  clear: () => { try { localStorage.removeItem(K_FAULT); } catch {} },
};
