// Contract guards: no unscoped legacy keys or volatile demo heartbeat may be
// presented as signed account presence. A reload must query a fresh scope.
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import PiFleet from './pi-fleet';
import PiFleetDefense from './pi-fleet-defense';
import type { EscapeStatus } from '@/lib/api';

const refetchSigned = vi.fn();
const refetchHub = vi.fn();
const refetchCampaign = vi.fn();
const refetchStatus = vi.fn();
const refetchGates = vi.fn();
const signed = vi.hoisted(() => ({ scopeUnavailable: false, isFetchedAfterMount: true, isFetching: false, isError: false, data: { nodes: [], freshnessSeconds: 150, capturedAt: '2026-04-01T10:00:00Z' }, dataUpdatedAt: Date.now(), refetch: vi.fn() }));
const hub = vi.hoisted(() => ({ scopeUnavailable: false, isFetchedAfterMount: true, isFetching: false, isError: true, error: new Error('API /hub → 409: mac_hub_required'), refetch: vi.fn(), data: undefined as undefined | { hub: {hubId: string; observedAt: string; source: string}; nodes: {nodeId: string; status: string; lastReceivedAt: string | null}[] } }));
const campaign = vi.hoisted(() => ({ scopeUnavailable: false, isFetchedAfterMount: true, isFetching: false, isError: true, error: new Error('API /campaign-posture → 403'), data: undefined as undefined | { ok: true; capturedAt: string; activeExecution: { state: 'not_established' | 'key_bound'; actionAllowed: false; reason: string }; activeBindings: Array<{ campaignId: string; nodeId: string; keyId: string; state: 'bound' | 'stale' | 'blocked'; targetHostnames: string[]; approvedTechniques: string[]; windowStart: string | null; windowEnd: string | null; authorizationHash: string; actionAllowed: false }>; passiveCampaigns: Array<{ campaignId: string; state: string; targetHostnames: string[]; windowStart: string | null; windowEnd: string | null; authorizationHash: string | null }> } }));
const status = vi.hoisted(() => ({ scopeUnavailable: false, isFetchedAfterMount: true, isFetching: false, isError: true, error: new Error('API /status → 403'), refetch: vi.fn(), data: undefined as EscapeStatus | undefined }));
const gates = vi.hoisted(() => ({ isLoading: false, isFetching: false, isError: false, data: { scenario: 'local simulation', gates: [{ id: 'GATE-01', name: 'Network egress', attackVector: 'External fetch', defense: 'Application guard' }] }, refetch: vi.fn() }));
vi.mock('@/lib/api', () => ({ useGetSignedPiFleet: () => ({ ...signed, refetch: refetchSigned }), useGetHubLocalFleet: () => ({ ...hub, refetch: refetchHub }), useGetPi2CampaignPosture: () => ({ ...campaign, refetch: refetchCampaign }), useGetEscapeStatus: () => ({ ...status, refetch: refetchStatus }), useGetEscapeGates: () => ({ ...gates, refetch: refetchGates }) }));
vi.mock('@/components/fpe/shell', () => ({ PageHeader: ({ title, actions }: { title: string; actions: React.ReactNode }) => <header><h1>{title}</h1>{actions}</header> }));

