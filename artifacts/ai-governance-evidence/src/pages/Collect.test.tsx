import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Collect from './Collect';

let scope = 'anonymous';
vi.mock('@/lib/projectGovernanceApi', () => ({ sessionScope: () => scope }));
vi.mock('@/lib/api', () => ({ getApiBase: () => '', apiHeaders: () => ({}) }));

const clients: QueryClient[] = [];
function renderCollect() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><Collect /></QueryClientProvider>);
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  scope = 'anonymous';
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.unstubAllGlobals();
});

it('shows the signed-out boundary without fetching or claiming collected evidence', () => {
  renderCollect();
  expect(screen.getByTestId('sources-signed-out').textContent).toContain('Sign in');
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Collect evidence' }).getAttribute('href')).toBe('/cmmc-l2');
  expect(screen.getByRole('link', { name: 'Review pilot scope' }).getAttribute('href')).toBe('/nuclear-compliance');
  expect(screen.queryByRole('button', { name: 'Export Pack' })).toBeNull();
  expect(screen.queryByTestId('text-collection-coverage')).toBeNull();
});

it('keeps authorization failures visible, then distinguishes a recovered empty inventory', async () => {
  scope = 'fixture-user';
  let denied = true;
  vi.mocked(fetch).mockImplementation(async () => denied
    ? json(403, { error: 'forbidden' })
    : json(200, {
        selection: { projectId: null, pilotId: null },
        projects: [], pilots: [], artifacts: [], poams: [],
        baselineControls: 110, collectedControls: null,
        sourceErrors: [], truncated: false, limitations: [],
      }));
  renderCollect();
  expect((await screen.findByRole('alert')).textContent).toContain('not authorized');
  expect(screen.queryByTestId('sources-no-projects')).toBeNull();
  expect(screen.queryByTestId('text-collection-coverage')).toBeNull();
  denied = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByTestId('sources-no-projects');
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(screen.getByRole('link', { name: /Open QS projects/ }).getAttribute('href')).toBe('/projects');
});
