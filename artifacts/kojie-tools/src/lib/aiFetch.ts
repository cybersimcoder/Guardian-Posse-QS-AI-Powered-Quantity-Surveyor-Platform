/**
 * safeFetchJson — POSTs JSON and parses JSON, but turns the cryptic
 * "JSON.parse: unexpected character at line 1 column 1 of the JSON data"
 * into a useful message when the server returns HTML / empty body
 * (504 from the proxy, Cloudflare error page, dead worker, etc).
 *
 * Always throws Error with a human-readable message on any failure.
 */
export async function safeFetchJson<T = unknown>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (networkErr) {
    throw new Error(
      networkErr instanceof Error
        ? `Network error: ${networkErr.message}`
        : "Network error: request failed",
    );
  }

  const text = await res.text().catch(() => "");
  const ctype = res.headers.get("content-type") ?? "";
  const looksJson = ctype.includes("json") || /^\s*[{[]/.test(text);

  let parsed: unknown = null;
  let parseErr: Error | null = null;
  if (looksJson && text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      parseErr = e instanceof Error ? e : new Error(String(e));
    }
  }

  if (!res.ok) {
    const serverMsg =
      (parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error?: unknown }).error ?? "")
        : "") || text.slice(0, 180).trim();
    throw new Error(
      serverMsg
        ? `${serverMsg} (HTTP ${res.status})`
        : `Request failed (HTTP ${res.status})`,
    );
  }

  if (parsed === null) {
    if (parseErr) {
      throw new Error(
        `Server returned non-JSON response — ${text.slice(0, 140).trim() || "(empty body)"}`,
      );
    }
    throw new Error(
      `Server returned an empty or non-JSON response${ctype ? ` (${ctype})` : ""}`,
    );
  }

  return parsed as T;
}
