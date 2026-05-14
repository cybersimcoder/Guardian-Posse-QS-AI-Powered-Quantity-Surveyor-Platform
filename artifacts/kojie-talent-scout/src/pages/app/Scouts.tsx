import { AppLayout } from "@/components/layout/AppLayout";
import { Search } from "lucide-react";

export default function Scouts() {
  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Scouts</h1>
        <p className="text-muted-foreground mt-1">
          A scout will be a saved sourcing brief — role, must-haves, deal-breakers — that the agent searches against.
        </p>
      </div>

      <div className="flex flex-col items-center justify-center py-24 text-center border border-border border-dashed rounded-xl bg-card/30">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-6">
          <Search className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-display font-bold mb-2">No scouts yet</h3>
        <p className="text-muted-foreground max-w-md mx-auto mb-2">
          Scout creation is not wired yet — it depends on the agent loop, which is the next backend milestone.
        </p>
        <p className="text-xs text-muted-foreground/70 font-mono uppercase tracking-widest mt-4">
          Scaffold · awaiting agent loop
        </p>
      </div>
    </AppLayout>
  );
}
