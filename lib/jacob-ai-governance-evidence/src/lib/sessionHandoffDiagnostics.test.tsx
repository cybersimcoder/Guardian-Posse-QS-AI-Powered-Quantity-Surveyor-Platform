import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());

describe('credential-free sign-in observations', () => {
  it('counts attempts, cancellation and mounts without storing identity', async () => {
    const diagnostics = await import('./sessionHandoffDiagnostics');
    diagnostics.observeCompletionMount();
    diagnostics.observeHandoff('requesting-clerk-credential');
    diagnostics.observeHandoff('requesting-api-session');
    diagnostics.observeHandoff('api-response', 401);
    diagnostics.observeHandoff('exchange-cancelled');
    expect(diagnostics.readHandoffDiagnostics()).toMatchObject({
      attempts: 1, cancellations: 1, completionMounts: 1, httpStatus: 401,
    });
    expect(Object.keys(diagnostics.readHandoffDiagnostics()).sort()).toEqual([
      'attempts', 'cancellations', 'completionMounts', 'history', 'httpStatus', 'protectedGate', 'stage',
    ]);
  });

  it('bounds history and removes the prior HTTP result on a new attempt', async () => {
    const diagnostics = await import('./sessionHandoffDiagnostics');
    diagnostics.observeHandoff('api-response', 200);
    for (let i = 0; i < 20; i++) diagnostics.observeHandoff('requesting-clerk-credential');
    expect(diagnostics.readHandoffDiagnostics()).toMatchObject({
      attempts: 20, httpStatus: null,
    });
    expect(diagnostics.readHandoffDiagnostics().history).toHaveLength(8);
  });

  it('publishes stable snapshots only on changes and permits unsubscribe', async () => {
    const diagnostics = await import('./sessionHandoffDiagnostics');
    expect(diagnostics.readHandoffDiagnostics()).toBe(diagnostics.readHandoffDiagnostics());
    const notify = vi.fn();
    const unsubscribe = diagnostics.subscribeHandoffDiagnostics(notify);
    diagnostics.observeHandoff('waiting-for-clerk');
    expect(notify).toHaveBeenCalledTimes(1);
    unsubscribe();
    diagnostics.observeHandoff('signed-out');
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
