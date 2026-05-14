import { AppLayout } from "@/components/layout/AppLayout";
import { Brain, ThumbsUp, ThumbsDown } from "lucide-react";

export default function Feedback() {
  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Learning</h1>
        <p className="text-muted-foreground mt-1">
          The plan: as you accept and reject candidates, the agent's next batch is re-ranked from your feedback.
          Nothing is being learned yet — there is no agent running to learn from.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
              <Brain className="w-5 h-5 violet-text" />
              Active prompt
            </h3>
            <div className="bg-background rounded-md p-4 font-mono text-sm text-muted-foreground whitespace-pre-wrap border border-border">
              {`// No prompt is active.\n// The active prompt and its weights will be shown here once the agent loop ships.`}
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
            <h3 className="text-lg font-display font-bold mb-2">No feedback yet</h3>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">
              Feedback capture is not wired. Once candidates are surfaced, your accept/reject choices will appear here
              alongside the weight changes they triggered.
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="font-medium mb-2">What this page will do</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              Show the prompt the agent is using right now, the weights it has learned from your feedback, and a
              running log of every accept/reject decision so the reasoning is auditable.
            </p>
            <ul className="text-sm space-y-3 text-muted-foreground">
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Show the live prompt and its current weights
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Re-rank the next batch from your accept/reject signals
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                Log every weight change with the action that caused it
              </li>
            </ul>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mt-4">
              Scaffold · ranking model in design
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
