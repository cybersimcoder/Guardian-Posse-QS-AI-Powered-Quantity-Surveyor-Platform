import { PROJECT_PATH } from "@workspace/brand-tokens/brand-baseline";
import { LOCAL_HUB_MODE } from "@/lib/api";

/** Native QS may live on another host/port. Use the configured sibling bridge
 * rather than guessing an address or navigating to Grid's nonexistent dashboard. */
export function ProjectIntakeLink({ localHubMode = LOCAL_HUB_MODE }: { localHubMode?: boolean }) {
  return <a
    href={localHubMode ? "#pi-operations" : PROJECT_PATH[0].href}
    className="gp-btn-nuclear"
    data-testid="link-grid-start-project"
  >{localHubMode ? "Connect your project workspace" : "Start with a project"}</a>;
}
