import { createContext } from "react";

// True only for AppInner mounted beneath this application's ClerkProvider.
// Public and local-operator trees must not invoke hosted account hooks.
export const HostedAccountContext = createContext(false);
