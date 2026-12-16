// Preserve the SDK's REAL hooks and gates. Only reuse a provider that the host
// actually mounted; the presentation host context is never an authorization.
import { ClerkProvider as StandaloneClerkProvider } from "@clerk/react";
import { useSharedJacobClerk, useSharedJacobClerkKey } from "@workspace/jacob-shell/context";
import type { ComponentProps } from "react";
export * from "@clerk/react";
export function ClerkProvider(props: ComponentProps<typeof StandaloneClerkProvider>) {
  const provided = useSharedJacobClerk();
  const hostKey = useSharedJacobClerkKey();
  if (provided) {
    if (!hostKey || props.publishableKey !== hostKey) {
      throw new Error("This tool's sign-in authority has not been admitted to this Jacob application.");
    }
    return <>{props.children}</>;
  }
  return <StandaloneClerkProvider {...props} />;
}
