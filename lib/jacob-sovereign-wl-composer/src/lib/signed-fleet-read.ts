export type SignedPresence = {
  nodeId: string;
  role: string | null;
  status: 'online' | 'stale' | 'enrolled' | 'revoked';
  lastVerifiedAt: string | null;
  receiptHash: string | null;
};

export type SignedPresenceRead = {
  capturedAt: string;
  freshnessSeconds: number;
  nodes: SignedPresence[];
};

export function parseSignedPresence(value: unknown): SignedPresenceRead {
  if (!value || typeof value !== 'object') throw Error('The fleet service did not return a signed presence snapshot.');
  const result = value as SignedPresenceRead;
  if (!Number.isFinite(Date.parse(result.capturedAt)) || !Number.isFinite(result.freshnessSeconds)
    || result.freshnessSeconds <= 0 || !Array.isArray(result.nodes)) {
    throw Error('The fleet service returned an invalid signed presence snapshot.');
  }
  if (result.nodes.some(n => !n || typeof n.nodeId !== 'string' || !n.nodeId
    || !['online', 'stale', 'enrolled', 'revoked'].includes(n.status)
    || (n.role !== null && typeof n.role !== 'string')
    || (n.lastVerifiedAt !== null && (typeof n.lastVerifiedAt !== 'string' || !Number.isFinite(Date.parse(n.lastVerifiedAt))))
    || (n.status === 'online' && (!n.lastVerifiedAt || !/^[a-f0-9]{64}$/i.test(n.receiptHash ?? ''))))) {
    throw Error('The fleet response did not include the expected signed node evidence.');
  }
  return result;
}
