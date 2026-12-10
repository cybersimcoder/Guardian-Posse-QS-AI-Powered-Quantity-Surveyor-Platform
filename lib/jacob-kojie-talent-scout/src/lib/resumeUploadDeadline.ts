export const RESUME_UPLOAD_TIMEOUT_MS = 120_000;

/** Bounds preparation, POST and response-body reading, even if an adapter ignores abort. */
export async function withResumeUploadDeadline<T>(
  work: (signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    onAbort = () => {
      reject(new DOMException("Upload canceled", "AbortError"));
      controller.abort();
    };
    parent?.addEventListener("abort", onAbort, { once: true });
    if (parent?.aborted) { onAbort(); return; }
    timer = setTimeout(() => {
      reject(Object.assign(new Error(
        "This file exceeded the 2-minute processing limit. It may still finish on the server. Check saved resumes before retrying."),
      { code: "resume_upload_timeout" }));
      controller.abort();
    }, RESUME_UPLOAD_TIMEOUT_MS);
  });
  try {
    if (controller.signal.aborted) return await deadline;
    return await Promise.race([deadline, work(controller.signal)]);
  } finally {
    clearTimeout(timer);
    if (onAbort) parent?.removeEventListener("abort", onAbort);
  }
}
