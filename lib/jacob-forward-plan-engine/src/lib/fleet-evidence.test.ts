import { describe, expect, it } from 'vitest';
import { fleetNodeState, httpStatus, roleObservation, stateMessage, verifiedReport } from './fleet-evidence';
import { parseEscapeStatus, parseHubLocal } from './api';
import type { SignedFleet, EscapeStatus } from './api';

const at = Date.parse('2026-04-01T10:00:00Z');

describe('two-Pi role evidence', () => {
  const receipt = { nodeId: 'pi-1', role: 'sovereign', status: 'online' as const, lastReceivedAt: '2026-04-01T09:59:30Z', lastVerifiedAt: '2026-04-01T09:59:30Z', receiptHash: 'a'.repeat(64) };
  const fleet: SignedFleet = { nodes: [receipt], freshnessSeconds: 150, capturedAt: '2026-04-01T10:00:00Z' };
  it('uses exact signed roles rather than a node name, count or demo heartbeat', () => {
    expect(roleObservation(fleet, 'sovereign', at)).toMatchObject({ state: 'online', nodeId: 'pi-1' });
    expect(roleObservation(fleet, 'pentest', at).state).toBe('missing');
    expect(roleObservation({ ...fleet, nodes: [{ ...receipt, nodeId: 'pentest-demo', role: null }] }, 'pentest', at).state).toBe('missing');
    expect(roleObservation(null, 'pentest', at).state).toBe('unknown');
  });
  it('does not promote an expired, unenrolled or ambiguous role to fresh presence', () => {
    expect(roleObservation(fleet, 'sovereign', at + 151_000).state).toBe('stale');
    expect(roleObservation({ ...fleet, nodes: [{ ...receipt, status: 'enrolled' }] }, 'sovereign', at).state).toBe('enrolled');
    expect(roleObservation({ ...fleet, nodes: [receipt, { ...receipt, nodeId: 'pi-1-other' }] }, 'sovereign', at).state).toBe('ambiguous');
  });
});
const fleet: SignedFleet = {
  capturedAt: '2026-04-01T10:00:00Z', freshnessSeconds: 150,
  nodes: [{ nodeId: 'pi2', role: 'pentest', keyId: 'key-1', lastReceivedAt: '2026-04-01T09:59:50Z', lastVerifiedAt: '2026-04-01T09:59:50Z', receiptHash: 'abc', status: 'online' }],
};

describe('signed fleet boundary', () => {
  it('ages an online receipt into stale without relying on server status alone', () => {
    expect(fleetNodeState(fleet.nodes[0], fleet, at)).toBe('online');
    expect(fleetNodeState(fleet.nodes[0], fleet, at + 151_000)).toBe('stale');
    expect(fleetNodeState({ ...fleet.nodes[0], receiptHash: null }, fleet, at)).toBe('enrolled');
  });
  it('does not turn Mac Hub 409 into offline', () => {
    expect(httpStatus(new Error('API /hub → 409: mac_hub_required'))).toBe(409);
    expect(stateMessage(new Error('API /hub → 409: mac_hub_required'), 'hub')).toContain('does not mean the Hub is offline');
  });
  it('accepts the nested Mac Hub response contract and rejects malformed nodes', () => {
    const response = { hub: { hubId: 'mac-1', observedAt: '2026-04-01T10:00:00Z', source: 'local_hub_verified_receipt_database' }, nodes: [{ nodeId: 'pi-1', status: 'online', lastReceivedAt: '2026-04-01T09:59:50Z' }], capturedAt: '2026-04-01T10:00:00Z' };
    expect(parseHubLocal(response).hub.hubId).toBe('mac-1');
    expect(() => parseHubLocal({ ...response, nodes: [{ status: 'online' }] })).toThrow('Invalid Mac Hub observation');
  });
  it('keeps 403 restricted rather than empty or offline', () => {
    expect(stateMessage(new Error('API /fleet → 403'), 'fleet')).toMatch(/restricted/);
    expect(stateMessage(new Error('API /status → 403'), 'results')).toMatch(/unknown/);
  });
  it('only surfaces fresh, admin-authorized report provenance and not catalogue declarations', () => {
    const status: EscapeStatus = { ran: true, persisted: true, lastRun: { runId: 'AEPT-42', submittedBy: 'operator', startedAt: '2026-04-01T10:00:00Z', completedAt: '2026-04-01T10:00:01Z', reportSha256: 'a'.repeat(64), sealStatus: 'sealed', sealFailure: null, sealReceipt: 'receipt-1' }, lastReport: { runId: 'AEPT-42', ts: '2026-04-01T10:00:00Z', scenario: 'local simulation', platform: 'local', totalGates: 1, passed: 1, failed: 0, warned: 0, overallVerdict: 'PASS', gates: [], enclaveMode: false, honesty: 'application layer only' } };
    expect(verifiedReport(status, false)).toBeNull();
    expect(verifiedReport({ ran: false }, true)).toBeNull();
    expect(verifiedReport(status, true)?.runId).toBe('AEPT-42');
    expect(verifiedReport({ ...status, lastRun: { ...status.lastRun!, runId: 'other' } }, true)).toBeNull();
    const receipt = { merkleRoot: 'c'.repeat(64), aigpTag: 'd'.repeat(64), issuedAt: '2026-04-01T10:00:01Z' };
    expect(parseEscapeStatus({ ...status, lastRun: { ...status.lastRun, sealReceipt: receipt } }).lastRun?.sealReceipt).toEqual(receipt);
    expect(() => parseEscapeStatus({ ...status, lastRun: { ...status.lastRun, sealReceipt: '[object Object]' } })).toThrow('Invalid persisted test status');
  });
});