import { useState } from "react";
import { Activity, Bell, Radio } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import DefenseLiveSignals from "./DefenseLiveSignals";
import DefenseTelemetry from "./DefenseTelemetry";

const SOURCES = [
  { id: "fleet", title: "Fleet telemetry", label: "View signed Pi receipts", scope: "Owner-scoped signed receipts · presence, not prevention.", icon: Activity },
  { id: "alerts", title: "Receipt alerts", label: "View receipt alerts", scope: "Owner-scoped freshness and continuity alerts · not attack detections.", icon: Bell },
  { id: "relay", title: "Relay transport", label: "View relay status", scope: "Shared transport status · not an owner-scoped acknowledgement.", icon: Radio },
] as const;

export default function DefenseTelemetryModals() {
  const [active, setActive] = useState<string | null>(null);
  return <section className="dc-telemetry-actions" aria-label="Open telemetry">
    {SOURCES.map(source => <Dialog key={source.id} open={active === source.id} onOpenChange={open => setActive(open ? source.id : null)}>
      <DialogTrigger asChild>
        <button type="button" className="dc-button dc-button-secondary" data-testid={`button-telemetry-${source.id}`}>
          <source.icon size={17} aria-hidden="true" /> {source.label}
        </button>
      </DialogTrigger>
      <DialogContent className="dc-telemetry-modal" data-testid={`modal-telemetry-${source.id}`}>
        <DialogTitle>{source.title}</DialogTitle>
        <DialogDescription className="dc-modal-scope">{source.scope}</DialogDescription>
        {source.id === "fleet" ? <DefenseLiveSignals compact /> : <DefenseTelemetry view={source.id} />}
      </DialogContent>
    </Dialog>)}
  </section>;
}
