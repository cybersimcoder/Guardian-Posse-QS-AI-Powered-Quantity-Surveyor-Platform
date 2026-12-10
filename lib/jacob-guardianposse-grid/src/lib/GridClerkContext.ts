import { createContext } from "react";

/**
 * Provider availability, not an identity or permission grant.
 * Only the actual hosted ClerkProvider branch sets this true. Local/public
 * rendering must not call Clerk hooks or invent a hosted session.
 */
export const GridClerkContext = createContext(false);
