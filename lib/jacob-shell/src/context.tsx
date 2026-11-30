import { createContext, useContext, type ReactNode } from "react";

// Presentation context only. This never supplies identity, entitlement,
// project ownership, a device credential, or permission to execute an action.
const JacobHostContext = createContext(false);
const SharedClerkContext = createContext(false);
const SharedClerkKeyContext = createContext<string | null>(null);
const ModuleIdentityContext = createContext<string | null>(null);
export const useJacobHost = () => useContext(JacobHostContext);
export const useSharedJacobClerk = () => useContext(SharedClerkContext);
export const useSharedJacobClerkKey = () => useContext(SharedClerkKeyContext);
export const useJacobModuleIdentity = () => useContext(ModuleIdentityContext);
export function JacobHostProvider({ children, clerkProvided = false, clerkPublishableKey = null, identityKey = null }: { children: ReactNode; clerkProvided?: boolean; clerkPublishableKey?: string | null; identityKey?: string | null }) {
  return <JacobHostContext.Provider value={true}><SharedClerkContext.Provider value={clerkProvided}><SharedClerkKeyContext.Provider value={clerkPublishableKey}><ModuleIdentityContext.Provider value={identityKey}>{children}</ModuleIdentityContext.Provider></SharedClerkKeyContext.Provider></SharedClerkContext.Provider></JacobHostContext.Provider>;
}
