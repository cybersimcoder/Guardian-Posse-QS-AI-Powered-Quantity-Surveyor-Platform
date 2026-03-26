import { createContext, useContext } from "react";

interface AuthContextValue {
  userEmail: string;
  signOut: () => void;
  openBillingPortal?: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  userEmail: "",
  signOut: () => {},
  openBillingPortal: undefined,
});

export function useAuth() {
  return useContext(AuthContext);
}
