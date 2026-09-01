import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { INITIAL_MODULES } from '@/lib/data';
import { ShieldAlert, ExternalLink } from 'lucide-react';
import { Link } from 'wouter';

export default function ModulesPage() {
  const { config, isLoaded, toggleModule } = useWorkspaceStore();

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Governed Modules</h1>
        <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
          Enable verifiable product modules for this workspace. Each module operates within its defined security boundary 
          and generates cryptographic evidence for all governed actions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {INITIAL_MODULES.map(module => {
          const isEnabled = config.enabledModuleIds.includes(module.id);
          
          return (
            <Card key={module.id} className={`transition-all duration-300 border-2 ${isEnabled ? 'border-primary shadow-md' : 'border-border/50'}`}>
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start mb-2">
                  <Badge variant={module.status === 'available' ? (isEnabled ? 'default' : 'secondary') : 'outline'}>
                    {module.category}
                  </Badge>
                  <Switch 
                    checked={isEnabled}
                    onCheckedChange={(c) => toggleModule(module.id, c)}
                    disabled={module.status !== 'available'}
                    data-testid={`toggle-module-${module.id}`}
                  />
                </div>
                <CardTitle className="text-xl flex items-center gap-2">
                  {module.name}
                </CardTitle>
                <CardDescription className="font-mono text-xs text-primary/80 uppercase tracking-wider font-semibold">
                  {module.product}
                </CardDescription>
              </CardHeader>
              
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4 min-h-[40px]">
                  {module.description}
                </p>
                
                <div className="bg-muted/50 rounded-md p-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-mono text-xs uppercase">Boundary</span>
                    <span className="font-medium text-xs">{module.boundary}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-mono text-xs uppercase">Readiness</span>
                    <span className="font-medium text-xs flex items-center gap-1">
                      {module.enclaveRequired && <ShieldAlert className="w-3 h-3 text-amber-500" />}
                      {module.readiness}
                    </span>
                  </div>
                </div>
              </CardContent>
              
              <CardFooter className="pt-0 justify-end border-t border-border/50 bg-muted/20 p-4 mt-auto">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="gap-2 text-xs w-full sm:w-auto" 
                  disabled={!isEnabled}
                  asChild={isEnabled}
                >
                  {isEnabled ? (
                    <Link href={module.route} data-testid={`link-module-${module.id}`}>
                      Access App <ExternalLink className="w-3 h-3" />
                    </Link>
                  ) : (
                    <span>Requires Activation</span>
                  )}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
