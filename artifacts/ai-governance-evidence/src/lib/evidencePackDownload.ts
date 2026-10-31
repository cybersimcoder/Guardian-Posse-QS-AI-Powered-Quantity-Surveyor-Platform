type Failure = 'http' | 'network' | 'timeout' | 'invalid-response' | 'browser';

export class EvidencePackDownloadError extends Error {
  constructor(readonly reason: Failure, readonly status?: number) {
    super('Evidence pack download failed');
    this.name = 'EvidencePackDownloadError';
  }
}

/** Never render backend bodies or arbitrary exceptions: they may contain secrets. */
export function evidencePackFailureMessage(error: unknown): string {
  if (!(error instanceof EvidencePackDownloadError)) {
    return 'The browser could not start the download. Retry and check browser download permissions.';
  }
  if (error.reason === 'timeout') return 'Export timed out. Check the connection and retry.';
  if (error.reason === 'network') return 'Could not reach the evidence service. Check the connection and retry.';
  if (error.reason === 'invalid-response') return 'Export returned an unexpected response, not an evidence pack. Check API routing and retry.';
  if (error.reason !== 'http') return 'The browser could not start the download. Retry and check browser download permissions.';
  if (error.status === 401) return 'Export failed (HTTP 401). Sign in again, then retry.';
  if (error.status === 403) return 'Export failed (HTTP 403). Administrator access is required.';
  if (error.status === 429) return 'Export failed (HTTP 429). Too many requests; wait before retrying.';
  if (error.status === 404) return 'Export failed (HTTP 404). The evidence pack endpoint was not found; check API routing.';
  if (error.status && error.status >= 500) return `Export failed (HTTP ${error.status}). The evidence service could not complete the request. Retry later; if it persists, ask the administrator to check server configuration.`;
  return 'The evidence service rejected the export request. Retry or contact the administrator.';
}

/** Request the existing admin-gated JSON export; never change authentication. */
export async function downloadEvidencePack(endpoint: string, headers: Record<string, string>): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 30_000);
  let objectUrl: string | undefined;
  let anchor: HTMLAnchorElement | undefined;
  try {
    let response: Response;
    try {
      response = await fetch(endpoint, { headers, signal: controller.signal });
    } catch {
      throw new EvidencePackDownloadError(controller.signal.aborted ? 'timeout' : 'network');
    }
    if (!response.ok) throw new EvidencePackDownloadError('http', response.status);
    if (!/^application\/(?:json|[\w.-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      throw new EvidencePackDownloadError('invalid-response');
    }
    let blob: Blob;
    try {
      blob = await response.blob();
      const data: unknown = JSON.parse(await blob.text());
      if (!data || typeof data !== 'object' || !('packVersion' in data) ||
          data.packVersion !== 'EVPK-v1.0' || !('captures' in data) || !Array.isArray(data.captures)) {
        throw new Error('Unexpected pack shape');
      }
    } catch {
      throw new EvidencePackDownloadError(controller.signal.aborted ? 'timeout' : 'invalid-response');
    }
    objectUrl = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `evidence-pack-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    // Keep the URL alive until the browser has had time to consume the click.
    const completedUrl = objectUrl;
    window.setTimeout(() => URL.revokeObjectURL(completedUrl), 1_000);
    objectUrl = undefined;
  } catch (error) {
    if (error instanceof EvidencePackDownloadError) throw error;
    throw new EvidencePackDownloadError('browser');
  } finally {
    window.clearTimeout(timer);
    anchor?.remove();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
