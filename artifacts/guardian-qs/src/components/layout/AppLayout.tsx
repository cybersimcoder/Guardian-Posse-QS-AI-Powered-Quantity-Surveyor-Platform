import { Sidebar } from "./Sidebar";
import { useRoute } from "wouter";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [isProjectRoute, params] = useRoute("/projects/:id/*?");
  const projectId = isProjectRoute ? params.id : undefined;

  return (
    <div className="flex min-h-screen bg-background text-foreground font-sans selection:bg-primary/30 selection:text-primary">
      <Sidebar projectId={projectId} />
      <main className="flex-1 overflow-hidden relative">
        {/* Subtle background glow effect */}
        <div className="absolute top-0 left-1/4 w-1/2 h-96 bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10" />
        <div className="h-full overflow-y-auto p-4 md:p-8">
          {children}
        </div>
      </main>
      <VoiceChatWidget />
    </div>
  );
}
