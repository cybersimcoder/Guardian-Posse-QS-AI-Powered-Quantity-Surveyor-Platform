import { useEffect, useState, type AnchorHTMLAttributes } from "react";
import { QS_ORIGIN_EVENT } from "@workspace/brand-tokens/hub-navigation";
import { LOCAL_HUB_MODE } from "@/lib/api";
import { normalizeQsHubOrigin } from "@/lib/piOperationsLinks";

function readOrigin() {
  try { return normalizeQsHubOrigin(localStorage.getItem("gp.grid.qs-hub-origin") ?? ""); }
  catch { return null; }
}

/** Navigation preferences are not credentials, an identity assertion or execution authority. */
export function GridSiblingLink({
  href, localHubMode = LOCAL_HUB_MODE, showAddressHint = true, children, ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; localHubMode?: boolean; showAddressHint?: boolean }) {
  const [origin, setOrigin] = useState(readOrigin);
  useEffect(() => {
    const update = () => setOrigin(readOrigin());
    window.addEventListener(QS_ORIGIN_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(QS_ORIGIN_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  const needsAddress = localHubMode && !origin;
  const target = !localHubMode ? href
    : origin ? `${origin}${href}`
    : `${import.meta.env.BASE_URL}installer-pi#pi-operations`;
  return <a {...props} href={target} title={needsAddress ? "Configure the QS Hub address before opening this workspace" : props.title}
    data-qs-handoff={needsAddress ? "address-required" : undefined}>
    {children}
    {needsAddress && showAddressHint && <span className="block text-[0.72rem] text-muted-foreground">Set QS address first</span>}
  </a>;
}