describe('fleet pages', () => {
  it('renders account-scoped empty and Hub 409 separately; manually refetches both', () => {
    render(<PiFleet />);
    expect(screen.getByTestId('status-role-sovereign').textContent).toBe('No owner-bound role receipt');
    expect(screen.getByTestId('status-role-pentest').textContent).toBe('No owner-bound role receipt');
    expect(screen.getByTestId('card-role-pentest').textContent).toMatch(/approved, active campaign/);
    expect(screen.getByTestId('status-active-authority').textContent).toMatch(/not established/);
    expect(screen.getByTestId('status-campaign-error').textContent).toMatch(/restricted/);
    expect(screen.getByTestId('status-signed-empty').textContent).toMatch(/excludes legacy unscoped keys/);
    expect(screen.getByTestId('status-hub-error').textContent).toMatch(/not mean the Hub is offline/);
    fireEvent.click(screen.getByTestId('button-refresh-fleet'));
    expect(refetchSigned).toHaveBeenCalled();
    expect(refetchHub).toHaveBeenCalled();
    expect(refetchCampaign).toHaveBeenCalled();
  });
  it('shows only owner-bound passive context without promoting it to active clearance', () => {
    cleanup();
    campaign.isError = false;
    campaign.data = { ok: true, capturedAt: new Date().toISOString(), activeExecution: { state: 'not_established', actionAllowed: false, reason: 'No key binding' }, activeBindings: [], passiveCampaigns: [{ campaignId: 'passive-a', state: 'approved_for_passive_evidence', targetHostnames: ['gpcybersecurity.com'], windowStart: null, windowEnd: null, authorizationHash: 'a'.repeat(64) }] };
    render(<PiFleet />);
    expect(screen.getByTestId('status-campaign-context').textContent).toContain('passive-a');
    expect(screen.getByTestId('status-active-authority').textContent).toMatch(/Do not run a test/);
    campaign.data = undefined;
    campaign.isError = true;
  });
  it('shows an exact active key binding without treating it as execution approval', () => {
    cleanup();
    campaign.isError = false;
    campaign.data = { ok: true, capturedAt: new Date().toISOString(), activeExecution: { state: 'key_bound', actionAllowed: false, reason: 'Signed commands still required' }, passiveCampaigns: [], activeBindings: [{ campaignId: 'active-a', nodeId: 'pi2-a', keyId: 'key-a', state: 'bound', targetHostnames: ['gpcybersecurity.com'], approvedTechniques: ['l4scan'], windowStart: new Date(Date.now()-1000).toISOString(), windowEnd: new Date(Date.now()+60000).toISOString(), authorizationHash: 'b'.repeat(64), actionAllowed: false }] };
    render(<PiFleet />);
    expect(screen.getByTestId('binding-active-a').textContent).toMatch(/key-a.*execution not cleared|execution not cleared/);
    expect(screen.getByTestId('status-active-authority').textContent).toContain('Command execution NOT cleared');
    campaign.data = undefined;
    campaign.isError = true;
  });
  it('keeps catalogue-only controls distinct from restricted admin results', () => {
    render(<PiFleetDefense />);
    expect(screen.getByTestId('status-result-error').textContent).toMatch(/restricted/);
    expect(screen.getByTestId('status-gate-GATE-01').textContent).toMatch(/Catalogue only/);
    expect(screen.queryByText(/actual OpenAI breach/i)).toBeTruthy();
    fireEvent.click(screen.getByTestId('button-refresh-defense'));
    expect(refetchStatus).toHaveBeenCalled();
    expect(refetchGates).toHaveBeenCalled();
  });
  it('does not display a previous owner snapshot during reload/revalidation', () => {
    cleanup();
    signed.isFetching = true;
    const view = render(<PiFleet />);
    expect(screen.getByTestId('status-role-sovereign').textContent).toBe('Evidence unavailable');
    expect(screen.queryByTestId('status-signed-empty')).toBeNull();
    expect(screen.getByLabelText('Loading signed fleet')).toBeTruthy();
    signed.isFetching = false;
    view.rerender(<PiFleet />);
    expect(screen.getByTestId('status-signed-empty')).toBeTruthy();
    view.unmount();
  });
  it('renders a successful nested Mac Hub contract without inferring physical adjacency', () => {
    cleanup();
    hub.isError = false;
    hub.data = { hub: {hubId:'mac-hub-1', observedAt:'2026-04-01T10:00:00Z', source:'local_hub_verified_receipt_database'}, nodes:[{nodeId:'pi-local',status:'online',lastReceivedAt:'2026-04-01T09:59:50Z'}] };
    render(<PiFleet />);
    expect(screen.getByTestId('status-hub-observation').textContent).toContain('mac-hub-1');
    expect(screen.getByTestId('status-hub-observation').textContent).toContain('pi-local');
    expect(screen.getByTestId('status-hub-observation').textContent).toContain('LAN adjacency and physical location are not verified');
    hub.isError = true;
    hub.data = undefined;
  });
  it('shows persisted hash and failed seal without an unqualified passing result', () => {
    cleanup();
    status.isError = false;
    status.data = {
      ran: true, persisted: true,
      lastRun: { runId: 'AEPT-9', submittedBy: 'admin', startedAt: '2026-04-01T10:00:00Z', completedAt: '2026-04-01T10:00:01Z', reportSha256: 'b'.repeat(64), sealStatus: 'failed', sealFailure: 'receipt unavailable', sealReceipt: null },
      lastReport: { runId: 'AEPT-9', ts: '2026-04-01T10:00:00Z', scenario: 'synthetic', platform: 'local', totalGates: 1, passed: 1, failed: 0, warned: 0, overallVerdict: 'PASS', enclaveMode: false, honesty: 'local only', gates: [{ gateId: 'GATE-01', name: 'Network egress', attackVector: 'External fetch', defense: 'Application guard', verdict: 'PASS', evidence: 'Synthetic test blocked', durationMs: 1 }] },
    };
    render(<PiFleetDefense />);
    expect(screen.getByTestId('status-report').textContent).toContain('SEAL FAILED');
    expect(screen.getByTestId('text-report-hash').textContent).toContain('b'.repeat(64));
    expect(screen.getByTestId('status-gate-GATE-01').textContent).toContain('seal failed; unqualified');
    status.data = undefined;
    status.isError = true;
  });
  it('renders structured receipt identifiers without object coercion or claiming independent attestation', () => {
    cleanup();
    status.isError = false;
    status.data = {
      ran: true, persisted: true,
      lastRun: { runId: 'AEPT-10', submittedBy: 'admin', startedAt: '2026-04-01T10:00:00Z', completedAt: '2026-04-01T10:00:01Z', reportSha256: 'b'.repeat(64), sealStatus: 'sealed', sealFailure: null, sealReceipt: { merkleRoot: 'c'.repeat(64), aigpTag: 'd'.repeat(64), issuedAt: '2026-04-01T10:00:01Z' } },
      lastReport: { runId: 'AEPT-10', ts: '2026-04-01T10:00:00Z', scenario: 'synthetic', platform: 'local', totalGates: 0, passed: 0, failed: 0, warned: 0, overallVerdict: 'PASS', enclaveMode: false, honesty: 'local only', gates: [] },
    };
    render(<PiFleetDefense />);
    const identifiers = screen.getByTestId('text-seal-receipt').textContent ?? '';
    expect(identifiers).toContain('c'.repeat(64));
    expect(identifiers).toContain('d'.repeat(64));
    expect(identifiers).not.toContain('[object Object]');
    expect(screen.getByText(/does not independently recompute the digest or verify the seal/)).toBeTruthy();
    status.data = undefined;
    status.isError = true;
  });
});