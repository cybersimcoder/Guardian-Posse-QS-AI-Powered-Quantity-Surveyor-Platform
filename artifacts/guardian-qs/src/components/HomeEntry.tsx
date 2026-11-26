import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Redirect } from "wouter";

type Props = { children: ReactNode; hostedSession?: boolean };

function HostedHomeSession({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  // SDK loading is not a reason to hide the public page or grant app access.
  // /kojie retains its own session/subscription/authorization checks.
  return isLoaded && isSignedIn ? <Redirect to="/kojie" /> : <>{children}</>;
}

export function HomeEntry({ children, hostedSession = false }: Props) {
  // The offline/local app and Clerk error fallback have no Clerk provider.
  return hostedSession
    ? <HostedHomeSession>{children}</HostedHomeSession>
    : <>{children}</>;
}
