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
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const clients: QueryClient[] = [];
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><Dashboard /></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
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

  it('loads a selected project/pilot with the request scope and retained authorization', async () => {
    localStorage.setItem('gp_session_token', 'test-only-api-session');
    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes('admin-probe')) return respond({}, 403);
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
    await waitFor(() => expect(screen.getByRole('option', { name: 'Test pilot' })).toBeTruthy());
    fireEvent.change(screen.getByRole('combobox', { name: 'Pilot' }), { target: { value: '7' } });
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
