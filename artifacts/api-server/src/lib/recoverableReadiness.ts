/** A retryable gate for idempotent schema initialization, never user mutations. */
export class BackendUnavailableError extends Error {
  readonly status = 503;
  constructor() { super("backend_temporarily_unavailable"); }
}

export function recoverableReadiness(
  initialize: () => Promise<unknown>,
  cooldownMs = 5_000,
): Promise<void> {
  let attempt: Promise<void> | undefined;
  let failedAt: number | undefined;
  const ensure = (): Promise<void> => {
    if (attempt && (failedAt === undefined || Date.now() - failedAt < cooldownMs)) return attempt;
    failedAt = undefined;
    attempt = Promise.resolve().then(initialize).then(() => {}, () => {
      failedAt = Date.now();
      throw new BackendUnavailableError();
    });
    // Eager bootstrap has no request awaiting it yet; retain, but handle, rejection.
    void attempt.catch(() => {});
    return attempt;
  };
  // A Promise-compatible gate keeps every dependent await/then on the latest
  // attempt. A plain cached Promise would remain rejected until process restart.
  const gate: Promise<void> = {
    then: (fulfilled, rejected) => ensure().then(fulfilled, rejected),
    catch: rejected => ensure().catch(rejected),
    finally: settled => ensure().finally(settled),
    [Symbol.toStringTag]: "Promise",
  };
  void ensure();
  return gate;
}
