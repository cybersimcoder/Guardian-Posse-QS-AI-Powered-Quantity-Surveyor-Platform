import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AgentActivityLedger from '../AgentActivityLedger';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const mockFetch = vi.fn().mockImplementation((url: string, options: any) => {
  if (url.includes('/verify')) {
    return Promise.resolve({
      ok: true,
      json: async () => ({ valid: true, eventCount: 1, failures: [] }),
    });
  }
  if (url.includes('/sources')) {
    if (options?.method === 'POST') {
      return Promise.resolve({ ok: true, json: async () => ({ sourceId: 'my-new-source' }) });
    }
    return Promise.resolve({
      ok: true,
      json: async () => ({
        sources: [
          {
            sourceId: 'src-1',
            vendor: 'v1',
            product: 'p1',
            ingestionMode: 'GATEWAY',
            keyId: 'k1',
            fingerprint: 'sha256:abc',
            active: true,
            revokedAt: null,
            expiresAt: null,
            createdAt: '2025-01-01T12:00:00Z',
          }
        ]
      }),
    });
  }
  // default to events
  return Promise.resolve({
    ok: true,
    json: async () => ({
      events: [
        {
          event_id: 'evt-123',
          run_id: 'run-1',
          action_id: 'act-1',
          occurred_at: '2025-01-01T12:00:00.000Z',
          received_at: '2025-01-01T12:00:01.000Z',
          source_id: 'src-1',
          vendor: 'OpenAI',
          product: 'API',
          initiating_agent_id: 'Agent Smith',
          provider: 'OpenAI',
          model: 'gpt-4',
          model_version: '2024',
          action_type: 'TOOL_CALLED',
          status: 'SUCCESS',
          observability: 'GATEWAY_OBSERVED',
          chain_hash: 'hash123',
        },
      ],
      limit: 100,
      offset: 0,
    }),
  });
});

global.fetch = mockFetch;

const setProjectId = (id: string) => {
  const input = screen.getByPlaceholderText(/Project ID/i);
  fireEvent.change(input, { target: { value: id } });
  const accessBtn = screen.getByText('Access');
  fireEvent.click(accessBtn);
};

