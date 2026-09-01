import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { INITIAL_AUTOMATIONS } from '@/lib/data';
import { Shield, Workflow } from 'lucide-react';
import * as React from 'react';

export default function AutomationsPage() {
  const { config, isLoaded, toggleAutomation, setAutomationMode } = useWorkspaceStore();

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Automation Capabilities</h1>
        <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
          Configure governed execution pathways. Automations run within the workspace isolation boundary 
          and are subject to Sovereign Control Gates and cryptographic evidence logging.
        </p>
      </div>

      <div className="space-y-4">
        {INITIAL_AUTOMATIONS.map(auto => {
          const isEnabled = config.enabledAutomationIds.includes(auto.id);
          const currentMode = config.automationModes[auto.id] || auto.mode;
          
          return (
            <Card key={auto.id} className={`transition-all duration-300 border-l-4 ${isEnabled ? 'border-l-primary' : 'border-l-transparent'} shadow-sm`}>
              <div className="flex flex-col lg:flex-row items-start lg:items-center p-4 sm:p-6 gap-4 sm:gap-6">
                
                <div className="flex-1 min-w-0 w-full">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-base sm:text-lg truncate">{auto.name}</h3>
                    {currentMode === 'dry-run' && (
                      <Badge variant="warning" className="text-[10px] ml-2">DRY RUN</Badge>
                    )}
                    {currentMode === 'planned' && (
                      <Badge variant="outline" className="text-[10px] ml-2">PLANNED</Badge>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-sm">
                    <div className="flex items-center gap-1.5 text-muted-foreground bg-muted/50 px-2 py-1 rounded font-mono text-xs">
                      <Workflow className="w-3.5 h-3.5" />
                      {auto.source}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-1.5 font-mono text-xs">
                      <span className="opacity-50">Trigger:</span> {auto.trigger}
                    </div>
                    <div className="text-primary font-medium flex items-center gap-1.5 font-mono text-xs">
                      <span className="opacity-50 text-muted-foreground">Action:</span> {auto.outcome}
                    </div>
                  </div>
                  
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground bg-amber-500/5 text-amber-700 dark:text-amber-400/80 px-3 py-1.5 rounded-sm inline-flex">
                    <Shield className="w-3.5 h-3.5" />
                    Guardrail: {auto.guardrail}
                  </div>
                </div>

                <div className="flex flex-row items-center gap-4 w-full lg:w-auto shrink-0 justify-between lg:justify-end border-t lg:border-t-0 pt-4 lg:pt-0">
                  
                  <div className="flex items-center gap-2 sm:gap-3">
                    <label className="hidden sm:block text-xs font-mono uppercase text-muted-foreground font-semibold">Mode</label>
                    <select 
                      className="text-sm bg-background border rounded px-2 py-1 focus:ring-1 focus:ring-primary outline-none min-w-[90px] sm:min-w-[110px]"
                      value={currentMode}
                      onChange={(e) => setAutomationMode(auto.id, e.target.value as any)}
                      disabled={!isEnabled}
                      data-testid={`select-mode-${auto.id}`}
                    >
                      <option value="available">Active</option>
                      <option value="dry-run">Dry Run</option>
                      <option value="planned">Planned</option>
                    </select>
                  </div>
                  
                  <div className="flex items-center gap-3 border-l pl-4 border-border/50">
                    <Label htmlFor={`switch-${auto.id}`} className="sr-only">Enable automation</Label>
                    <Switch 
                      id={`switch-${auto.id}`}
                      checked={isEnabled}
                      onCheckedChange={(c) => toggleAutomation(auto.id, c)}
                      data-testid={`toggle-automation-${auto.id}`}
                    />
                  </div>
                  
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// Inline Label for convenience in this file
const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    <label ref={ref} className={`text-sm font-medium leading-none ${className || ''}`} {...props} />
  )
)
Label.displayName = "Label"
