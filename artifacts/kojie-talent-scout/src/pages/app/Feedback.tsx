import { AppLayout } from "@/components/layout/AppLayout";
import { Brain, ThumbsUp, ThumbsDown } from "lucide-react";

export default function Feedback() {
  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Learning & Feedback</h1>
        <p className="text-muted-foreground mt-1">Tune the agent's sourcing weights for your organization.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
              <Brain className="w-5 h-5 violet-text" />
              Current Prompt Weights
            </h3>
            <div className="bg-background rounded-md p-4 font-mono text-sm text-muted-foreground whitespace-pre-wrap border border-border">
              // The agent's prompt has not been initialized.
              // Once candidates are sourced, your accept/reject feedback
              // will dynamically adjust targeting criteria here.
            </div>
          </div>

          <div className="flex flex-col items-center justify-center py-16 text-center border border-border border-dashed rounded-xl bg-card/30">
            <div className="flex gap-4 mb-6">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <ThumbsUp className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <ThumbsDown className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
            <h3 className="text-lg font-display font-bold mb-2">No candidates evaluated</h3>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">
              As you review surfaced candidates, the agent will analyze your preferences and update its sourcing parameters automatically.
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="font-medium mb-2">How it works</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              The scout doesn't use a static query. It uses reinforcement learning to build a multi-dimensional profile of what a "good" candidate looks like to your team.
            </p>
            <ul className="text-sm space-y-3 text-muted-foreground">
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Evaluates past roles and tenure length
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Analyzes specific technical keywords
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Learns company-tier preferences
              </li>
            </ul>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
