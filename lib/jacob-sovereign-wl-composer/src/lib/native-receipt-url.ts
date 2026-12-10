export type ReceiptLinkContext = {
  native: boolean; hostname: string; protocol: string; guardianPort: string; guardianBasePath: string;
};
/** URL selection is transport only, never authentication or workspace authority. */
export function resolveReceiptUrl(path: string, context?: ReceiptLinkContext): string {
  if (!/^\/[A-Za-z0-9/_-]+$/.test(path)) throw new Error("Invalid governed receipt destination.");
  if (!context?.native) return path;
  if (!/^(localhost|[a-zA-Z0-9][a-zA-Z0-9.-]*|\[[0-9a-fA-F:]+\])$/.test(context.hostname) ||
      !["http:", "https:"].includes(context.protocol)) throw new Error("Invalid installed Hub address.");
  const port = Number(context.guardianPort);
  if (!/^\d+$/.test(context.guardianPort) || !Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid installed Guardian GUI port.");
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(context.guardianBasePath))
    throw new Error("Invalid installed Guardian GUI base path.");
  return `${context.protocol}//${context.hostname}:${port}${context.guardianBasePath}${path.slice(1)}`;
}
