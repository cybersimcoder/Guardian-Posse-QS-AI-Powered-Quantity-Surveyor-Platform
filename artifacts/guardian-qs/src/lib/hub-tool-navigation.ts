import { HUB_TOOL_CATEGORIES } from "@workspace/kojie-tools/navigation";
import { ShieldCheck, Zap } from "lucide-react";

type ToolEntry = { header?: string; label?: string; path?: string; href?: string };

/** Navigation ownership moves to the Hub; existing tool implementations and
 * URLs stay in their artifact. Do not assume every newer page has a /calc mirror. */
export const HUB_TOOL_MENUS = HUB_TOOL_CATEGORIES.map(category => {
  const groups: { label: string; items: {
    name: string; path: string; icon: typeof ShieldCheck; external?: boolean;
  }[] }[] = [];
  let group = { label: category.fullLabel ?? category.label, items: [] } as typeof groups[number];
  for (const tool of category.tools as ToolEntry[]) {
    if (tool.header) {
      if (group.items.length) groups.push(group);
      group = { label: tool.header, items: [] };
    } else if (tool.label && tool.path) {
      const hubOwned = ["/pentest-pi", "/pentest-hub", "/pi-enclave", "/pi-calculator-bridge", "/pcap-analyzer"];
      const destination = hubOwned.includes(tool.path) ? tool.path : tool.href ?? `/kojie-tools${tool.path}`;
      group.items.push({
        name: tool.label, path: destination,
        icon: category.key === "cybersecurity" ? ShieldCheck : Zap,
        // Preserve explicit Hub/partner destinations and cross-artifact mounts.
        external: !hubOwned.includes(tool.path),
      });
    }
  }
  if (group.items.length) groups.push(group);
  return {
    key: category.key,
    label: category.key === "cybersecurity" ? "Cybersecurity" : "Laser & Photonics",
    icon: category.key === "cybersecurity" ? ShieldCheck : Zap,
    twoCol: true,
    groups,
  };
});
