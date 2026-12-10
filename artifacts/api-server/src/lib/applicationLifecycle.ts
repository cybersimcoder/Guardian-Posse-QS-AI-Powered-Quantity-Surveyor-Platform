import { ApplicationLifecycle, exposeApplicationShutdown } from "@guardian-posse/nucleus-sdk/application-lifecycle";

export const applicationLifecycle = new ApplicationLifecycle();

/** Called by the executable, not module imports/tests. */
export function exposeApiShutdown(): void {
  exposeApplicationShutdown(applicationLifecycle);
}

/** Register each scheduler explicitly, including its initial delayed tick. */
export function backgroundInterval(work: () => unknown | Promise<unknown>, ms: number): NodeJS.Timeout {
  const timer = setInterval(() => {
    void applicationLifecycle.run(work).catch(error =>
      process.emitWarning(String(error), { code: "BACKGROUND_TASK_FAILED" }));
  }, ms);
  applicationLifecycle.quiesce(() => clearInterval(timer));
  return timer;
}

export function backgroundTimeout(work: () => unknown | Promise<unknown>, ms: number): NodeJS.Timeout {
  const timer = setTimeout(() => {
    unregister();
    void applicationLifecycle.run(work).catch(error =>
      process.emitWarning(String(error), { code: "BACKGROUND_TASK_FAILED" }));
  }, ms);
  const unregister = applicationLifecycle.quiesce(() => clearTimeout(timer));
  return timer;
}

export function backgroundNow(work: () => unknown | Promise<unknown>): void {
  void applicationLifecycle.run(work).catch(error =>
    process.emitWarning(String(error), { code: "BACKGROUND_TASK_FAILED" }));
}
