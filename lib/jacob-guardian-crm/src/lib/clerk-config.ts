import { publishableKeyFromHost } from "@clerk/react/internal";

/** Match the main platform's managed multi-domain and preview boundaries. */
export function crmClerkConfig({
  hostname, configuredKey, configuredProxy, development, localOperator,
}: {
  hostname: string;
  configuredKey?: string;
  configuredProxy?: string;
  development: boolean;
  localOperator: boolean;
}) {
  if (localOperator || !configuredKey) return { publishableKey: undefined, proxyUrl: undefined };
  return {
    publishableKey: development ? configuredKey : publishableKeyFromHost(hostname, configuredKey),
    // The API proxy intentionally no-ops in development.
    proxyUrl: development ? undefined : configuredProxy,
  };
}