describe('AgentActivityLedger', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    queryClient.clear();
  });

  afterEach(() => {
    cleanup();
  });

  const renderComponent = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <AgentActivityLedger />
      </QueryClientProvider>
    );

  it('renders coverage banner and fetches events', async () => {
    // Rely on global mockImplementation
    renderComponent();
    setProjectId('1');

    // Check coverage banner text
    expect(screen.getByText(/Observability Coverage & Constraints/i)).toBeTruthy();
    
    // Check that we eventually call our API endpoints
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/api/agent-activity/v1/projects/1/events?'), expect.any(Object));
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/api/agent-activity/v1/projects/1/verify'), expect.any(Object));
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/api/agent-activity/v1/projects/1/sources'), expect.any(Object));
    });
  });

  it('can apply filters and trigger new fetch', async () => {
    // Override just the events response for this test
    mockFetch.mockImplementation((url: string, options: any) => {
      if (url.includes('/verify')) return Promise.resolve({ ok: true, json: async () => ({ valid: true, eventCount: 1, failures: [] }) });
      if (url.includes('/sources')) return Promise.resolve({ ok: true, json: async () => ({ sources: [] }) });
      return Promise.resolve({ ok: true, json: async () => ({ events: [], limit: 100, offset: 0 }) });
    });

    renderComponent();
    setProjectId('1');

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    // Clear calls
    mockFetch.mockClear();
    
    // Set runId filter
    const searchInput = screen.getByPlaceholderText(/Run ID/i);
    fireEvent.change(searchInput, { target: { value: 'run-99' } });
    
    // Set observability
    const obsSelect = screen.getAllByRole('combobox').find(el => el.textContent?.includes('Coverage: All')) as HTMLSelectElement;
    fireEvent.change(obsSelect, { target: { value: 'VENDOR_REPORTED' } });
    
    const applyBtn = screen.getByText('Apply');
    fireEvent.click(applyBtn);

    // Filter changes trigger useQuery refetch automatically, but button isn't actually needed for state.
    // However wait for the call
    await waitFor(() => {
      const calls = [...mockFetch.mock.calls].reverse();
      const eventCall = calls.find(c => c[0].includes('/events?'));
      expect(eventCall).toBeTruthy();
      expect(eventCall![0]).toContain('runId=run-99');
      expect(eventCall![0]).toContain('observability=VENDOR_REPORTED');
    });
  });

  it('can enroll a source key (public key only)', async () => {
    mockFetch.mockImplementation((url: string, options: any) => {
      if (url.includes('/verify')) return Promise.resolve({ ok: true, json: async () => ({ valid: true, eventCount: 1, failures: [] }) });
      if (url.includes('/sources')) {
        if (options?.method === 'POST') {
          return Promise.resolve({ ok: true, json: async () => ({ sourceId: 'my-new-source' }) });
        }
        return Promise.resolve({ ok: true, json: async () => ([]) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ events: [], limit: 100, offset: 0 }) });
    });

    renderComponent();
    setProjectId('1');
    await waitFor(() => {
      expect(screen.getByText('Source Keys')).toBeTruthy();
    });

    const addBtn = screen.getByTitle('Enroll New Key');
    fireEvent.click(addBtn);

    const nameInput = screen.getByPlaceholderText(/Source Name/i);
    const pemInput = screen.getByPlaceholderText(/Ed25519 public SPKI PEM/i);
    const enrollBtn = screen.getByText('Enroll');

    fireEvent.change(nameInput, { target: { value: 'my-new-source' } });
    fireEvent.change(pemInput, { target: { value: '-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----' } });
    
    // Let the component handle the new call naturally; we already mocked POST above
    mockFetch.mockClear();

    fireEvent.click(enrollBtn);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/agent-activity/v1/projects/1/sources'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"publicKeyPem":"-----BEGIN PUBLIC KEY-----\\nAAAA\\n-----END PUBLIC KEY-----"'),
        })
      );
      // Ensure no private key fields are in body
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.privateKey).toBeUndefined();
    });
  });
  
  it('can list sources with vendor/product/fingerprint and click revoke', async () => {
    mockFetch.mockImplementation((url: string, options: any) => {
      if (url.includes('/verify')) return Promise.resolve({ ok: true, json: async () => ({ valid: true, eventCount: 1, failures: [] }) });
      if (url.includes('/sources')) {
        if (options?.method === 'POST') {
          return Promise.resolve({ ok: true, json: async () => ({}) }); // revoke return
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            sources: [
              {
                sourceId: 'src-target-1',
                vendor: 'MyVendor',
                product: 'MyProduct',
                ingestionMode: 'GATEWAY',
                keyId: 'k-999',
                fingerprint: 'sha256:target123',
                active: true,
                revokedAt: null,
                expiresAt: null,
                createdAt: '2025-01-01T12:00:00Z',
              }
            ]
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ events: [], limit: 100, offset: 0 }) });
    });

    // Mock confirm
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderComponent();
    setProjectId('1');

    await waitFor(() => {
      expect(screen.getByText('src-target-1')).toBeTruthy();
      expect(screen.getByText(/Vendor\/Product: MyVendor \/ MyProduct/)).toBeTruthy();
      expect(screen.getByText(/sha256:target123/)).toBeTruthy();
    });

    const revokeBtn = screen.getByTestId('btn-revoke-k-999');
    mockFetch.mockClear();
    fireEvent.click(revokeBtn);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/agent-activity/v1/projects/1/sources/src-target-1/keys/k-999/revoke'),
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('export points to the correct deterministic JSON endpoint', async () => {
    mockFetch.mockImplementation((url: string, options: any) => {
      if (url.includes('/verify')) return Promise.resolve({ ok: true, json: async () => ({ valid: true, eventCount: 1, failures: [] }) });
      if (url.includes('/sources')) return Promise.resolve({ ok: true, json: async () => ({ sources: [] }) });
      if (url.includes('/export')) {
        return Promise.resolve({
          ok: true,
          blob: async () => new Blob(['{}'], { type: 'application/json' })
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ events: [], limit: 100, offset: 0 }) });
    });
    
    // Mock URL.createObjectURL
    global.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/xyz');
    global.URL.revokeObjectURL = vi.fn();
    
    renderComponent();
    setProjectId('1');

    const exportBtn = screen.getByText(/Export Evidence Bundle/i);
    // Since it's a button now, we click it and verify fetch was called with /export
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/agent-activity/v1/projects/1/export?'),
        expect.objectContaining({
          headers: expect.any(Object)
        })
      );
    });
  });
});
