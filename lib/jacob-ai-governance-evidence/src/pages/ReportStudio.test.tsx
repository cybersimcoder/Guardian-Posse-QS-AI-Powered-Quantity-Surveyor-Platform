import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReportStudio, { GrokDraftAssistPanel, POSTURE_HUB_BY_FRAMEWORK } from './ReportStudio';
import { getApiBase } from '@/lib/api';
import { Link, Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { getGetGovernanceReportWorkspaceQueryKey } from '@workspace/api-client-react';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ReportStudio', () => {
  it('selects the linked workspace when an in-app link changes only the query', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const location = memoryLocation({ path: '/ai-governance-evidence/report-studio?workspace=first' });
    render(<QueryClientProvider client={queryClient}>
      <Router base="/ai-governance-evidence" hook={location.hook}>
        <Link href="/report-studio?workspace=second">Open second draft</Link>
        <ReportStudio />
      </Router>
    </QueryClientProvider>);
    await waitFor(() => expect(queryClient.getQueryCache().find({
      queryKey: getGetGovernanceReportWorkspaceQueryKey('first'), exact: true,
    })).toBeDefined());
    fireEvent.click(screen.getByRole('link', { name: 'Open second draft' }));
    await waitFor(() => expect(queryClient.getQueryCache().find({
      queryKey: getGetGovernanceReportWorkspaceQueryKey('second'), exact: true,
    })).toBeDefined());
  });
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

  it('requests and displays an editable draft and supports manual copy and workspace clearing', async () => {
    const packet = { action: "manual-review", references: ["workspace summary"] };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        provider: "perplexity",
        model: "xai/grok-4.6",
        draft: "Review this generated draft.",
        inputSha256: "abc123",
        computerPacket: packet
      })
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const view = render(<GrokDraftAssistPanel workspaceId="workspace/one" />);

    fireEvent.click(screen.getByTestId("button-generate-grok-draft"));
    const draftField = await screen.findByTestId("textarea-grok-draft");
    expect((draftField as HTMLTextAreaElement).value).toBe("Review this generated draft.");
    expect(screen.getByText(/not evidence, proof, or approval/i)).toBeTruthy();
    expect(screen.getByTestId("text-grok-input-sha256").textContent).toBe("abc123");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${getApiBase()}/api/governance-report-workspaces/workspace%2Fone/grok-draft`);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });

    fireEvent.change(draftField, { target: { value: "My edited draft" } });
    fireEvent.click(screen.getByTestId("button-copy-grok-draft"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("My edited draft"));
    fireEvent.click(screen.getByTestId("button-copy-computer-packet"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(JSON.stringify(packet, null, 2)));
    expect(screen.getByText(/manual handoff only/i)).toBeTruthy();

    view.rerender(<GrokDraftAssistPanel workspaceId="workspace/two" />);
    expect(screen.queryByTestId("textarea-grok-draft")).toBeNull();
    expect(screen.queryByTestId("text-grok-input-sha256")).toBeNull();
  });

  it('shows loading and errors, then allows retry after draft generation fails', async () => {
    let resolveFirstRequest: ((response: any) => void) | undefined;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise(resolve => { resolveFirstRequest = resolve; }))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          provider: "perplexity",
          model: "xai/grok-4.6",
          draft: "Retry succeeded.",
          inputSha256: "retry-hash",
          computerPacket: {}
        })
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<GrokDraftAssistPanel workspaceId="saved-workspace" />);

    fireEvent.click(screen.getByTestId("button-generate-grok-draft"));
    expect(screen.getByTestId("status-grok-draft-loading")).toBeTruthy();
    resolveFirstRequest?.({
      ok: false,
      status: 503,
      json: async () => ({ message: "Draft service unavailable" })
    });
    expect((await screen.findByTestId("status-grok-draft-error")).textContent).toContain("Draft service unavailable");

    fireEvent.click(screen.getByTestId("button-generate-grok-draft"));
    expect(await screen.findByDisplayValue("Retry succeeded.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
