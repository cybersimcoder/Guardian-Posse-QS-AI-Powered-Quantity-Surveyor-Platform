import { AppLayout } from "@/components/layout/AppLayout";
import { Inbox as InboxIcon } from "lucide-react";

export default function Inbox() {
  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Inbox</h1>
        <p className="text-muted-foreground mt-1">
          Once outreach ships, candidate replies and the drafts you approved will live here.
        </p>
      </div>

      <div className="flex flex-col items-center justify-center py-24 text-center border border-border border-dashed rounded-xl bg-card/30">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-6">
          <InboxIcon className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-display font-bold mb-2">Inbox empty</h3>
        <p className="text-muted-foreground max-w-md mx-auto mb-2">
          The inbox is a placeholder — no mail account is connected and no drafts have been generated yet.
        </p>
        <p className="text-xs text-muted-foreground/70 font-mono uppercase tracking-widest mt-4">
          Scaffold · awaiting outreach module
        </p>
      </div>
    </AppLayout>
  );
}
