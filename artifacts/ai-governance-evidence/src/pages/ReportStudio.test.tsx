import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import ReportStudio, { POSTURE_HUB_BY_FRAMEWORK } from './ReportStudio';

afterEach(cleanup);

describe('ReportStudio', () => {
  it('renders without crashing', () => {

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ReportStudio /></QueryClientProvider>);

    expect(screen.getByText('Report Studio')).toBeTruthy();
    expect(screen.getByText('Generate static, self-contained HTML evidence packages for review', { exact: false })).toBeTruthy();
  });

  it('can add a finding', () => {

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ReportStudio /></QueryClientProvider>);

    expect(screen.queryByDisplayValue('New finding')).toBeNull();

    const addFindingBtn = screen.getByRole('button', { name: /Add Finding/i });
    fireEvent.click(addFindingBtn);

    expect(screen.getByDisplayValue('New finding')).toBeTruthy();
  });

  it('declares exact native-hub mappings for all four newly supported frameworks', () => {
    expect(POSTURE_HUB_BY_FRAMEWORK["CMMC Level 1"]).toBe("cmmc-l1-hub");
    expect(POSTURE_HUB_BY_FRAMEWORK["NIST AI RMF"]).toBe("nist-ai-rmf-hub");
    expect(POSTURE_HUB_BY_FRAMEWORK["NIST SP 800-171 Rev 3"]).toBe("nist800171r3-hub");
    expect(POSTURE_HUB_BY_FRAMEWORK["IEC 62443-3-3"]).toBe("iec62443-3-3-hub");
  });
});
