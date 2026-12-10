import type { ReactNode } from "react";
import { useJacobHost } from "./context";

/** Keep existing domain controls available without another permanent app bar. */
export function JacobToolNavigation({ label, children }: { label: string; children: ReactNode }) {
  const hosted = useJacobHost();
  if (!hosted) return <>{children}</>;
  return <details className="jws-tool-controls" data-testid="jacob-domain-controls">
    <summary data-testid="summary-jacob-domain-controls">{label} controls</summary>
    <div className="jws-tool-controls__body">{children}</div>
  </details>;
}
