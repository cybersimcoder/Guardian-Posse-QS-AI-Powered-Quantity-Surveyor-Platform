export type SignedFleetPresentationNode = {
  status: 'online' | 'stale' | 'enrolled';
};

export function signedFleetSummary(nodes: SignedFleetPresentationNode[]): {
  total: number;
  recent: number;
  stale: number;
  enrolled: number;
};
export function signedReceiptStatusLabel(status: SignedFleetPresentationNode['status']): string;