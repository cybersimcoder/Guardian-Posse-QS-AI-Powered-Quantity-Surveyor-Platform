import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadEvidencePack, EvidencePackDownloadError, evidencePackFailureMessage } from './evidencePackDownload';

const endpoint = '/api/otcomply/intelligence/evidence/pack';
const payload = '{"packVersion":"EVPK-v1.0","captures":[]}';
const createUrl = vi.fn((_blob: Blob) => 'blob:test-pack');
const revokeUrl = vi.fn();
const click = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('URL', Object.assign(class {}, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('evidence pack request and safe diagnostics', () => {
  for (const [status, text] of [
    [401, 'Sign in again'], [403, 'Administrator access'],
    [404, 'check API routing'], [429, 'wait before retrying'],
    [500, 'check server configuration'], [503, 'check server configuration'],
  ] as const) {
    it(`surfaces HTTP ${status} without reflecting server bodies`, async () => {
      vi.mocked(fetch).mockResolvedValue(new Response('PRIVATE_PAYLOAD_CANARY', { status }));
      const error = await downloadEvidencePack(endpoint, {}).catch(e => e);
      expect(evidencePackFailureMessage(error)).toContain(text);
      expect(evidencePackFailureMessage(error)).toContain(`HTTP ${status}`);
      expect(evidencePackFailureMessage(error)).not.toContain('PRIVATE_PAYLOAD_CANARY');
      expect(createUrl).not.toHaveBeenCalled();
    });
  }
  it('keeps existing headers and adds only a cancellation signal', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(payload, { headers: { 'Content-Type': 'application/json' } }));
    const headers = { 'Content-Type': 'application/json' };
    await downloadEvidencePack(endpoint, headers);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(endpoint, { headers, signal: expect.any(AbortSignal) });
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revokeUrl).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:test-pack');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('preserves original response bytes, attaches an anchor and uses the JSON filename', async () => {
    const original = '{ "packVersion": "EVPK-v1.0", "captures": [] }\n';
    vi.mocked(fetch).mockResolvedValue(new Response(original, { headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
    click.mockImplementationOnce(function (this: HTMLAnchorElement) {
      expect(document.body.contains(this)).toBe(true);
      expect(this.download).toMatch(/^evidence-pack-\d{4}-\d{2}-\d{2}\.json$/);
    });
    await downloadEvidencePack(endpoint, {});
    expect(await createUrl.mock.calls[0][0].text()).toBe(original);
  });
  for (const [name, body, contentType] of [
    ['HTML fallback', '<html>PRIVATE_PAYLOAD_CANARY</html>', 'text/html'],
    ['malformed JSON', 'PRIVATE_PAYLOAD_CANARY', 'application/json'],
    ['error JSON', '{"error":"PRIVATE_PAYLOAD_CANARY"}', 'application/json'],
    ['null JSON', 'null', 'application/json'],
    ['wrong version', '{"packVersion":"unknown","captures":[]}', 'application/json'],
    ['missing captures', '{"packVersion":"EVPK-v1.0"}', 'application/json'],
  ]) {
    it(`rejects ${name} rather than downloading it as evidence`, async () => {
      vi.mocked(fetch).mockResolvedValue(new Response(body, { headers: { 'Content-Type': contentType } }));
      const error = await downloadEvidencePack(endpoint, {}).catch(e => e);
      expect(evidencePackFailureMessage(error)).toContain('unexpected response');
      expect(evidencePackFailureMessage(error)).not.toContain('PRIVATE_PAYLOAD_CANARY');
      expect(createUrl).not.toHaveBeenCalled();
    });
  }
  it('reports network failure and hides arbitrary exceptions', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('PRIVATE_PAYLOAD_CANARY'));
    const error = await downloadEvidencePack(endpoint, {}).catch(e => e);
    expect(evidencePackFailureMessage(error)).toContain('Check the connection');
    expect(evidencePackFailureMessage(error)).not.toContain('PRIVATE_PAYLOAD_CANARY');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('aborts and reports a stalled request after 30 seconds', async () => {
    vi.mocked(fetch).mockImplementation((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const outcome = downloadEvidencePack(endpoint, {}).catch(e => e);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(evidencePackFailureMessage(await outcome)).toContain('timed out');
    expect(createUrl).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('releases a failed browser download immediately and removes its anchor', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(payload, { headers: { 'Content-Type': 'application/json' } }));
    click.mockImplementationOnce(() => { throw new Error('PRIVATE_PAYLOAD_CANARY'); });
    const error = await downloadEvidencePack(endpoint, {}).catch(e => e);
    expect(evidencePackFailureMessage(error)).toContain('browser could not start');
    expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:test-pack');
    expect(document.querySelector('a[download]')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('does not display arbitrary exception messages or rejected-request bodies', () => {
    expect(evidencePackFailureMessage(new Error('PRIVATE_PAYLOAD_CANARY'))).not.toContain('PRIVATE_PAYLOAD_CANARY');
    expect(evidencePackFailureMessage(new EvidencePackDownloadError('http', 400))).toContain('rejected');
  });
});
