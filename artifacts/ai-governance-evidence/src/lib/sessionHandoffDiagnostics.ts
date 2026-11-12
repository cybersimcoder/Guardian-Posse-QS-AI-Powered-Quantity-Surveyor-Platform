/**
 * Volatile, credential-free handoff observations. This is not authentication
 * state and must never be used to grant access or infer an account identity.
 */
export type HandoffStage =
  | 'app-loaded'
  | 'waiting-for-clerk'
  | 'identity-reconciliation-deferred'
  | 'signed-out'
  | 'requesting-clerk-credential'
  | 'requesting-api-session'
  | 'api-response'
  | 'session-stored'
  | 'session-cleared'
  | 'sdk-account-transition'
  | 'retry-scheduled'
  | 'exchange-failed'
  | 'exchange-cancelled';

type Observation = {
  stage: HandoffStage;
  attempts: number;
  cancellations: number;
  completionMounts: number;
  httpStatus: number | null;
  protectedGate: 'not-mounted' | 'waiting' | 'ready';
  history: readonly string[];
};

const epoch = Date.now();
const subscribers = new Set<() => void>();
let observation: Observation = {
  stage: 'app-loaded', attempts: 0, cancellations: 0,
  completionMounts: 0, httpStatus: null, protectedGate: 'not-mounted', history: [],
};

function publish(next: Observation) {
  observation = next;
  subscribers.forEach(notify => notify());
}

export function observeHandoff(stage: HandoffStage, httpStatus?: number) {
  const elapsed = Math.max(0, Math.round((Date.now() - epoch) / 1000));
  publish({
    ...observation,
    stage,
    attempts: observation.attempts + (stage === 'requesting-clerk-credential' ? 1 : 0),
    cancellations: observation.cancellations + (stage === 'exchange-cancelled' ? 1 : 0),
    httpStatus: stage === 'requesting-clerk-credential' ? null : httpStatus ?? observation.httpStatus,
    history: [...observation.history, `${elapsed}s ${stage}${httpStatus ? ` HTTP ${httpStatus}` : ''}`].slice(-8),
  });
}

export function observeCompletionMount() {
  publish({ ...observation, completionMounts: observation.completionMounts + 1 });
}

export function observeProtectedGate(protectedGate: Observation['protectedGate']) {
  if (observation.protectedGate !== protectedGate) publish({ ...observation, protectedGate });
}

export function readHandoffDiagnostics() { return observation; }

export function subscribeHandoffDiagnostics(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}
