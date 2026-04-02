/**
 * Shared AI utilities for all Kojie intelligence endpoints.
 */

/**
 * fetch() wrapper with an AbortController timeout.
 * Prevents AI calls from hanging indefinitely under production load.
 *
 * @param url     - OpenAI API URL
 * @param init    - fetch RequestInit (headers, body, method, etc.)
 * @param timeoutMs - max wait time (default 30 s)
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 30_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return response;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`AI request timed out after ${timeoutMs / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
