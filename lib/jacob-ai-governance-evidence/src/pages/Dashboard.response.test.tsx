import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Dashboard from './Dashboard';

function selectionResponse() {
  return {
    schema: 'cmmc-l2-evidence-posture/v1', certification: false,
    assessmentLabel: 'Evidence-backed self-assessment',
    selection: { projectId: null as number | null, pilotId: null as number | null, selectionRequired: true },
    available: {
      projects: [{ id: 1, name: 'Test project' }],
      pilots: [{ id: 7, projectId: 1, systemName: 'Test pilot', active: true }],
    },
    catalog: { sourceAuthority: { authoritative: true, current: true, reason: null } },
    score: { accepted: 0, met: 0, applicable: 110, total: 110, unassessed: 110, percent: 0 },
    stateCounts: { accepted: 0, missing: 110, stale: 0, unsupported: 0, 'active-poam': 0, 'not-applicable': 0 },
    families: [], poams: { active: 0, overdue: 0, open: [], closedCount: 0 },
    nextActions: ['Select an authorized project and pilot; no tenant data is aggregated.'],
  };
}

function selectedResponse() {
  return {
    ...selectionResponse(),
    selection: { projectId: 1, pilotId: 7, selectionRequired: false },
    otcomply: { synced: true, lastSync: '2026-11-03T00:00:00Z', source: 'Canonical evidence registry' },
    gpChainIntegrity: { chainRoot: 'Not used for assessment acceptance', verifiedAt: '2026-11-03T00:00:00Z' },
    famOic: [],
  };
}

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const clients: QueryClient[] = [];
function mount() {
  const fetcher = globalThis.fetch;
  vi.stubGlobal('fetch', (input: string, options?: RequestInit) => input === '/api/projects'
    ? Promise.resolve(respond(selectionResponse().available.projects))
    : input.includes('admin-probe') ? Promise.resolve(respond({}, 403))
    : fetcher(input, options));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><Dashboard /></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('gp_session_token', 'fixture-session');
  window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('real dashboard posture response states', () => {
  it('renders the actual no-pilot response without sync or chain fields', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(selectionResponse())));
    mount();
    expect(await screen.findByText('Select a project and pilot')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Project' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Pilot' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText('OTComply Synced')).toBeNull();
    expect(screen.queryByText('Sync Pending')).toBeNull();
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
    expect(screen.queryByText('GP Chain Integrity')).toBeNull();
  });

  it('renders catalog authority unavailable with null score/counts and omitted sync details', async () => {
    const response = {
      ...selectionResponse(), score: null, stateCounts: null,
      catalog: { sourceAuthority: { authoritative: false, current: false, reason: 'Official source custody is unavailable.' } },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(response)));
    mount();
    expect(await screen.findByText('Catalog authority unavailable')).toBeTruthy();
    expect(screen.getByText('Official source custody is unavailable.')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Project' })).toBeTruthy();
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
    expect(screen.queryByText('OTComply Synced')).toBeNull();
  });

  it('shows real project artifacts before a pilot or authoritative assessment catalog exists', async () => {
    localStorage.setItem('gp_session_token', 'test-only-api-session');
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (input.includes('admin-probe')) return respond({}, 403);
      if (input.includes('cybersecurity-sources')) return respond({
        projects: [{ id: 1, title: 'Test project' }], pilots: [],
        selection: { projectId: 1, pilotId: null },
        artifacts: [{ id: 'real-a', projectId: 1, filename: 'retained-observation.json', sourceType: 'collector',
          sha256: 'a'.repeat(64), createdAt: '2026-11-08T00:00:00Z',
          links: [{ controlId: 'AC.L1-3.1.1', state: 'suggested' }] }],
        poams: [], collectedControls: 1, baselineControls: 110, sourceErrors: [], truncated: false, limitations: [],
      });
      if (input.includes('governance/provenance')) return respond({
        projectId: 1, projectName: 'Test project', items: [], status: 'available',
        otcomplyBinding: 'not_configured', sourceErrors: [], truncated: false,
      });
      return respond({
        ...selectionResponse(), available: { projects: [{ id: 1, name: 'Test project' }], pilots: [] },
        selection: { projectId: input.includes('projectId=1') ? 1 : null, pilotId: null, selectionRequired: true },
        score: null, stateCounts: null,
        catalog: { sourceAuthority: { authoritative: false, current: false, reason: 'Catalog not registered.' } },
      });
    }));
    mount();
    await screen.findByRole('combobox', { name: 'Project' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Project' }), { target: { value: '1' } });
    expect(await screen.findByText('retained-observation.json')).toBeTruthy();
    expect(screen.getByTestId('text-collection-coverage').textContent).toContain('1 / 110');
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Source project' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Collect for selected project' }).hasAttribute('disabled')).toBe(true);
  });

  it('loads a selected project/pilot with the request scope and retained authorization', async () => {
    localStorage.setItem('gp_session_token', 'test-only-api-session');
    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes('admin-probe')) return respond({}, 403);
      if (input.includes('cybersecurity-sources')) return respond({
        projects: [{ id: 1, title: 'Test project' }], pilots: [],
        selection: { projectId: 1, pilotId: input.includes('pilotId=7') ? 7 : null },
        artifacts: [], poams: [], collectedControls: 0, baselineControls: 110,
        sourceErrors: [], truncated: false, limitations: [],
      });
      if (input.includes('governance/provenance')) return respond({
        projectId: 1, projectName: 'Test project', items: [], status: 'available',
        otcomplyBinding: 'not_configured', sourceErrors: [], truncated: false,
      });
      const url = new URL(input, 'https://example.test');
      if (url.searchParams.get('pilotId') === '7') return respond(selectedResponse());
      const response = selectionResponse();
      response.selection.projectId = url.searchParams.has('projectId') ? 1 : null;
      return respond(response);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount();
    await screen.findByText('Select a project and pilot');
    fireEvent.change(screen.getByRole('combobox', { name: 'Project' }), { target: { value: '1' } });
    // The sole active pilot is selected automatically after the project loads.
    expect(await screen.findByText('Accepted evidence posture')).toBeTruthy();
    expect(screen.getByText('OTComply Synced')).toBeTruthy();
    expect(screen.queryByText('Select a project and pilot')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/otcomply/intelligence/posture?projectId=1&pilotId=7',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer test-only-api-session' }) }),
    );
  });

  it.each([null, {}, { error: 'unexpected_success_envelope' }])('shows an error instead of rendering a malformed HTTP 200 response: %j', async body => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(body)));
    mount();
    expect(await screen.findByText(/returned an unexpected response/)).toBeTruthy();
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
    expect(screen.queryByText('OTComply Synced')).toBeNull();
  });

  it('rejects a partial selected-pilot response rather than inventing assessment details', async () => {
    const body = { ...selectionResponse(), selection: { projectId: 1, pilotId: 7, selectionRequired: false } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(body)));
    mount();
    expect(await screen.findByText(/returned an unexpected response/)).toBeTruthy();
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
  });

  it('recovers from a malformed response using Refresh', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(respond({})).mockResolvedValue(respond(selectionResponse()));
    vi.stubGlobal('fetch', fetchMock);
    mount();
    await screen.findByText(/returned an unexpected response/);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Select a project and pilot')).toBeTruthy();
    expect(screen.queryByText(/returned an unexpected response/)).toBeNull();
  });

  it.each([[401, /Sign in is required/], [403, /do not have access/]])('keeps HTTP %i failures explicit', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond({}, status as number)));
    mount();
    expect(await screen.findByText(message as RegExp)).toBeTruthy();
    expect(screen.queryByText('Accepted evidence posture')).toBeNull();
  });
});
