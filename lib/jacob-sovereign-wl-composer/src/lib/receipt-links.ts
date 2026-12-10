import { MODEL_HANDOFF_REQUIREMENTS, OFFLINE_RECEIPT_DESTINATIONS } from './offline-receipt-scope.ts';
import { resolveReceiptUrl, type ReceiptLinkContext } from './native-receipt-url.ts';

export const MODEL_STATUS = 'UNQUALIFIED' as const;
export const BOUNDARY_COPY = {
  hosted: 'Hosted Composer never reads native Hub receipts or ledger data. Links open the governed source app; counts and acceptance are shown only there.',
  offline: 'Receipts are visible only in the installed Guardian QS on the Hub, signed in with the local account. If the native source is not installed or not running, the link will not load; that is unavailable, not empty.',
  model: 'Model handoff remains UNQUALIFIED unless an independent post-training task evaluation binds the exact model, adapter and corpus, and an operator approves it. Prompting and a model name alone are not training.',
} as const;

/** Resolve a destination to an absolute-path href, never prefixing the Composer base path. */
export function receiptHref(path: string, context?: ReceiptLinkContext): string {
  return resolveReceiptUrl(path.startsWith('/') ? path : `/${path}`, context);
}
export const receiptLinks = (context?: ReceiptLinkContext) =>
  OFFLINE_RECEIPT_DESTINATIONS.map(d => ({ ...d, href: receiptHref(d.path, context) }));
export const modelRequirements = () => [...MODEL_HANDOFF_REQUIREMENTS];
