import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Pin, PinOff, Check, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useActiveProject, humanizeCalcSlug } from "@/lib/active-project";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/authContext";

interface PinRow {
  id: number;
  projectId: number;
  calcPath: string;
  label: string | null;
}

// Floating pin button shown only when:
//   - URL is under /calc/*
//   - user has visited a project recently (active project set)
// Lets the user pin/unpin the current calculator to their active project with
// one click. The active-project model means we don't force a project picker
// every time — visiting /projects/:id sets the active project automatically.
export function CalcPinButton() {
  const [location] = useLocation();
  const active = useActiveProject();
  const { toast } = useToast();
  const qc = useQueryClient();
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";
  const owner = `${auth.authSource}:${auth.userId}:${auth.apiSessionEpoch ?? 0}`;

  // Only show on calc routes
  const isCalcRoute = location.startsWith("/calc/");
  const calcPath = isCalcRoute ? location.replace(/^\/calc/, "") : null;

  const { data: pins, isSuccess } = useQuery<PinRow[]>({
    queryKey: ["calc-pins", active?.id, owner],
    enabled: isCalcRoute && !!active?.id && ready,
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${active!.id}/calc-pins`, {
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("failed");
      return r.json();
    },
  });

  const isPinned = !!pins?.find((p) => p.calcPath === calcPath);

  const pinMutation = useMutation({
    mutationFn: async (action: "pin" | "unpin") => {
      if (!active || !calcPath || !ready) throw new Error("current project session required");
      if (action === "pin") {
        const r = await fetch(`${getApiBase()}/api/projects/${active.id}/calc-pins`, {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({ calcPath, label: humanizeCalcSlug(calcPath) }),
        });
        if (!r.ok) throw new Error("pin failed");
      } else {
        const r = await fetch(
          `${getApiBase()}/api/projects/${active.id}/calc-pins?calcPath=${encodeURIComponent(calcPath)}`,
          { method: "DELETE", headers: apiHeaders() },
        );
        if (!r.ok) throw new Error("unpin failed");
      }
    },
    onSuccess: (_d, action) => {
      qc.invalidateQueries({ queryKey: ["calc-pins", active?.id] });
      toast({
        title: action === "pin" ? "Pinned to project" : "Unpinned",
        description: active?.name,
      });
    },
    onError: () => {
      toast({ title: "Could not update pin", variant: "destructive" });
    },
  });

  // Transient "just pinned" check animation
  const [justActed, setJustActed] = useState(false);
  useEffect(() => {
    if (pinMutation.isSuccess) {
      setJustActed(true);
      const t = setTimeout(() => setJustActed(false), 1400);
      return () => clearTimeout(t);
    }
  }, [pinMutation.isSuccess]);

  if (!isCalcRoute) return null;
  if (!active || !ready || !isSuccess) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
      <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-card/95 backdrop-blur border border-border shadow-lg text-xs">
        <span className="text-muted-foreground">Active project:</span>
        <span className="font-semibold text-foreground truncate max-w-[160px]">{active.name}</span>
      </div>
      <button
        type="button"
        onClick={() => pinMutation.mutate(isPinned ? "unpin" : "pin")}
        disabled={pinMutation.isPending}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border shadow-lg backdrop-blur transition-all
          ${isPinned
            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
            : "bg-card/95 border-border text-foreground hover:border-emerald-500/40 hover:text-emerald-300"}
          disabled:opacity-60 disabled:cursor-not-allowed`}
        aria-label={isPinned ? "Unpin from active project" : "Pin to active project"}
        title={isPinned ? `Unpin from ${active.name}` : `Pin to ${active.name}`}
      >
        {pinMutation.isPending
          ? <Loader2 className="w-4 h-4 animate-spin" />
          : justActed
          ? <Check className="w-4 h-4" />
          : isPinned
          ? <PinOff className="w-4 h-4" />
          : <Pin className="w-4 h-4" />}
        <span className="text-sm font-medium">
          {isPinned ? "Pinned" : "Pin to project"}
        </span>
      </button>
    </div>
  );
}
