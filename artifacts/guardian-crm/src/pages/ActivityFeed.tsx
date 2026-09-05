import { useListCrmActivities } from "@workspace/api-client-react";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { GovRndCoSig } from "@/components/ui/GovRndCoSig";
import { Card, CardContent } from "@/components/ui/card";
import { ActivityIcon, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function ActivityFeed() {
  const { data: activities, isLoading } = useListCrmActivities({ limit: 100 });

  return (
    <div className="space-y-6 h-full flex flex-col max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Global Signal Feed</h1>
          <p className="text-sm text-muted-foreground font-mono">ALL SECURE COMMUNIQUES AND EVENTS</p>
        </div>
        <Button className="font-mono rounded-none w-full sm:w-auto h-11 sm:h-9">
          EMIT SIGNAL
        </Button>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="SEARCH SIGNALS..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary h-11 sm:h-9"
        />
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="p-12 text-center font-mono text-primary animate-pulse">INTERCEPTING SIGNALS...</div>
        ) : activities?.length === 0 ? (
          <div className="p-12 text-center font-mono text-muted-foreground border border-dashed border-border/50">
            NO SIGNALS DETECTED IN SECTOR
          </div>
        ) : (
          <div className="space-y-4">
            {activities?.map((activity) => (
              <Card key={activity.id} className="bg-card/50 border-border/50 rounded-none hover:border-primary/30 transition-colors">
                <CardContent className="p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row gap-4 sm:items-start justify-between">
                    <div className="flex gap-4 items-start">
                      <div className="w-10 h-10 rounded-none bg-sidebar border border-border flex items-center justify-center flex-shrink-0 mt-1">
                        <ActivityIcon className="w-4 h-4 text-primary" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono px-1.5 py-0.5 bg-muted text-muted-foreground uppercase border border-border/50">
                            {activity.type}
                          </span>
                          <h4 className="font-medium text-base">{activity.subject}</h4>
                        </div>
                        
                        {activity.body && (
                          <p className="text-sm text-muted-foreground">
                            {activity.body}
                          </p>
                        )}
                        
                        {activity.outcome && (
                          <div className="text-xs font-mono text-primary mt-1 border-l border-primary/50 pl-2">
                            {activity.outcome}
                          </div>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex flex-col items-end gap-3 sm:min-w-[200px] border-t sm:border-t-0 sm:border-l border-border/50 pt-3 sm:pt-0 sm:pl-4">
                      <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                        {new Date(activity.createdAt).toLocaleString()}
                      </span>
                      <CrtaReceipt hash={activity.crtaReceiptHash} className="justify-end w-full" />
                      <GovRndCoSig signature={activity.govRndCoSig} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
