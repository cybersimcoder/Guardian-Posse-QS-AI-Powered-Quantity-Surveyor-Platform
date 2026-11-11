import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Collect from './Collect';
import { downloadEvidencePack, EvidencePackDownloadError } from '@/lib/evidencePackDownload';

vi.mock('@/lib/evidencePackDownload', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/evidencePackDownload')>(),
  downloadEvidencePack: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ getToken: () => null }));
vi.mock('@/components/EvidenceChainStatus', () => ({ default: () => null }));
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500, headers: { 'Content-Type': 'application/json' } })));
  vi.mocked(downloadEvidencePack).mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows HTTP failure visibly, restores retry, and never claims a saved file', async () => {
  vi.mocked(downloadEvidencePack).mockRejectedValueOnce(new EvidencePackDownloadError('http', 500));
  render(<Collect />);
  fireEvent.click(screen.getByRole('button', { name: 'Export Pack' }));
  expect((await screen.findByRole('alert')).textContent).toContain('HTTP 500');
  expect((screen.getByRole('button', { name: 'Export Pack' }) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.queryByText(/Download requested/)).toBeNull();
});

it('disables duplicate exports, clears stale errors on retry and reports only a requested download', async () => {
  vi.mocked(downloadEvidencePack).mockRejectedValueOnce(new EvidencePackDownloadError('http', 403));
  render(<Collect />);
  const button = screen.getByRole('button', { name: 'Export Pack' }) as HTMLButtonElement;
  fireEvent.click(button);
  await screen.findByRole('alert');
  let finish!: () => void;
  vi.mocked(downloadEvidencePack).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button.disabled).toBe(true);
  expect(button.getAttribute('aria-busy')).toBe('true');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(downloadEvidencePack).toHaveBeenCalledTimes(2);
  finish();
  await waitFor(() => expect(button.disabled).toBe(false));
  expect(screen.getByRole('status').textContent).toContain('Download requested');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(downloadEvidencePack).toHaveBeenLastCalledWith('/api/otcomply/intelligence/evidence/pack', { 'Content-Type': 'application/json' });
});
