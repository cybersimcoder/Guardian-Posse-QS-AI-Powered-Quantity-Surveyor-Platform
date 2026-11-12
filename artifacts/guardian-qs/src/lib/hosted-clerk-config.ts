type Input = {
  local: boolean;
  key?: string;
  transport?: string;
  proxyUrl?: string;
  development: boolean;
};
type Configuration = { publishableKey?: string; proxyUrl?: string; error: string | null };

/** Direct transport is opt-in and never rewrites an instance key for a preview host. */
export function resolveHostedClerkConfig(
  input: Input, deriveManagedKey: (key: string) => string,
): Configuration {
  if (input.local) return { error: null };
  const transport = input.transport?.trim() || "managed";
  if (!["managed", "direct"].includes(transport)) {
    return { error: "Invalid hosted authentication transport. Select managed or direct." };
  }
  if (!input.key?.trim()) return { error: "Hosted authentication configuration is missing." };
  if (transport === "direct") {
    if (input.proxyUrl?.trim()) {
      return { error: "Direct hosted authentication cannot use a configured Clerk proxy." };
    }
    return { publishableKey: input.key, error: null };
  }
  try {
    return {
      publishableKey: deriveManagedKey(input.key),
      proxyUrl: input.development ? undefined : input.proxyUrl,
      error: null,
    };
  } catch {
    return { error: "Managed hosted authentication configuration could not be resolved." };
  }
}
