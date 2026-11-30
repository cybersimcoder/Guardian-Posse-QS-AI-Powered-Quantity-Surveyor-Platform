/**
 * Calculator adapters for the owner-scoped Pi telemetry read API.
 * Only server-accepted, signed packets enter either lane. A signed packet
 * authenticates its bytes; it does not calibrate an instrument or approve a
 * survey criterion.
 */
export interface PiPacket {
  id: number;
  node_id: string;
  payload: unknown;
  accepted: boolean;
  verified: boolean;
  crypto_status: string;
  receipt_hash: string | null;
  key_id: string | null;
  received_at: string;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
const byteCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const time = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));
const hash = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);

export function parsePiPackets(value: unknown): PiPacket[] {
  const packets = record(value)?.packets;
  if (!Array.isArray(packets)) throw new Error("Pi packet response has an invalid shape.");
  return packets.filter((entry): entry is PiPacket => {
    const p = record(entry);
    return !!p && Number.isSafeInteger(p.id) && (p.id as number) > 0 &&
      typeof p.node_id === "string" && p.node_id.length > 0 &&
      typeof p.accepted === "boolean" && typeof p.verified === "boolean" &&
      typeof p.crypto_status === "string" && time(p.received_at) &&
      (p.receipt_hash === null || hash(p.receipt_hash)) &&
      (p.key_id === null || typeof p.key_id === "string");
  });
}

export const signedPacket = (p: PiPacket): boolean =>
  p.accepted === true && p.verified === true && p.crypto_status === "verified" &&
  hash(p.receipt_hash) && !!p.key_id;

export interface DeviceCapacity {
  nodeId: string;
  packetId: number;
  receiptHash: string;
  receivedAt: string;
  observedAt: string;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryUsedPercent: number;
  diskUsedBytes: number;
  diskTotalBytes: number;
  diskUsedPercent: number;
  temperatureC: number | null;
}

/** The local-host collector uses bytes, not traffic rate or AP client counts. */
export function deviceCapacity(packet: PiPacket): DeviceCapacity | null {
  if (!signedPacket(packet)) return null;
  const payload = record(record(packet.payload)?.hostDiagnostics);
  if (payload?.schemaVersion !== 1 || payload.source !== "local_host_diagnostics" ||
    !time(payload.observedAt)) return null;
  const host = record(payload.host);
  const memory = record(host?.memory);
  const disk = record(host?.rootFilesystem);
  const thermal = record(host?.thermalZone0);
  if (!byteCount(memory?.totalBytes) || memory.totalBytes === 0 ||
    !byteCount(memory.freeBytes) || memory.freeBytes > memory.totalBytes ||
    !byteCount(disk?.totalBytes) || disk.totalBytes === 0 ||
    !byteCount(disk.availableBytes) || disk.availableBytes > disk.totalBytes) return null;
  return {
    nodeId: packet.node_id, packetId: packet.id, receiptHash: packet.receipt_hash!,
    receivedAt: packet.received_at, observedAt: payload.observedAt,
    memoryUsedBytes: memory.totalBytes - memory.freeBytes,
    memoryTotalBytes: memory.totalBytes,
    memoryUsedPercent: (memory.totalBytes - memory.freeBytes) / memory.totalBytes * 100,
    diskUsedBytes: disk.totalBytes - disk.availableBytes,
    diskTotalBytes: disk.totalBytes,
    diskUsedPercent: (disk.totalBytes - disk.availableBytes) / disk.totalBytes * 100,
    temperatureC: finite(thermal?.valueC) && thermal.valueC >= -40 && thermal.valueC <= 150
      ? thermal.valueC : null,
  };
}

export function latestHostPacket(packets: PiPacket[]): PiPacket | null {
  return packets.find(packet => {
    if (!signedPacket(packet)) return false;
    const payload = record(packet.payload);
    return payload && ("hostDiagnostics" in payload || "hostDiagnosticsStatus" in payload);
  }) ?? null;
}

export function currentDeviceCapacity(packet: PiPacket | null, now = Date.now()): DeviceCapacity | null {
  if (!packet) return null;
  const capacity = deviceCapacity(packet);
  if (!capacity) return null;
  const age = now - Date.parse(capacity.observedAt);
  return age >= -30_000 && age <= 10 * 60_000 ? capacity : null;
}

export interface InterfaceRate {
  interfaceName: string;
  nodeId: string;
  newerPacketId: number;
  olderPacketId: number;
  intervalSeconds: number;
  receiveBytesPerSecond: number;
  transmitBytesPerSecond: number;
}

/** Two observations of the same Pi interface and boot; never router/LAN totals. */
export function interfaceRate(newer: PiPacket, older: PiPacket): InterfaceRate | null {
  if (!deviceCapacity(newer) || !deviceCapacity(older) || newer.node_id !== older.node_id ||
    newer.id <= older.id) return null;
  const current = record(record(newer.payload)?.hostDiagnostics);
  const previous = record(record(older.payload)?.hostDiagnostics);
  const currentHost = record(current?.host);
  const previousHost = record(previous?.host);
  if (!byteCount(currentHost?.uptimeSeconds) || !byteCount(previousHost?.uptimeSeconds) ||
    currentHost.uptimeSeconds <= previousHost.uptimeSeconds) return null;
  const elapsed = (Date.parse(current!.observedAt as string) - Date.parse(previous!.observedAt as string)) / 1000;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 3600) return null;
  const currentInterfaces = record(currentHost.interfaces);
  const previousInterfaces = record(previousHost.interfaces);
  if (currentInterfaces?.trafficSource !== "local_kernel_interface_counters_since_boot" ||
    previousInterfaces?.trafficSource !== currentInterfaces.trafficSource ||
    !Array.isArray(currentInterfaces.names) || !Array.isArray(previousInterfaces.names)) return null;
  for (const item of currentInterfaces.names) {
    const next = record(item);
    if (typeof next?.name !== "string" || next.name === "lo" ||
      !/^[A-Za-z0-9_.:-]{1,32}$/.test(next.name)) continue;
    const old = previousInterfaces.names.map(record).find(p => p?.name === next.name);
    if (!byteCount(next.rxBytes) || !byteCount(next.txBytes) ||
      !byteCount(old?.rxBytes) || !byteCount(old.txBytes) ||
      next.rxBytes < old.rxBytes || next.txBytes < old.txBytes) continue;
    return {
      interfaceName: next.name, nodeId: newer.node_id,
      newerPacketId: newer.id, olderPacketId: older.id,
      intervalSeconds: elapsed,
      receiveBytesPerSecond: (next.rxBytes - old.rxBytes) / elapsed,
      transmitBytesPerSecond: (next.txBytes - old.txBytes) / elapsed,
    };
  }
  return null;
}

