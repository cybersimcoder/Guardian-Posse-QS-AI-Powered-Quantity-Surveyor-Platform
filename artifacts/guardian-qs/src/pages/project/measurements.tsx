import { Suspense, lazy } from "react";
import { useRoute } from "wouter";
import { Activity, ArrowUpRight, TrendingUp, AlertTriangle, ShieldCheck, Brain, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DEMO_BOQ, DEMO_MEASUREMENTS } from "@/lib/demo-data";
import { Badge } from "@/components/ui/badge";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, Legend } from "recharts";

// Lazy-load TF.js widget so it doesn't bloat the initial bundle
const TemporalAnalysisWidget = lazy(() => import("@/components/TemporalAnalysisWidget"));

export default function MeasurementsDashboard() {
  const [match, params] = useRoute("/projects/:id/measurements");
  const projectId = Number(params?.id ?? 0);

  const chartData = DEMO_BOQ.map(item => ({
    name: item.itemCode,
    planned: item.plannedQuantity,
    actual: item.measuredQuantity,
    trade: item.trade
  }));

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">Measurements & BOQ</h1>
        <p className="text-muted-foreground mt-1">Track actual installed quantities against Bill of Quantities.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-panel border-border/50">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-primary/10 rounded-lg text-primary"><Activity className="w-4 h-4"/></div>
              <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">Total Measured</p>
            </div>
            <p className="text-3xl font-mono font-bold text-foreground">2,130</p>
            <p className="text-xs text-primary mt-2 flex items-center"><ArrowUpRight className="w-3 h-3 mr-1"/> +145 this week</p>
          </CardContent>
        </Card>
        
        <Card className="glass-panel border-border/50">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-cyan-500/10 rounded-lg text-cyan-500"><TrendingUp className="w-4 h-4"/></div>
              <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">Overall BOQ Progress</p>
            </div>
            <p className="text-3xl font-mono font-bold text-foreground">42.5%</p>
            <Progress value={42.5} className="h-1 mt-3" />
          </CardContent>
        </Card>

        <Card className="bg-accent/5 border-accent/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-accent/20 rounded-lg text-accent"><AlertTriangle className="w-4 h-4"/></div>
              <p className="text-sm text-accent font-mono uppercase tracking-wider">Flagged Discrepancies</p>
            </div>
            <p className="text-3xl font-mono font-bold text-accent">3</p>
            <p className="text-xs text-muted-foreground mt-2">Requires human verification</p>
          </CardContent>
        </Card>
      </div>

      {/* ─── Radiation Survey Analytics ─────────────────────────────────── */}
      <div className="rounded-2xl border border-primary/20 bg-card p-5 lg:p-6">
        <Suspense fallback={
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm font-mono">Loading analytics engine…</span>
          </div>
        }>
          {projectId > 0 && <TemporalAnalysisWidget projectId={projectId} />}
        </Suspense>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="font-display">BOQ Tracking (Top Trades)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <XAxis dataKey="name" stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                    <RechartsTooltip 
                      cursor={{fill: 'rgba(255,255,255,0.05)'}}
                      contentStyle={{ backgroundColor: '#111827', borderColor: '#1f2937', borderRadius: '8px' }}
                    />
                    <Legend iconType="circle" />
                    <Bar dataKey="planned" name="Planned Qty" fill="#1f2937" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="Measured Qty" fill="#00ffc8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <h3 className="font-display font-bold text-xl">Detailed Line Items</h3>
            {DEMO_BOQ.map(item => (
              <div key={item.id} className="bg-card border border-border rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/30 transition-colors">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="outline" className="font-mono text-[10px]">{item.itemCode}</Badge>
                    <span className="font-bold">{item.description}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.trade} • Unit: {item.unit}</p>
                </div>
                <div className="flex-1 w-full max-w-xs">
                  <div className="flex justify-between text-xs mb-1 font-mono">
                    <span>{item.measuredQuantity} {item.unit}</span>
                    <span className="text-muted-foreground">{item.plannedQuantity} {item.unit}</span>
                  </div>
                  <Progress value={item.completionPct} className="h-2" />
                </div>
                <div className="text-right min-w-[80px]">
                  <p className="text-lg font-mono font-bold text-primary">{item.completionPct}%</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <h3 className="font-display font-bold text-xl">Recent Verified Measurements</h3>
          <div className="space-y-4">
            {DEMO_MEASUREMENTS.map(m => (
              <Card key={m.id} className="bg-background/50 border-border/50">
                <CardContent className="p-4">
                  <div className="flex justify-between items-start mb-2">
                    <p className="font-bold text-sm">{m.itemType}</p>
                    {m.verified ? (
                      <Badge className="bg-primary/10 text-primary border-none">Verified</Badge>
                    ) : (
                      <Badge className="bg-accent/10 text-accent border-none">Review</Badge>
                    )}
                  </div>
                  <p className="text-2xl font-mono text-foreground mb-3">{m.measuredValue} <span className="text-sm text-muted-foreground">{m.unit}</span></p>
                  
                  <div className="flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                    <span>Conf: {m.consensusConfidence}%</span>
                    <span>{new Date(m.measuredAt).toLocaleDateString()}</span>
                  </div>
                  
                  {m.sovereign144Hash && (
                    <div className="mt-3 pt-3 border-t border-border/50 flex items-center gap-2">
                      <ShieldCheck className="w-3 h-3 text-cyan-500" />
                      <span className="text-[9px] font-mono text-cyan-500/70 truncate">{m.sovereign144Hash}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
