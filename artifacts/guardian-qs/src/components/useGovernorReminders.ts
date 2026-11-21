import { useEffect, useReducer, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

export const REMINDER_WINDOW_MS = 120000;
export const REMINDER_FRESHNESS_MS = 30000;
type RequestMetadata = {
  projectId: number;
  proposalId: string;
  leaseId: string;
  leaseExpiresAt: string;
  state: string;
  approvalRequired: boolean;
  approvalGranted?: boolean;
};
// Browser-memory only; no payloads, persistence, external messages or authority.
// Share deduplication across remounts within this app's QueryClient.
const ledgers = new WeakMap<QueryClient, Map<string, number>>();

export function useGovernorReminders(input: {
  account: string;
  scope: string;
  projectId?: number;
  enabled: boolean;
  verified: boolean;
  /** Transient token renewal only; failure and identity changes must not pause. */
  paused?: boolean;
  updatedAt: number;
  proposals: RequestMetadata[];
}) {
  const client = useQueryClient();
  const [, tick] = useReducer(n => n + 1, 0);
  const visible = useRef(new Set<string>());
  const previousScope = useRef(input.scope);
  if (previousScope.current !== input.scope || (!input.paused && (!input.enabled || !input.verified))) {
    visible.current.clear();
    previousScope.current = input.scope;
  }
  const now = Date.now();
  const fresh = !input.paused && input.enabled && input.verified &&
    input.updatedAt > 0 && now < input.updatedAt + REMINDER_FRESHNESS_MS;
  const candidates = fresh ? input.proposals.filter(p =>
    (input.projectId === undefined || p.projectId === input.projectId) && p.proposalId && p.leaseId &&
    p.state === "pending" && p.approvalRequired && !p.approvalGranted &&
    Date.parse(p.leaseExpiresAt) > now &&
    Date.parse(p.leaseExpiresAt) - now <= REMINDER_WINDOW_MS) : [];
  const key = (p: RequestMetadata) => JSON.stringify([input.account, p.projectId, p.proposalId, p.leaseId]);
  const reminders = candidates.filter(p => visible.current.has(key(p)));

  useEffect(() => {
    let ledger = ledgers.get(client);
    if (!ledger) { ledger = new Map(); ledgers.set(client, ledger); }
    for (const [id, expiry] of ledger) if (expiry <= Date.now()) ledger.delete(id);
    // Keep only the previously visible keys through a routine renewal. They
    // remain hidden (no candidates) until current verification succeeds. A
    // dismissed key is absent, so renewal cannot resurrect it.
    if (input.paused) return;
    const active = new Set(candidates.map(key));
    let changed = false;
    for (const id of visible.current) {
      if (!active.has(id)) { visible.current.delete(id); changed = true; }
    }
    for (const p of candidates) {
      const id = key(p);
      if (!ledger.has(id)) {
        ledger.set(id, Date.parse(p.leaseExpiresAt));
        visible.current.add(id);
        changed = true;
      }
    }
    if (changed) tick();
    if (!fresh) return;
    // Wake at the reminder window, lease expiry, or freshness limit even if
    // polling is suspended. Expiry never relies on another server response.
    const boundaries = [input.updatedAt + REMINDER_FRESHNESS_MS];
    for (const p of input.proposals) {
      const expiry = Date.parse(p.leaseExpiresAt);
      boundaries.push(expiry - REMINDER_WINDOW_MS, expiry);
    }
    const next = Math.min(...boundaries.filter(t => t > Date.now()));
    const timer = setTimeout(tick, Math.max(1, next - Date.now()));
    return () => clearTimeout(timer);
  });

  function dismiss(proposal: RequestMetadata) {
    visible.current.delete(key(proposal));
    tick();
  }
  return { reminders, dismiss };
}
