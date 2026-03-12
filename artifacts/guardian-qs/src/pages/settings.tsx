import { Settings2, Link as LinkIcon, Database, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function Settings() {
  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">Platform Settings</h1>
        <p className="text-muted-foreground mt-1">Configure integrations and agent behavior.</p>
      </div>

      <div className="grid gap-8">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display"><Cpu className="w-5 h-5 text-primary"/> AI Agent Configuration</CardTitle>
            <CardDescription>Select which vision models participate in the consensus panel.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {['SecuritySentinel (Grok Vision)', 'AiOracle (GPT-4o Vision)', 'DataWizard (Gemini 2.5 Flash)', 'ComplianceChief (Claude 3.5)'].map(agent => (
              <div key={agent} className="flex items-center justify-between p-3 border border-border rounded-lg bg-background/50">
                <span className="font-medium text-sm">{agent}</span>
                <div className="w-10 h-5 bg-primary/20 rounded-full relative cursor-pointer border border-primary/50">
                  <div className="w-4 h-4 bg-primary rounded-full absolute right-0.5 top-[1px]"></div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display"><Database className="w-5 h-5 text-cyan-500"/> Data Integrations</CardTitle>
            <CardDescription>Connect to third-party construction management platforms.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <label className="text-sm font-bold text-foreground mb-2 block">Hexagon Multivista API Key</label>
              <div className="flex gap-2">
                <Input type="password" value="************************" readOnly className="bg-background border-border" />
                <Button variant="outline">Update</Button>
              </div>
            </div>
            <div>
              <label className="text-sm font-bold text-foreground mb-2 block">Procore Connection</label>
              <Button className="bg-[#E45D25] hover:bg-[#E45D25]/90 text-white"><LinkIcon className="w-4 h-4 mr-2"/> Connect Procore</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display"><Settings2 className="w-5 h-5 text-secondary"/> Guardian Posse Core</CardTitle>
            <CardDescription>Connection to the central orchestration server.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-background border border-border rounded-lg flex items-center justify-between">
              <div>
                <p className="font-mono text-sm text-foreground">Relay Node: <span className="text-primary">ACTIVE</span></p>
                <p className="text-xs text-muted-foreground mt-1">Connected to https://guardianposse.com</p>
              </div>
              <Button variant="outline" size="sm" className="border-border text-foreground hover:bg-white/5">Ping Server</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
