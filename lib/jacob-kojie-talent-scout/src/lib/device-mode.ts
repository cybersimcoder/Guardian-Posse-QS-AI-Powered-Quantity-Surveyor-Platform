import { isLocalOperatorAccessEnabled } from "@workspace/api-client-react";

/** Explicit login-free Hub computer mode (build flags + loopback host). */
export const deviceOperator = isLocalOperatorAccessEnabled();
