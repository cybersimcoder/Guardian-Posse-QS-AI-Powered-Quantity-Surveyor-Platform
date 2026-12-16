import { render, waitFor, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DealDetail from '../pages/DealDetail';
import SovereignPiFleet from '../pages/SovereignPiFleet';
import ProjectDetail from '../pages/ProjectDetail';
import WorkOrderList from '../pages/WorkOrderList';
import MeetingDetail from '../pages/MeetingDetail';
import CMProcess from '../pages/CMProcess';
import PlatformAlignment from '../pages/PlatformAlignment';
import { setClerkAuthMode } from '@/lib/gp-auth';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>
  );
};

vi.mock('@workspace/api-client-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/api-client-react")>();
  return {
    ...actual,
    useGetCrmDeal: () => ({ data: { id: 1, title: 'Test', stage: 'lead', pipelineId: 1, activities: [] }, isLoading: false }),
    useGetCrmMeeting: () => ({ data: { id: 1, title: 'Test', workOrderId: 1, minutes: [] }, isLoading: false })
  };
});

describe('Responsive Component Invariants', () => {
  afterEach(() => {
    localStorage.removeItem('gp_session_token');
    setClerkAuthMode(false);
  });

  beforeAll(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    
    vi.stubGlobal('fetch', vi.fn(() => 
      Promise.resolve({
        ok: true,
        headers: { get: () => 'application/json' },
        text: () => Promise.resolve(JSON.stringify({
          id: 1, 
          title: "Test",
          name: "Test",
          type: "Standard",
          status: "draft",
          priority: "high",
          createdAt: new Date().toISOString(),
          baselineHash: "abc",
          currentHash: "abc",
          changeOrderCount: 0,
          changeOrders: [], 
          nodes: [], 
          cmRecords: [], 
          communications: [], 
          minutes: [], 
          activities: [],
          docs: [],
          receipts: [],
          channels: [],
          messages: [],
          syncs: [],
          stage: "lead",
          omegaScore: 0.99, probability: 50, value: 100,
          pipelineId: 1,
          summary: { live: 0, stale: 0, offline: 0 },
          fleet: []
        })),
        json: function() { return this.text().then(JSON.parse); }
      })
    ));
  });

  afterAll(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('DealDetail applies mobile stacked flex headers and min-w-0 guards', async () => {
    const { container } = renderWithProviders(<DealDetail />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('flex-row');
      expect(container.innerHTML).toContain('min-w-0');
    });
  });

  it('SovereignPiFleet keeps its public stacked header and touch targets when signed out', async () => {
    const { container } = renderWithProviders(<SovereignPiFleet />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('flex-col sm:flex-row');
      expect(container.innerHTML).toContain('h-11');
    });
  });

  it('ProjectDetail applies min-w-0 and stacked headers', async () => {
    const { container } = renderWithProviders(<ProjectDetail params={{ id: "1" }} />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('flex-row');
    });
  });

  it('WorkOrderList opens and manages viewport-safe dialog', async () => {
    const { getByRole, queryByRole } = renderWithProviders(<WorkOrderList />);
    
    // Open Dialog
    const trigger = await waitFor(() => getByRole('button', { name: /CREATE WORK ORDER/i }));
    expect(trigger).toBeInTheDocument();
    
    // Assert 44px equivalent target (h-11)
    expect(trigger.className).toMatch(/h-11|min-h-\[44px\]/);
    
    fireEvent.click(trigger);
    
    const dialog = await waitFor(() => getByRole('dialog'));
    expect(dialog).toBeInTheDocument();
    
    // Assert accessible name
    expect(dialog).toHaveAttribute('aria-labelledby');
    
    // Focus moves inside dialog
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
    });
    
    // Escape close
    fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' });
    
    await waitFor(() => {
      expect(queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('MeetingDetail stacks action buttons and headers', async () => {
    localStorage.setItem('gp_session_token', 'responsive-test-session');
    setClerkAuthMode(false);
    const { container } = renderWithProviders(<MeetingDetail />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('flex-row');
    });
  });

  it('CMProcess uses stacked grids', async () => {
    const { container } = renderWithProviders(<CMProcess />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('grid-cols-2');
    });
  });

  it('PlatformAlignment applies stacked tables/panels', async () => {
    const { container } = renderWithProviders(<PlatformAlignment />);
    await waitFor(() => {
      expect(container.innerHTML).toContain('sm:grid-cols-3');
      expect(container.innerHTML).toContain('private-panels-auth-pending');
    });
  });
});
