import React from 'react';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CmmcExecutiveReportButton } from './CmmcExecutiveReportButton';
import { buildCmmcExecutiveReport } from '@/lib/cmmcExecutiveReport';

vi.mock('@/lib/api', () => ({ getApiBase: () => '', apiHeaders: () => ({ Authorization: 'Bearer synthetic-session' }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const when = '2026-12-04T12:00:00Z';
const posture = () => ({
  schema: 'cmmc-l2-evidence-posture/v1', certification: false, assessmentLabel: 'Evidence-backed self-assessment',
  selection: { projectId: 7, pilotId: 11, selectionRequired: false },
  available: { projects: [{ id: 7, name: 'Synthetic customer project' }],
    pilots: [{ id: 11, projectId: 7, systemName: 'Synthetic system boundary', active: true }] },
  catalog: { sourceAuthority: { authoritative: true, current: true, reason: null } },
  score: { met: 2, accepted: 2, applicable: 4, total: 4, unassessed: 2, percent: 50 },
  stateCounts: { accepted: 2, missing: 1, stale: 1, unsupported: 0, 'active-poam': 0, 'not-applicable': 0 },
  families: [{ abbrev: 'AC', name: 'Access control', practices: 4, met: 2, score: 50, poams: 1, gpReceipt: 'source-reference' }],
  poams: { active: 1, closedCount: 0, overdue: 0, open: [{
    id: 'synthetic-poam', control: '3.1.1', title: 'Review synthetic access records', priority: 'High',
    dueDate: '2026-12-10', owner: 'System owner', status: 'Open', notes: [], percentComplete: 0, staleDays: null,
    gpReceipt: 'source-reference',
  }] },
  nextActions: ['Request the missing evidence.'],
  otcomply: { synced: false, lastSync: when, source: 'fixture' },
  gpChainIntegrity: { chainRoot: 'source-reference', verifiedAt: when }, famOic: [],
});
const inventory = () => ({ artifacts: [{
  id: 'synthetic-artifact', projectId: 7, sourceType: 'manual', sha256: 'a'.repeat(64), collectedAt: when,
  filename: 'PRIVATE-FIXTURE-NOT-FOR-EXPORT', description: 'PRIVATE-FIXTURE-NOT-FOR-EXPORT',
  rawContent: 'PRIVATE-FIXTURE-NOT-FOR-EXPORT',
}] });
const report = (overrides: Record<string, unknown> = {}) => buildCmmcExecutiveReport({
  projectId: 7, pilotId: 11, posture: posture(), inventory: inventory(), generatedAt: when, ...overrides,
});

describe('CMMC executive report content and scope', () => {
  it('uses explicit dark report text on light table and metric backgrounds', () => {
    const html = report();
    expect(html).toContain('color-scheme:light');
    expect(html).toContain('color:#172b25');
    expect(html).toContain('background:#f8faf9');
    expect(html).toContain('font-size:13px');
    expect(html).toContain('thead{display:table-header-group}');
  });
  it('summarizes actual inventory, source dispositions, owners and actions without a compliance score', () => {
    const html = report();
    expect(html).toContain('Synthetic customer project');
    expect(html).toContain('Synthetic system boundary');
    expect(html).toContain('1 retained evidence record');
    expect(html).toContain('2 requirements marked accepted');
    expect(html).toContain('Assign owners to 1 missing-evidence');
    expect(html).toContain('System owner');
    expect(html).toContain('2026-12-10');
    expect(html).toContain('Project-level inventory');
    expect(html).toContain('not automatically linked');
    expect(html).toContain('server-retained report revision');
    expect(html).not.toContain('PRIVATE-FIXTURE');
    expect(html).not.toContain('50%');
    expect(html).not.toContain('<script');
    expect(html).toContain("default-src 'none'");
  });
  it('makes an empty collection explicit without asserting a clean assessment', () => {
    const data = posture(); data.poams.open = [];
    const html = report({ inventory: { artifacts: [] }, posture: data });
    expect(html).toContain('0 retained evidence records');
    expect(html).toContain('Begin authorized collection');
    expect(html).toContain('does not establish that there are no risks');
  });
  it('withholds assessment figures when authority is stale and does not manufacture zeroes', () => {
    const data = posture();
    data.catalog.sourceAuthority.current = false;
    const html = report({ posture: data });
    expect(html).toContain('no compliance score or pass result is inferred');
    expect(html).toContain('Not available');
    expect(html).not.toContain('2 requirements marked accepted');
    expect(html).not.toContain('50%');
  });
  it('rejects mismatched project/pilot, duplicate or unassigned artifacts and malformed counts', () => {
    const wrong = posture(); wrong.selection.pilotId = 22;
    expect(() => report({ posture: wrong })).toThrow(/scope/);
    expect(() => report({ inventory: { artifacts: [{ ...inventory().artifacts[0], projectId: 8 }] } })).toThrow(/inventory/);
    expect(() => report({ inventory: { artifacts: [{ ...inventory().artifacts[0], projectId: null }] } })).toThrow(/inventory/);
    expect(() => report({ inventory: { artifacts: [...inventory().artifacts, ...inventory().artifacts] } })).toThrow(/inventory/);
    const invalid = posture(); invalid.stateCounts.accepted = 999;
    expect(() => report({ posture: invalid })).toThrow(/counts/);
  });
  it('escapes source markup, labels reference truncation and never includes raw evidence', () => {
    const data = posture(); data.available.projects[0].name = '<img src=x onerror=alert(1)>';
    const html = report({ posture: data, inventory: { artifacts: Array.from({ length: 21 }, (_, index) =>
      ({ ...inventory().artifacts[0], id: `fixture-${index}` })) } });
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('first 20 of 21');
    expect(html).not.toContain('PRIVATE-FIXTURE');
  });
});

function downloads() {
  let blob: NodeBlob | undefined;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const create = vi.fn((value: unknown) => { blob = value as NodeBlob; return 'blob:synthetic-report'; });
  const revoke = vi.fn();
  const OriginalURL = URL;
  vi.stubGlobal('URL', class extends OriginalURL { static createObjectURL = create; static revokeObjectURL = revoke; });
  vi.stubGlobal('Blob', NodeBlob);
  return { click, create, getBlob: () => blob };
}
function sourceFetch() {
  return vi.fn(async (url: string) => ({ ok: true, status: 200,
    json: async () => url.includes('/posture?') ? posture() : inventory() }));
}
describe('CMMC report download controls', () => {
  it('requires an authenticated project and pilot before any source read', () => {
    const fetchMock = sourceFetch(); vi.stubGlobal('fetch', fetchMock);
    render(<CmmcExecutiveReportButton projectId={7} pilotId={null} scope="fixture-owner" />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('fetches fresh scoped sources and downloads a printable draft', async () => {
    const output = downloads(), fetchMock = sourceFetch(); vi.stubGlobal('fetch', fetchMock);
    render(<CmmcExecutiveReportButton projectId={7} pilotId={11} scope="fixture-owner" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(output.click).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      '/api/otcomply/intelligence/posture?projectId=7&pilotId=11',
      '/api/cmmc-hub/evidence/artifacts?projectId=7',
    ]);
    expect(await output.getBlob()!.text()).toContain('CMMC executive evidence report');
    expect(screen.getByRole('status').textContent).toContain('Print → Save as PDF');
  });
  it('blocks downloads on source failure rather than returning an empty or clean report', async () => {
    const output = downloads();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403 })));
    render(<CmmcExecutiveReportButton projectId={7} pilotId={11} scope="fixture-owner" />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText(/No report was generated/)).toBeTruthy();
    expect(output.create).not.toHaveBeenCalled();
  });
  it('cancels a late export when project, pilot or identity changes', async () => {
    const output = downloads();
    const resolve: ((value: unknown) => void)[] = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise(done => resolve.push(done))));
    const view = render(<CmmcExecutiveReportButton projectId={7} pilotId={11} scope="fixture-owner" />);
    fireEvent.click(screen.getByRole('button'));
    view.rerender(<CmmcExecutiveReportButton projectId={8} pilotId={22} scope="other-owner" />);
    await act(async () => {
      resolve[0]({ ok: true, json: async () => posture() });
      resolve[1]({ ok: true, json: async () => inventory() });
      await Promise.resolve();
    });
    expect(output.create).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('reports a bounded source timeout without hanging the download control', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    render(<CmmcExecutiveReportButton projectId={7} pilotId={11} scope="fixture-owner" />);
    fireEvent.click(screen.getByRole('button'));
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(screen.getByRole('status').textContent).toContain('did not respond in time');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false);
  });
});
