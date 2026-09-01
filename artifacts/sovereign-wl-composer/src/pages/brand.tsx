import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Palette, RefreshCw, Layers } from 'lucide-react';

export default function BrandPage() {
  const { config, isLoaded, updateConfig } = useWorkspaceStore();

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Brand & Identity</h1>
        <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
          Guardian Posse remains the platform brand. Configure the customer-facing workspace identity—currently
          BFS AI for compliance posture—without changing the governed product boundaries underneath it.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Editor Side */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Organization Details</CardTitle>
              <CardDescription>Guardian Posse platform identity and BFS AI workspace presentation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="orgName">Organization Name</Label>
                <Input 
                  id="orgName" 
                  value={config.organizationName}
                  onChange={(e) => updateConfig({ organizationName: e.target.value })}
                  data-testid="input-org-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="slug">Workspace Slug</Label>
                <div className="flex">
                  <span className="inline-flex items-center px-2 sm:px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-xs sm:text-sm font-mono truncate max-w-[100px] sm:max-w-none shrink-0">
                    gp-node.net/
                  </span>
                  <Input 
                    id="slug" 
                    className="rounded-l-none font-mono text-xs sm:text-sm min-w-0"
                    value={config.workspaceSlug}
                    onChange={(e) => updateConfig({ workspaceSlug: e.target.value })}
                    data-testid="input-slug"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tagline">Tagline / Subtitle</Label>
                <Input 
                  id="tagline" 
                  value={config.tagline}
                  onChange={(e) => updateConfig({ tagline: e.target.value })}
                  data-testid="input-tagline"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Visual Theme</CardTitle>
              <CardDescription>Colors and typography applied to the UI shell.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="primaryColor">Primary Color</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="color" 
                      id="primaryColor" 
                      className="w-12 h-9 p-1 px-1 py-1"
                      value={config.primaryColor}
                      onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                    />
                    <Input 
                      value={config.primaryColor}
                      onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                      className="font-mono text-sm uppercase"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="accentColor">Accent Color</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="color" 
                      id="accentColor" 
                      className="w-12 h-9 p-1 px-1 py-1"
                      value={config.accentColor}
                      onChange={(e) => updateConfig({ accentColor: e.target.value })}
                    />
                    <Input 
                      value={config.accentColor}
                      onChange={(e) => updateConfig({ accentColor: e.target.value })}
                      className="font-mono text-sm uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="logoText">Logo Monogram / Text</Label>
                <Input 
                  id="logoText" 
                  value={config.logoText}
                  onChange={(e) => updateConfig({ logoText: e.target.value })}
                  maxLength={10}
                  data-testid="input-logo-text"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Preview Side */}
        <div className="lg:sticky lg:top-8 h-fit space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">
            <Palette className="w-4 h-4" /> Live Preview
          </div>
          
          <div className="border rounded-xl overflow-hidden bg-background shadow-xl flex flex-col h-[500px]">
            {/* Mock App Shell Header */}
            <header 
              className="h-14 flex items-center px-4 justify-between text-white shrink-0"
              style={{ backgroundColor: config.primaryColor }}
            >
              <div className="flex items-center gap-3">
                <div 
                  className="w-8 h-8 rounded bg-white/20 flex items-center justify-center font-bold text-sm"
                  style={{ color: '#ffffff' }}
                >
                  {config.logoText.substring(0, 2).toUpperCase() || 'GP'}
                </div>
                <span className="font-bold tracking-wide">{config.logoText || 'Workspace'}</span>
              </div>
              <div className="flex items-center gap-4 text-sm opacity-80">
                <span className="hidden sm:inline">Modules</span>
                <span className="hidden sm:inline">Settings</span>
                <div className="w-6 h-6 rounded-full bg-white/30" />
              </div>
            </header>

            {/* Mock App Body */}
            <div className="flex-1 bg-slate-50 dark:bg-slate-900 p-6 flex flex-col items-center justify-center text-center relative overflow-hidden">
              
              {/* Decorative background element using accent */}
              <div 
                className="absolute top-0 right-0 w-64 h-64 rounded-full blur-3xl opacity-10 -translate-y-1/2 translate-x-1/3"
                style={{ backgroundColor: config.accentColor }}
              />

              <div className="relative z-10 space-y-4 max-w-md w-full">
                <div 
                  className="mx-auto w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg"
                  style={{ backgroundColor: config.primaryColor }}
                >
                  <Layers className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold">{config.organizationName}</h2>
                <p className="text-muted-foreground text-sm">{config.tagline}</p>
                
                <div className="grid grid-cols-2 gap-3 mt-8">
                  <div className="h-24 rounded-lg bg-white dark:bg-slate-800 border shadow-sm p-4 text-left">
                    <div className="w-8 h-2 rounded bg-slate-200 dark:bg-slate-700 mb-4" />
                    <div className="w-full h-1.5 rounded bg-slate-100 dark:bg-slate-800 mb-2" />
                    <div className="w-2/3 h-1.5 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                  <div className="h-24 rounded-lg bg-white dark:bg-slate-800 border shadow-sm p-4 text-left">
                    <div className="w-8 h-2 rounded bg-slate-200 dark:bg-slate-700 mb-4" />
                    <div 
                      className="w-full h-2 rounded mt-8" 
                      style={{ backgroundColor: config.accentColor }} 
                    />
                  </div>
                </div>

                <div className="mt-8 flex justify-center">
                  <div 
                    className="px-6 py-2 rounded-md text-white font-medium text-sm shadow-md"
                    style={{ backgroundColor: config.primaryColor }}
                  >
                    Primary Action
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1 font-mono">
            <RefreshCw className="w-3 h-3" /> Changes sync immediately to local preview
          </div>
        </div>

      </div>
    </div>
  );
}
