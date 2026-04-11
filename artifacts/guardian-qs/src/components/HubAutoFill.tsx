/**
 * HubAutoFill
 *
 * Reusable banner that appears at the top of any document builder when
 * Project Data Hub data is available. Clicking "Auto-fill" calls onApply()
 * with the typed hub object so the document page can merge in matching fields.
 *
 * Usage:
 *   <HubAutoFill onApply={(hub) => setForm(f => ({ ...f, facilityName: hub.facilityName, ... }))} />
 */

import { Zap, Database, CheckCircle2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useProjectHub, type ProjectHub } from "@/hooks/useProjectHub";
import { useLocation } from "wouter";

interface HubAutoFillProps {
  onApply: (hub: ProjectHub) => void;
  fields?: string[];
  projectId?: number | null;
  appliedCount?: number;
}

export function HubAutoFill({ onApply, fields, projectId, appliedCount }: HubAutoFillProps) {
  const { hub, hasData, isLoading } = useProjectHub(projectId);
  const [, navigate] = useLocation();

  if (isLoading) return null;

  if (!hasData) {
    return (
      <div className="flex items-center gap-2 p-2.5 bg-slate-800/60 border border-slate-700 rounded-lg text-xs text-slate-500">
        <Database className="h-3.5 w-3.5 shrink-0" />
        <span>Set up the <strong className="text-slate-400">Project Data Hub</strong> to auto-fill common fields across all documents.</span>
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-slate-400 h-6 px-2 ml-auto shrink-0"
          onClick={() => navigate("/project-data-hub")}
        >
          Open Hub <ExternalLink className="h-3 w-3 ml-1" />
        </Button>
      </div>
    );
  }

  const preview = [
    hub.facilityName && `${hub.facilityName}`,
    hub.licenseNumber && `License ${hub.licenseNumber}`,
    hub.isotopes.length > 0 && `${hub.isotopes.slice(0, 3).join(", ")}${hub.isotopes.length > 3 ? ` +${hub.isotopes.length - 3}` : ""}`,
  ].filter(Boolean).slice(0, 3);

  return (
    <div className="flex items-center gap-3 p-3 bg-orange-950/30 border border-orange-800/50 rounded-lg">
      <Zap className="h-4 w-4 text-orange-400 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-orange-300">Project Hub data available</span>
          {fields && fields.length > 0 && (
            <span className="text-xs text-slate-400">
              → {fields.join(", ")}
            </span>
          )}
        </div>
        {preview.length > 0 && (
          <div className="flex gap-1 flex-wrap mt-1">
            {preview.map((p, i) => (
              <Badge key={i} variant="outline" className="text-xs border-orange-800/50 text-orange-300/70 py-0">{p}</Badge>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {appliedCount != null && appliedCount > 0 && (
          <span className="text-xs text-green-400 flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> {appliedCount} filled
          </span>
        )}
        <Button
          size="sm"
          onClick={() => onApply(hub)}
          className="bg-orange-600 hover:bg-orange-700 text-white text-xs h-7 px-3"
        >
          <Zap className="h-3 w-3 mr-1" /> Auto-fill
        </Button>
      </div>
    </div>
  );
}
