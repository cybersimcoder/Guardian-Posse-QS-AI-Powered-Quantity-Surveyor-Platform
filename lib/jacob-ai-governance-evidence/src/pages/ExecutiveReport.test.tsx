import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExecutiveReport from './ExecutiveReport';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

vi.mock('@/lib/api', () => ({
  getApiBase: () => '', apiHeaders: () => ({ Authorization: 'Bearer synthetic-report-reader' }),
}));

const statuses = [
  ['AUTHORIZED', 'AUTHORIZED'],
  ['AT_RISK', 'AT RISK'],
  ['NON_COMPLIANT', 'NON-COMPLIANT'],
  ['NO_DATA', 'NO DATA'],
  ['NO_EVIDENCE', 'NO EVIDENCE'],
  ['EVIDENCE_ONLY', 'EVIDENCE ONLY'],
  ['FUTURE_STATUS', 'UNKNOWN · FUTURE_STATUS'],
  [null, 'UNKNOWN STATUS'],
] as const;

describe('CEXR framework status rendering', () => {
  it('renders every known evidence posture and explicitly labels unknown values', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        generatedAt: '2025-01-01T00:00:00.000Z',
        summary: {
          avgScore: null, totalControls: 0, totalMet: 0, totalPoam: 0,
          totalOverdue: 0, authorized: 0, atRisk: 0, nonCompliant: 0, ecclCount: 0,
        },
        frameworks: statuses.map(([status], index) => ({
          hubId: `framework-${index}`,
          frameworkName: `Framework ${index}`,
          short: `FW${index}`,
          threshold: 80,
          hexColor: '#334155',
          score: null,
          met: 0,
          partial: 0,
          notMet: 0,
          na: 0,
          total: 0,
          overdue: 0,
          trend30d: null,
          status,
        })),
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ExecutiveReport />);
    expect(screen.getByRole('link', { name: 'Open CMMC evidence dashboard' }).getAttribute('href')).toBe('/dashboard');
    for (const [, label] of statuses) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
  });
});

function summaryResponse() {
  return {
    ok: true,
    json: async () => ({
      generatedAt: '2026-12-05T12:00:00Z', frameworks: [],
      summary: { avgScore: null, totalControls: 0, totalMet: 0, totalPoam: 0,
        totalOverdue: 0, authorized: 0, atRisk: 0, nonCompliant: 0, ecclCount: 0 },
    }),
  };
}

function reportTab() {
  const doc = document.implementation.createHTMLDocument();
  const write = vi.spyOn(doc, 'write');
  const close = vi.fn();
  const tab = { document: doc, opener: window, closed: false, close };
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
  return { tab, write, close, open };
}

describe('overall executive report exports', () => {
  it('opens the tab during the click, then writes the fresh authorized report', async () => {
    let finish!: (value: unknown) => void;
    const fetchMock = vi.fn().mockResolvedValueOnce(summaryResponse())
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const output = reportTab();
    render(<ExecutiveReport />);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Open Printable Report' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Open Printable Report' }));
    expect(output.open).toHaveBeenCalledOnce();
    expect(output.open.mock.invocationCallOrder[0]).toBeLessThan(fetchMock.mock.invocationCallOrder[1]);
    expect(output.tab.opener).toBeNull();
    expect(output.tab.document.body.textContent).toContain('Preparing');
    const html = '<!doctype html><title>Executive report</title><h1>Synthetic executive brief</h1>';
    await act(async () => { finish({ ok: true, text: async () => html }); });
    expect(output.write).toHaveBeenCalledWith(html);
    expect(fetchMock.mock.calls[1]).toEqual(['/api/evidence-hub/cexr/print',
      expect.objectContaining({ credentials: 'include', cache: 'no-store', redirect: 'error',
        headers: { Authorization: 'Bearer synthetic-report-reader' }, signal: expect.any(AbortSignal) })]);
  });

  it('explains popup blocking instead of silently doing nothing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(summaryResponse());
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'open').mockReturnValue(null);
    render(<ExecutiveReport />);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Open Printable Report' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Open Printable Report' }));
    expect(screen.getByRole('alert').textContent).toContain('Allow pop-ups');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('closes the placeholder tab and reports a failed source request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(summaryResponse()).mockResolvedValueOnce({ ok: false, status: 403 }));
    const output = reportTab();
    render(<ExecutiveReport />);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Open Printable Report' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Open Printable Report' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No report was generated');
    expect(output.close).toHaveBeenCalledOnce();
    expect(output.write).not.toHaveBeenCalled();
  });

  it('bounds a stalled print request and restores the control', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(summaryResponse())
      .mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })));
    const output = reportTab();
    render(<ExecutiveReport />);
    const button = screen.getByRole('button', { name: 'Open Printable Report' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    vi.useFakeTimers();
    fireEvent.click(button);
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(output.close).toHaveBeenCalledOnce();
    expect(screen.getByRole('alert').textContent).toContain('No report was generated');
    expect(button.disabled).toBe(false);
  });

  it('makes workbook failures visible', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(summaryResponse()).mockResolvedValueOnce({ ok: false, status: 503 }));
    render(<ExecutiveReport />);
    const button = screen.getByRole('button', { name: 'Download Excel Report' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toContain('Excel report could not be downloaded');
    expect(button.disabled).toBe(false);
  });

  it('does not enable exports after the report source fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    render(<ExecutiveReport />);
    expect((await screen.findByRole('alert')).textContent).toContain('could not load');
    expect((screen.getByRole('button', { name: 'Open Printable Report' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Download Excel Report' }) as HTMLButtonElement).disabled).toBe(true);
  });
});