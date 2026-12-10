import { useQuery } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { RecruitingKpiPanel } from "@/components/RecruitingKpiPanel";
import { fetchIntegrationsStatus } from "@/lib/api";
import { CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

function SourceCard({ 
  title, 
  description, 
  configured 
}: { 
  title: string; 
  description: string; 
  configured: boolean;
}) {
  return (
    <div className="glass-panel p-6 rounded-xl border border-border flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-bold text-lg">{title}</h3>
          {configured ? (
            <div className="flex items-center gap-1.5 text-xs font-mono text-teal-400 bg-teal-400/10 px-2.5 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Connected</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Not Configured</span>
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
          {description}
        </p>
      </div>
      
      {!configured && (
        <Button variant="outline" size="sm" className="w-full text-xs" asChild>
          <a href="#" className="flex items-center justify-center gap-2">
            Configure Secret <ExternalLink className="w-3 h-3" />
          </a>
        </Button>
      )}
    </div>
  );
}

export default function Sources() {
  const { data, isLoading } = useQuery({
    queryKey: ["integrationsStatus"],
    queryFn: fetchIntegrationsStatus,
  });

  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Data Sources</h1>
        <p className="text-muted-foreground mt-1">Manage connections to external recruiting and email platforms.</p>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 rounded-xl bg-card/50 border border-border animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          <SourceCard 
            title="Apollo.io" 
            description="Primary data source for identifying and extracting candidate profiles and contact information."
            configured={!!data?.apollo?.configured}
          />
          <SourceCard 
            title="Hunter.io" 
            description="Fallback enrichment service for resolving professional email addresses."
            configured={!!data?.hunter?.configured}
          />
          <SourceCard 
            title="Resend" 
            description="Transactional email delivery for personalized first-touch outreach."
            configured={!!data?.resend?.configured}
          />
          <SourceCard 
            title="Greenhouse" 
            description="ATS sync. Requires a per-workspace Greenhouse Harvest API token — not yet wired."
            configured={false}
          />
          <SourceCard 
            title="Lever" 
            description="ATS sync. Requires a per-workspace Lever API key — not yet wired."
            configured={false}
          />
        </div>
      )}
      <RecruitingKpiPanel />
    </AppLayout>
  );
}