export interface PiSurveyHandoff {
  ownerUserId: string;
  nodeId: string;
  packetId: number;
  receiptHash: string;
  receivedAt: string;
  surveyUnitId: string;
  nuclide: string;
  sourceSha256: string;
  instrument: {
    manufacturer: string;
    model: string;
    serial: string;
    calibrationRecordId: string;
    calibratedAt: string;
    calibrationValidUntil: string;
  };
  referenceRecordedAt: string[];
  surveyRecordedAt: string[];
  reference: number[];
  survey: number[];
}

/**
 * Proposed Pi payload field for future instrument adapters:
 * calculatorMeasurements: { schemaVersion: 1, surveyUnitId, nuclide,
 * unit: "dpm/100cm2", readings: [{ kind: "reference" | "survey",
 * value, recordedAt }], instrument: { manufacturer, model, serial,
 * calibrationRecordId, calibratedAt, calibrationValidUntil },
 * source: { method: "operator_imported_json", sha256 } }.
 * No current host diagnostics collector emits this.
 * Only pre-normalized dpm/100cm² is accepted; CPM needs documented instrument
 * efficiency, background, geometry and calibration before conversion.
 */
export function surveyHandoff(packet: PiPacket, ownerUserId: string): PiSurveyHandoff | null {
  if (!signedPacket(packet) || !ownerUserId) return null;
  const data = record(record(packet.payload)?.calculatorMeasurements);
  const instrument = record(data?.instrument);
  const source = record(data?.source);
  const label = (value: unknown): value is string =>
    typeof value === "string" && /^[A-Za-z0-9 _./:-]{2,100}$/.test(value);
  if (!data || data.schemaVersion !== 1 || data.unit !== "dpm/100cm2" ||
    typeof data.surveyUnitId !== "string" || !/^[\w .:/-]{1,100}$/.test(data.surveyUnitId) ||
    typeof data.nuclide !== "string" || !/^[A-Za-z0-9-]{2,30}$/.test(data.nuclide) ||
    !Array.isArray(data.readings) || data.readings.length > 200 ||
    source?.method !== "operator_imported_json" || !hash(source.sha256) ||
    !label(instrument?.manufacturer) || !label(instrument.model) ||
    !label(instrument.serial) || !label(instrument.calibrationRecordId) ||
    !time(instrument.calibratedAt) || !time(instrument.calibrationValidUntil) ||
    Date.parse(instrument.calibrationValidUntil) <= Date.parse(instrument.calibratedAt)) return null;
  const reference: number[] = [];
  const survey: number[] = [];
  const referenceRecordedAt: string[] = [];
  const surveyRecordedAt: string[] = [];
  for (const entry of data.readings) {
    const reading = record(entry);
    if (!reading || (reading.kind !== "reference" && reading.kind !== "survey") ||
      !finite(reading.value) || reading.value < 0 || reading.value > 1e9 ||
      !time(reading.recordedAt)) return null;
    if (Date.parse(reading.recordedAt) < Date.parse(instrument.calibratedAt as string) ||
      Date.parse(reading.recordedAt) > Date.parse(instrument.calibrationValidUntil as string)) return null;
    (reading.kind === "reference" ? reference : survey).push(reading.value);
    (reading.kind === "reference" ? referenceRecordedAt : surveyRecordedAt).push(reading.recordedAt);
  }
  if (reference.length < 3 || survey.length < 3) return null;
  return {
    ownerUserId, nodeId: packet.node_id, packetId: packet.id,
    receiptHash: packet.receipt_hash!, receivedAt: packet.received_at,
    surveyUnitId: data.surveyUnitId, nuclide: data.nuclide,
    sourceSha256: source.sha256,
    instrument: {
      manufacturer: instrument.manufacturer as string, model: instrument.model as string,
      serial: instrument.serial as string, calibrationRecordId: instrument.calibrationRecordId as string,
      calibratedAt: instrument.calibratedAt as string,
      calibrationValidUntil: instrument.calibrationValidUntil as string,
    },
    reference, survey, referenceRecordedAt, surveyRecordedAt,
  };
}

// Transient, same-tab handoff. Never place owner-scoped survey readings in a
// URL, localStorage, or an unauthenticated calculator cache.
let pending: (PiSurveyHandoff & { expiresAt: number }) | null = null;
export function preparePiSurveyHandoff(value: PiSurveyHandoff): void {
  pending = { ...value, expiresAt: Date.now() + 5 * 60_000 };
}
export function consumePiSurveyHandoff(ownerUserId: string): PiSurveyHandoff | null {
  if (!pending || pending.ownerUserId !== ownerUserId || Date.now() > pending.expiresAt) {
    pending = null;
    return null;
  }
  const { expiresAt: _expiresAt, ...value } = pending;
  pending = null;
  return value;
}