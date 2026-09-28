import { describe, expect, it } from "vitest";
import {
  consumePiSurveyHandoff, currentDeviceCapacity, deviceCapacity, interfaceRate, latestHostPacket, parsePiPackets,
  preparePiSurveyHandoff, surveyHandoff, type PiPacket,
} from "../piCalculatorBridge";

const sample: PiPacket = {
  id: 12, node_id: "pi-alpha", accepted: true, verified: true,
  crypto_status: "verified", key_id: "device-key", receipt_hash: "a".repeat(64),
  received_at: "2026-09-28T12:00:01Z",
  payload: { role: "sovereign", hostDiagnostics: {
    schemaVersion: 1, source: "local_host_diagnostics", observedAt: "2026-09-28T12:00:00Z",
    host: {
      memory: { totalBytes: 1000, freeBytes: 250 },
      rootFilesystem: { totalBytes: 2000, availableBytes: 500 },
      thermalZone0: { valueC: 40.5 },
    },
  } },
};

describe("Pi calculator bridge", () => {
  it("rejects invalid response envelopes and excludes invalid packet rows", () => {
    expect(() => parsePiPackets({ packets: {} })).toThrow("invalid shape");
    expect(parsePiPackets({ packets: [sample, { id: "bad" }] })).toHaveLength(1);
  });

  it("calculates host capacity from signed byte counters, not asserted percentages", () => {
    expect(deviceCapacity(sample)).toMatchObject({
      memoryUsedBytes: 750, memoryUsedPercent: 75,
      diskUsedBytes: 1500, diskUsedPercent: 75, temperatureC: 40.5,
    });
    expect(deviceCapacity({ ...sample, verified: false })).toBeNull();
    expect(deviceCapacity({ ...sample, accepted: false })).toBeNull();
    expect(deviceCapacity({ ...sample, crypto_status: "legacy" })).toBeNull();
    expect(deviceCapacity({ ...sample, receipt_hash: null })).toBeNull();
    expect(deviceCapacity({ ...sample, payload: { hostDiagnostics: { ...(sample.payload as {hostDiagnostics: object}).hostDiagnostics, host: {
      memory: { totalBytes: 10, freeBytes: 20 },
      rootFilesystem: { totalBytes: 2000, availableBytes: 500 },
    } } } })).toBeNull();
  });

  it("hides host capacity after opt-out or a stale observation", () => {
    const disabled = { ...sample, id: 13, payload: { role: "sovereign", hostDiagnosticsStatus: "disabled" } };
    expect(latestHostPacket([disabled, sample])).toBe(disabled);
    expect(currentDeviceCapacity(latestHostPacket([disabled, sample]),
      Date.parse("2026-09-28T12:00:02Z"))).toBeNull();
    expect(currentDeviceCapacity(sample, Date.parse("2026-09-28T12:11:00Z"))).toBeNull();
    expect(currentDeviceCapacity(sample, Date.parse("2026-09-28T12:01:00Z"))).not.toBeNull();
  });

  it("derives host interface byte rate only from matching signed boot counters", () => {
    const withCounters = (id: number, timestamp: string, uptime: number, rx: number, tx: number): PiPacket => ({
      ...sample, id, payload: { hostDiagnostics: {
        ...(sample.payload as {hostDiagnostics: object}).hostDiagnostics, observedAt: timestamp,
        host: {
          ...((sample.payload as { hostDiagnostics: {host: object} }).hostDiagnostics.host), uptimeSeconds: uptime,
          interfaces: { trafficSource: "local_kernel_interface_counters_since_boot",
            names: [{ name: "eth0", rxBytes: rx, txBytes: tx }] },
        },
      } },
    });
    const older = withCounters(11, "2026-09-28T12:00:00Z", 100, 1000, 2000);
    const newer = withCounters(12, "2026-09-28T12:01:00Z", 160, 1600, 3200);
    expect(interfaceRate(newer, older)).toMatchObject({
      interfaceName: "eth0", intervalSeconds: 60,
      receiveBytesPerSecond: 10, transmitBytesPerSecond: 20,
    });
    expect(interfaceRate({ ...newer, verified: false }, older)).toBeNull();
    expect(interfaceRate(withCounters(12, "2026-09-28T12:01:00Z", 20, 1600, 3200), older)).toBeNull();
    expect(interfaceRate(withCounters(12, "2026-09-28T12:01:00Z", 160, 100, 3200), older)).toBeNull();
    expect(interfaceRate({ ...newer, node_id: "other-pi" }, older)).toBeNull();
  });

  const measurements = {
    schemaVersion: 1, surveyUnitId: "SU-1", nuclide: "Cs-137", unit: "dpm/100cm2",
    source: { method: "operator_imported_json", sha256: "b".repeat(64) },
    instrument: { manufacturer: "Example Manufacturer", model: "Model A", serial: "SN-1",
      calibrationRecordId: "CAL-1", calibratedAt: "2026-09-01T00:00:00Z",
      calibrationValidUntil: "2026-10-01T00:00:00Z" },
    readings: [
      ...[10, 11, 12].map(value => ({ kind: "reference", value, recordedAt: "2026-09-28T12:00:00Z" })),
      ...[13, 14, 15].map(value => ({ kind: "survey", value, recordedAt: "2026-09-28T12:01:00Z" })),
    ],
  };
  const packetWithSurvey = (data: unknown, overrides: Partial<PiPacket> = {}): PiPacket =>
    ({ ...sample, payload: { calculatorMeasurements: data }, ...overrides });

  it("accepts only complete same-packet typed WRS inputs in exact units", () => {
    expect(surveyHandoff(packetWithSurvey(measurements), "owner-1")).toMatchObject({
      reference: [10, 11, 12], survey: [13, 14, 15], nuclide: "Cs-137",
    });
    expect(surveyHandoff(packetWithSurvey({ ...measurements, unit: "CPM" }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey({ ...measurements, source: undefined }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey({ ...measurements, instrument: undefined }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey({ ...measurements, instrument: { ...measurements.instrument,
      calibrationValidUntil: "2026-09-20T00:00:00Z" } }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey({ ...measurements, readings: measurements.readings.slice(0, 5) }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey({ ...measurements, readings: [
      ...measurements.readings.slice(0, 5), { kind: "survey", value: "15", recordedAt: "2026-09-28T12:01:00Z" },
    ] }), "owner-1")).toBeNull();
    expect(surveyHandoff(packetWithSurvey(measurements, { accepted: false }), "owner-1")).toBeNull();
  });

  it("hands readings to the same signed-in owner only once", () => {
    const handoff = surveyHandoff(packetWithSurvey(measurements), "owner-1")!;
    preparePiSurveyHandoff(handoff);
    expect(consumePiSurveyHandoff("owner-2")).toBeNull();
    preparePiSurveyHandoff(handoff);
    expect(consumePiSurveyHandoff("owner-1")).toEqual(handoff);
    expect(consumePiSurveyHandoff("owner-1")).toBeNull();
  });
});