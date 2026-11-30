export function signedFleetSummary(nodes) {
  const list = Array.isArray(nodes) ? nodes : [];
  return {
    total: list.length,
    recent: list.filter((node) => node.status === 'online').length,
    stale: list.filter((node) => node.status === 'stale').length,
    enrolled: list.filter((node) => node.status === 'enrolled').length,
  };
}

export function signedReceiptStatusLabel(status) {
  if (status === 'revoked') return 'Enrollment revoked; no active signed key';
  if (status === 'online') return 'Fresh signed receipt';
  if (status === 'enrolled') return 'Enrolled; offline / no verified receipt';
  return 'Stale receipt / freshness gap';
}