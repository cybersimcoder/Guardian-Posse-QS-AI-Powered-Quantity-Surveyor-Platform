/**
 * Explicit application-owned teardown. No signals, forced exits, socket
 * destruction, or global timer interception. A hung task deliberately stays hung.
 */
export class ApplicationLifecycle {
  private phase: "running" | "draining" | "closed" | "failed" = "running";
  private pending = new Set<Promise<unknown>>();
  private stoppers = new Set<() => void>();
  private drainers: Array<() => Promise<void>> = [];
  private finalizers: Array<() => Promise<void>> = [];
  private result?: Promise<void>;

  get draining(): boolean { return this.phase !== "running"; }

  /** Only admitted work is tracked; startup must not create new work after drain. */
  run<T>(work: () => T | Promise<T>): Promise<T | undefined> {
    if (this.draining) return Promise.resolve(undefined);
    const task = Promise.resolve().then(work);
    this.pending.add(task);
    void task.then(() => this.pending.delete(task), () => this.pending.delete(task));
    return task;
  }

  quiesce(stop: () => void): () => void {
    if (this.draining) { stop(); return () => {}; }
    this.stoppers.add(stop);
    return () => { this.stoppers.delete(stop); };
  }

  /** Register resources before starting them. Late resource acquisition is refused. */
  drain(close: () => Promise<void>): void {
    if (this.draining) throw Error("APPLICATION_ALREADY_DRAINING");
    this.drainers.push(close);
  }

  finalize(close: () => Promise<void>): void {
    if (this.draining) throw Error("APPLICATION_ALREADY_DRAINING");
    this.finalizers.push(close);
  }

  shutdown(): Promise<void> {
    if (this.result) return this.result;
    this.phase = "draining"; // Synchronous admission barrier, before any await.
    this.result = this.finish();
    return this.result;
  }

  private async finish(): Promise<void> {
    try {
      const errors: unknown[] = [];
      for (const stop of this.stoppers) {
        try { stop(); } catch (error) { errors.push(error); }
      }
      // Listener closure must begin before waiting on current background work.
      const drains = this.drainers.map(async close => close());
      const outcomes = await Promise.allSettled([...drains, ...this.pending]);
      for (const outcome of outcomes) if (outcome.status === "rejected") errors.push(outcome.reason);
      // Never close persistence under failed or unfinished active work.
      if (errors.length) throw new AggregateError(errors, "APPLICATION_DRAIN_INCOMPLETE");
      for (const close of this.finalizers) await close();
      this.phase = "closed";
    } catch (error) {
      this.phase = "failed";
      throw error;
    }
  }
}

export const APPLICATION_SHUTDOWN = Symbol.for("guardian-posse.application-shutdown.v1");
type ShutdownHost = typeof globalThis & { [APPLICATION_SHUTDOWN]?: () => Promise<void> };

/** The injected broker transport invokes only this callback, never OS handlers. */
export function exposeApplicationShutdown(lifecycle: ApplicationLifecycle): void {
  const host = globalThis as ShutdownHost;
  if (host[APPLICATION_SHUTDOWN]) throw Error("APPLICATION_SHUTDOWN_ALREADY_REGISTERED");
  host[APPLICATION_SHUTDOWN] = () => lifecycle.shutdown();
  // The transport may have received stop while imports were still loading.
  // Notify after this synchronous resource-registration turn has completed.
  const notify = (globalThis as typeof globalThis & {
    [key: symbol]: unknown;
  })[Symbol.for("guardian-posse.application-shutdown-registered.v1")];
  if (typeof notify === "function") queueMicrotask(() => notify());
}
