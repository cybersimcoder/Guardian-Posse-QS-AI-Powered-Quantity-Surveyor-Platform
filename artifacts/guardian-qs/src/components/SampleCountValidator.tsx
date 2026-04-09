/**
 * SampleCountValidator — Live MARSSIM minimum sample count validation
 *
 * Fetches live survey units from the API and checks each unit against
 * MARSSIM NUREG-1575 minimum sample count requirements.
 *
 * Class 1: min 7 samples (WRS test)
 * Class 2: min 5 samples (Sign test)
 * Class 3: min 4 samples (Sign test)
 *
 * Shows a coloured status banner per survey for quick compliance overview.
 */

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, AlertTriangle, Clock, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

// MARSSIM NUREG-1575 minimum sample counts
const MIN_SAMPLES: Record<string, number> = {
  class_1: 7,
  class_2: 5,
  class_3: 4,
};

interface SurveyUnit {
  id: number; unitName: string; classification: string;
  unitType: string; status: string; location: string | null;
  minSampleCount: number; actualSampleCount: number; areaM2: number | null;
}

interface Survey {
  id: number; surveyName: string; status: string; totalSurveyUnits: number;
}

interface Props {
  projectId: number;
}

export default function SampleCountValidator({ projectId }: Props) {
  const { data: surveys = [], isLoading: surveysLoading } = useQuery<Survey[]>({
    queryKey: [`${API_BASE}/api/projects/${projectId}/marssim/surveys`],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/marssim/surveys`, { headers: apiHeaders() }).then(r => r.json()),
    staleTime: 30000,
    enabled: projectId > 0,
  });

  // Fetch units for the first active survey
  const activeSurveyId = surveys.find(s => s.status !== "completed")?.id ?? surveys[0]?.id;

  const { data: units = [], isLoading: unitsLoading } = useQuery<SurveyUnit[]>({
    queryKey: [`${API_BASE}/api/marssim/surveys/${activeSurveyId}/units`],
    queryFn: () => fetch(`${API_BASE}/api/marssim/surveys/${activeSurveyId}/units`, { headers: apiHeaders() }).then(r => r.json()),
    staleTime: 30000,
    enabled: !!activeSurveyId,
  });

  if (surveysLoading || unitsLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span className="text-xs">Checking sample counts…</span>
      </div>
    );
  }

  if (!units.length) {
    return (
      <div className="text-xs text-muted-foreground py-2">
        No live survey units yet — create units in the MARSSIM survey to track sample counts.
      </div>
    );
  }

  const enriched = units.map(u => {
    const marssimMin = MIN_SAMPLES[u.classification] ?? u.minSampleCount;
    const effective = Math.max(marssimMin, u.minSampleCount);
    const pct = Math.min((u.actualSampleCount / effective) * 100, 100);
    const met = u.actualSampleCount >= effective;
    return { ...u, effective, pct, met };
  });

  const passCount = enriched.filter(u => u.met).length;
  const failCount = enriched.length - passCount;

  return (
    <div className="space-y-3">
      {/* Header summary */}
      <div className="flex items-center gap-3 flex-wrap text-xs">
        <div className={`flex items-center gap-1 px-2 py-1 rounded-full ${failCount === 0 ? "bg-primary/10 text-primary border border-primary/20" : "bg-orange-400/10 text-orange-400 border border-orange-400/20"}`}>
          {failCount === 0
            ? <><CheckCircle2 className="w-3 h-3" /> All units met</>
            : <><AlertTriangle className="w-3 h-3" /> {failCount} unit{failCount > 1 ? "s" : ""} below minimum</>}
        </div>
        <span className="text-muted-foreground/60 font-mono">{passCount}/{enriched.length} units ready</span>
      </div>

      {/* Unit list */}
      <div className="space-y-2 max-h-72 overflow-y-auto">
        {enriched.map(u => (
          <div key={u.id} className={`rounded-xl border p-3 ${u.met ? "border-border/40 bg-card/40" : "border-orange-400/25 bg-orange-400/5"}`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                {u.met
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  : <Clock className="w-3.5 h-3.5 text-orange-400 shrink-0" />}
                <p className="text-xs font-medium truncate">{u.unitName}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-mono font-bold ${u.met ? "text-primary" : "text-orange-400"}`}>
                  {u.actualSampleCount}/{u.effective}
                </span>
                <span className="text-[10px] text-muted-foreground/60 font-mono uppercase">
                  {u.classification.replace("_", " ")}
                </span>
              </div>
            </div>
            <Progress value={u.pct} className={`h-1.5 ${u.met ? "[&>div]:bg-primary" : "[&>div]:bg-orange-400"}`} />
            {!u.met && (
              <p className="text-[10px] text-orange-400 mt-1">
                Needs {u.effective - u.actualSampleCount} more reading{u.effective - u.actualSampleCount > 1 ? "s" : ""} · NUREG-1575 §{u.classification === "class_1" ? "8.4" : "8.5"} (WRS/Sign test minimum)
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
