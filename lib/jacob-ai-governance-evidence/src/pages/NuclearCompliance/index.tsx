import { useState } from 'react';
import { useSearch } from 'wouter';
import { ShieldAlert } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FrameworksView } from './FrameworksView';
import { PilotSystemsView } from './PilotSystemsView';
import { BrokerSourcesView } from './BrokerSourcesView';

export default function NuclearCompliance() {
  const search = useSearch();
  const [activeTab, setActiveTab] = useState(() =>
    new URLSearchParams(search).get('tab') === 'pilots' ? 'pilots' : 'frameworks');
  
  return (
    <div className="min-h-[100dvh] bg-background pt-20 px-4 pb-12">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
              <ShieldAlert className="w-8 h-8 text-primary" />
              Nuclear Compliance Foundation
            </h1>
            <p className="text-muted-foreground mt-2 max-w-2xl">
              Canonical evidence system of record. Manages framework depth, pilot-system scope, requirement applicability, 
              implementation ownership, and deterministic exports. Does not imply certification.
            </p>
          </div>
        </header>
        <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
          To enter a POA&amp;M manually: choose Pilot Systems, select an authorized project and pilot,
          then use Add POA&amp;M on the applicable requirement. Enter the remediation plan, owner and due date.
          Evidence submission and independent acceptance remain separate.
        </p>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 max-w-2xl">
            <TabsTrigger value="frameworks">Frameworks & Catalog</TabsTrigger>
            <TabsTrigger value="pilots">Pilot Systems</TabsTrigger>
            <TabsTrigger value="broker">Evidence Broker</TabsTrigger>
          </TabsList>
          
          <div className="mt-6 border border-border/50 bg-card rounded-xl shadow-xl overflow-hidden min-h-[500px]">
            <TabsContent value="frameworks" className="m-0 border-none p-0 outline-none">
              <FrameworksView />
            </TabsContent>
            
            <TabsContent value="pilots" className="m-0 border-none p-0 outline-none">
              <PilotSystemsView />
            </TabsContent>
            
            <TabsContent value="broker" className="m-0 border-none p-0 outline-none">
              <BrokerSourcesView />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}
