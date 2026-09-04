import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
afterEach(cleanup);
import React from 'react';
import GeospatialIntegration from './GeospatialIntegration';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '@workspace/api-client-react';
import * as api_lib from '../lib/api';

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = ResizeObserver;
window.HTMLElement.prototype.scrollIntoView = function() {};
window.HTMLElement.prototype.hasPointerCapture = function() { return false; };


vi.mock('@workspace/api-client-react', () => ({
  useGetGeospatialGovernanceContract: vi.fn(),
  useListGeospatialGovernanceClients: vi.fn(),
  useListFrameworkNativeSources: vi.fn(),
  getListFrameworkNativeSourcesQueryKey: vi.fn(() => ['mocked-sources']),
  useCreateGeospatialGovernanceClient: vi.fn(),
  useRotateGeospatialGovernanceClient: vi.fn(),
  useRevokeGeospatialGovernanceClient: vi.fn(),
  getListGeospatialGovernanceClientsQueryKey: vi.fn(() => ['mocked-key']),
  getGetGeospatialGovernanceContractQueryKey: vi.fn(() => ['mocked-key-2']),
  GeospatialGovernanceScope: {
    "governance:write": "governance:write",
    "governance:read": "governance:read",
    "codecs:request": "codecs:request",
    "posture:read": "posture:read"
  },
}));

vi.mock('../lib/api', () => ({
  getStoredToken: vi.fn(),
  apiHeaders: vi.fn(() => ({ Authorization: 'Bearer mock-token' })),
}));

describe('GeospatialIntegration', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.clearAllMocks();
    (api_lib.getStoredToken as any).mockReturnValue('mock-token');

    (api.useGetGeospatialGovernanceContract as any).mockReturnValue({
      data: {
        version: '1.0.0',
        eventTypes: [],
        signing: { requiredHeaders: [] },
        receiptDisclaimer: 'Test disclaimer'
      },
      isLoading: false
    });

    (api.useListFrameworkNativeSources as any).mockReturnValue({
      data: [
        { sourceId: 'cmmc-l1-hub', status: 'CONNECTED_NO_EVIDENCE', score: null, evidenceCount: 0, checkedAt: '', disclaimer: '' },
        { sourceId: 'nist-ai-rmf-hub', status: 'CONNECTED_WITH_EVIDENCE', score: null, evidenceCount: 5, checkedAt: '', disclaimer: '' },
        { sourceId: 'nist800171r3-hub', status: 'CONNECTED_NO_EVIDENCE', score: null, evidenceCount: 0, checkedAt: '', disclaimer: '' },
        { sourceId: 'iec62443-3-3-hub', status: 'CONNECTED_WITH_EVIDENCE', score: null, evidenceCount: 2, checkedAt: '', disclaimer: '' }
      ],
      isLoading: false
    });

    (api.useListGeospatialGovernanceClients as any).mockReturnValue({
      data: [],
      isLoading: false
    });

    (api.useCreateGeospatialGovernanceClient as any).mockReturnValue({ mutateAsync: vi.fn() });
    (api.useRotateGeospatialGovernanceClient as any).mockReturnValue({ mutateAsync: vi.fn() });
    (api.useRevokeGeospatialGovernanceClient as any).mockReturnValue({ mutateAsync: vi.fn() });
  });

  const renderPage = () => render(
    <QueryClientProvider client={queryClient}>
      <GeospatialIntegration />
    </QueryClientProvider>
  );

  it('renders auth error when 401 is encountered', () => {
    (api.useGetGeospatialGovernanceContract as any).mockReturnValue({
      error: { status: 401 }
    });
    renderPage();
    expect(screen.getByText('Access Denied')).toBeTruthy();
  });

  it('renders null score as Not calculated and exact names/IDs', () => {
    renderPage();
    expect(screen.getByTestId('geospatial-integration-scroll-region').className).toContain('overflow-y-auto');
    const scores = screen.getAllByText('Not calculated');
    expect(scores.length).toBe(4);
    
    // Check names
    expect(screen.getByText('CMMC Level 1')).toBeTruthy();
    expect(screen.getByText('NIST AI RMF')).toBeTruthy();
    expect(screen.getByText('NIST SP 800-171 Rev 3')).toBeTruthy();
    expect(screen.getByText('IEC 62443-3-3')).toBeTruthy();
    
    // Check IDs
    expect(screen.getByText('cmmc-l1-hub')).toBeTruthy();
    expect(screen.getByText('nist-ai-rmf-hub')).toBeTruthy();
    expect(screen.getByText('nist800171r3-hub')).toBeTruthy();
    expect(screen.getByText('iec62443-3-3-hub')).toBeTruthy();
    
    // Check Statuses
    expect(screen.getAllByText('CONNECTED_NO_EVIDENCE').length).toBe(2);
    expect(screen.getAllByText('CONNECTED_WITH_EVIDENCE').length).toBe(2);
  });

  it('shows revoke confirmation and calls mutate', async () => {
    const mockRevoke = vi.fn().mockResolvedValue({});
    (api.useRevokeGeospatialGovernanceClient as any).mockReturnValue({ mutateAsync: mockRevoke });
    (api.useListGeospatialGovernanceClients as any).mockReturnValue({
      data: [{
        clientId: 'client-1',
        name: 'Test Client',
        tenantId: 't-1',
        allowedProjectIds: ['p-1'],
        status: 'ACTIVE',
        keyId: 'k-1',
        expiresAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      }],
      isLoading: false
    });

    renderPage();

    const revokeBtnTable = screen.getAllByRole('button', { name: /Revoke/i })[0];
    fireEvent.click(revokeBtnTable);

    expect(screen.getByText(/This action cannot be undone/i)).toBeTruthy();
    
    const confirmBtn = await screen.findByRole('dialog');
    const dialogRevoke = (await screen.findAllByRole('button', { name: /Revoke/i })).pop();
    fireEvent.click(dialogRevoke!);

    await waitFor(() => {
      expect(mockRevoke).toHaveBeenCalledWith({ clientId: 'client-1' });
    });
  });

  it('shows token-once UI after create and clears on close', async () => {
    const mockCreate = vi.fn().mockResolvedValue({ token: 'plain-text-token-123' });
    (api.useCreateGeospatialGovernanceClient as any).mockReturnValue({ mutateAsync: mockCreate });

    renderPage();
    
    fireEvent.click(screen.getByRole('button', { name: 'Create Client' }));
    
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New' } });
    fireEvent.change(screen.getByLabelText('Tenant ID'), { target: { value: 't-2' } });
    fireEvent.change(screen.getByLabelText('Project Allowlist (comma separated)'), { target: { value: 'p-2' } });
    
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    
    const submitBtn = screen.getByRole('button', { name: 'Create' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByDisplayValue('plain-text-token-123')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('I have copied the token'));

    await waitFor(() => {
      expect(screen.queryByDisplayValue('plain-text-token-123')).not.toBeTruthy();
    });
  });

  it('keeps the create action reachable with a scrollable modal body', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Create Client' }));

    expect(screen.getByTestId('create-client-form-scroll-region').className).toContain('overflow-y-auto');
    expect(screen.getByRole('button', { name: 'Create' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});
