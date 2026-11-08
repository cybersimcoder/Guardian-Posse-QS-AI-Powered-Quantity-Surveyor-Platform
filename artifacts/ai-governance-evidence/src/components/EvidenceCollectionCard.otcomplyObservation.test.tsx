import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EvidenceCollectionCard } from './EvidenceCollectionCard';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('gp_session_token', 'fixture-session');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <EvidenceCollectionCard />
    </QueryClientProvider>,
  );
}

function jsonResponse(data: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => data } as Response;
}

const savedObservation = {
  schemaVersion: 'otcomply-read-observation/v1',
  projectId: 42,
  clientId: 'durable-client-42',
  actorEmail: 'admin@example.test',
  observedAt: '2025-02-03T04:05:06.000Z',
  health: { httpStatus: 200, bodyKind: 'json', responseBytes: 16, state: 'reachable' },
  clientDocuments: { httpStatus: 401, bodyKind: 'json', responseBytes: 30, access: 'unauthorized' },
  openapi: { httpStatus: 401, bodyKind: 'json', responseBytes: 30, featureSchema: 'unknown' },
  observationDigest: 'a'.repeat(64),
  digestMeaning: 'canonical metadata checksum; not a signature',
  boundary: {
    evidenceTransfer: 'not_requested',
    providerReceipt: 'not_observed',
    providerReview: 'unknown',
    approval: 'unknown',
  },
};

describe('EvidenceCollectionCard · OTComply read-only observation', () => {
  it('only checks the selected project’s saved client binding on explicit button action', async () => {
    const calls: Array<{ url: string; options?: RequestInit }> = [];
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      const path = String(url);
      calls.push({ url: path, options });
      if (path.includes('/api/projects')) {
        return jsonResponse({ projects: [{ id: 42, name: 'North plant' }] });
      }
      if (path.includes('/otcomply/read-observation')) {
        if (options?.method === 'POST') {
          return jsonResponse({
            ok: true,
            projectId: 42,
            clientId: 'durable-client-42',
            observation: savedObservation,
            outboundBoundary: { receipt: 'not_observed', providerReview: 'unknown', approval: 'unknown' },
          });
        }
        return jsonResponse({
          projectId: 42,
          clientId: 'durable-client-42',
          observation: null,
          outboundBoundary: { receipt: 'not_observed', providerReview: 'unknown', approval: 'unknown' },
        });
      }
      if (path.includes('/otcomply-binding')) {
        return jsonResponse({ projectId: 42, configured: true, clientId: 'durable-client-42' });
      }
      if (path.includes('/otcomply/status')) {
        return jsonResponse({
          projectId: 42, projectBound: true, configured: true,
          clientId: 'durable-client-42', error: null,
        });
      }
      if (path.includes('/evidence/artifacts')) {
        return jsonResponse({
          artifacts: [],
          summary: { total: 0, accepted: 0, suggested: 0, stale: 0 },
        });
      }
      return jsonResponse({ projects: [] });
    });
    vi.stubGlobal('fetch', fetcher);

    renderCard();
    const projectSelect = await screen.findByRole('combobox', { name: 'Select project' });
    fireEvent.change(projectSelect, { target: { value: '42' } });
    await screen.findByTestId('button-otcomply-readonly-check');
    await waitFor(() => expect(calls.some(call =>
      call.url.includes('/evidence/otcomply/read-observation?projectId=42'))).toBe(true));

    expect(calls.some(call =>
      call.url.includes('/evidence/otcomply/read-observation/check'))).toBe(false);
    expect(screen.getByTestId('otcomply-read-observation').textContent)
      .toContain('No saved check for this exact project/client binding');

    fireEvent.click(screen.getByTestId('button-otcomply-readonly-check'));
    await screen.findByTestId('status-otcomply-read-observation');
    const checkCall = calls.find(call =>
      call.url.includes('/evidence/otcomply/read-observation/check'))!;

    expect(checkCall.options?.method).toBe('POST');
    expect(JSON.parse(String(checkCall.options?.body))).toEqual({ projectId: 42 });
    expect(JSON.parse(String(checkCall.options?.body))).not.toHaveProperty('clientId');
    expect(checkCall.options?.credentials).toBe('include');
    expect(screen.getByTestId('status-otcomply-read-observation').textContent).toContain('Reachable');
    expect(screen.getByTestId('status-otcomply-read-observation').textContent).toContain('Not connected · HTTP 401');
    expect(screen.getByTestId('status-otcomply-read-observation').textContent).toContain('Feature schema: Unknown');
    expect(screen.getByTestId('status-otcomply-read-observation').textContent)
      .toContain('No outbound evidence transfer or provider receipt was observed');
    expect(screen.getByTestId('otcomply-read-observation').textContent).not.toContain('Approved');
  });

  it('renders authorization failures from the real observation action instead of implying a check succeeded', async () => {
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      const path = String(url);
      if (path.includes('/api/projects')) return jsonResponse({ projects: [{ id: 42, name: 'North plant' }] });
      if (path.includes('/otcomply/read-observation')) {
        if (options?.method === 'POST') return jsonResponse({ error: 'Admin access required.' }, 403);
        return jsonResponse({ projectId: 42, clientId: 'durable-client-42', observation: null });
      }
      if (path.includes('/otcomply-binding')) return jsonResponse({
        projectId: 42, configured: true, clientId: 'durable-client-42',
      });
      if (path.includes('/otcomply/status')) return jsonResponse({
        projectId: 42, projectBound: true, configured: true, clientId: 'durable-client-42',
      });
      if (path.includes('/evidence/artifacts')) return jsonResponse({
        artifacts: [], summary: { total: 0, accepted: 0, suggested: 0, stale: 0 },
      });
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetcher);

    renderCard();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Select project' }), { target: { value: '42' } });
    const checkButton = await screen.findByTestId('button-otcomply-readonly-check');
    await waitFor(() => expect((checkButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(checkButton);
    expect((await screen.findByTestId('error-otcomply-readonly')).textContent).toContain('Admin access is required');
    expect(screen.queryByTestId('status-otcomply-read-observation')).toBeNull();
  });
});