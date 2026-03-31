import { Suspense, lazy, useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowUpRight, TrendingUp, AlertTriangle, ShieldCheck,
  Loader2, Plus, X, PackageOpen,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, Legend } from "recharts";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

const TemporalAnalysisWidget = lazy(() => import("@/components/TemporalAnalysisWidget"));

interface BoqItem {
  id: number;
  projectId: number;
  itemCode: string | null;
  description: string;
  unit: string;
  plannedQuantity: number;
  measuredQuantity: number;
  approvedQuantity: number;
  unitRate: number | null;
  variance: number | null;
  completionPct: number;
  trade: string | null;
}

interface Measurement {
  id: number;
  projectId: number;
  category: string;
  itemType: string;
  measuredValue: number;
  unit: string;
  consensusConfidence: number | null;
  sovereign144Hash: string | null;
  verified: boolean;
  flaggedForReview: boolean;
  measuredAt: string;
}

const EMPTY_BOQ = { itemCode: "", description: "", unit: "", plannedQuantity: "", unitRate: "", trade: "" };

export default function MeasurementsDashboard() {
  const [, params] = useRoute("/projects/:id/measurements");
  const projectId = Number(params?.id ?? 0);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_BOQ);

  const { data: boqItems = [], isLoading: boqLoading } = useQuery<BoqItem[]>({
    queryKey: ["boq", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/boq`).then(r => r.json()),
    enabled: projectId > 0,
  });

  const { data: measurements = [], isLoading: measLoading } = useQuery<Measurement[]>({
    queryKey: ["measurements", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/measurements`).then(r => r.json()),
    enabled: projectId > 0,
  });

  const addBoqItem = useMutation({
    mutationFn: (body: object) =>
      fetch(`${API_BASE}/api/projects/${projectId}/boq`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["boq", projectId] });
      setShowAdd(false);
      setForm(EMPTY_BOQ);
      toast({ title: "BOQ item added" });
    },
  });

  const totalMeasurements = measurements.length;
  const boqProgress = boqItems.length
    ? boqItems.reduce((s, i) => s + i.completionPct, 0) / boqItems.length
    : 0;
  const flaggedCount = measurements.filter(m => m.flaggedForReview).length;
  const chartData = boqItems.slice(0, 10).map(item => ({
    name: item.itemCode ?? item.description.slice(0, 8),
    planned: item.plannedQuantity,
    actual: item.measuredQuantity,
  }));

  const isLoading = boqLoading || measLoading;

  const handleSave = () => {
    if (!form.description.trim() || !form.unit.trim() || !form.plannedQuantity) return;
    addBoqItem.mutate({
      itemCode: form.itemCode || undefined,
      description: form.description,
      unit: form.unit,
      plannedQuantity: Number(form.plannedQuantity),
      unitRate: form.unitRate ? Number(form.unitRate) : undefined,
      trade: form.trade || undefined,
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Measurements & BOQ</h1>
          <p className="text-muted-foreground mt-1">Track actual installed quantities against Bill of Quantities.</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)} className="shrink-0">
          <Plus className="w-4 h-4 mr-1" /> Add BOQ Item
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm font-mono">Loading project data…</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="glass-panel border-border/50">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-primary/10 rounded-lg text-primary"><Activity className="w-4 h-4"/></div>
                  <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">AI Measurements</p>
                </div>
                <p className="text-3xl font-mono font-bold text-foreground">{totalMeasurements.toLocaleString()}</p>
                {totalMeasurements > 0 && (
                  <p className="text-xs text-primary mt-2 flex items-center">
                    <ArrowUpRight className="w-3 h-3 mr-1"/>
                    {measurements.filter(m => m.verified).length} verified
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="glass-panel border-border/50">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-cyan-500/10 rounded-lg text-cyan-500"><TrendingUp className="w-4 h-4"/></div>
                  <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">Overall BOQ Progress</p>
                </div>
                <p className="text-3xl font-mono font-bold text-foreground">{boqProgress.toFixed(1)}%</p>
                <Progress value={boqProgress} className="h-1 mt-3" />
              </CardContent>
            </Card>

            <Card className="bg-accent/5 border-accent/20">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-accent/20 rounded-lg text-accent"><AlertTriangle className="w-4 h-4"/></div>
                  <p className="text-sm text-accent font-mono uppercase tracking-wider">Flagged Discrepancies</p>
                </div>
                <p className="text-3xl font-mono font-bold text-accent">{flaggedCount}</p>
                <p className="text-xs text-muted-foreground mt-2">Requires human verification</p>
              </CardContent>
            </Card>
          </div>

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
              {boqItems.length === 0 ? (
                <div className="bg-card border border-dashed border-border rounded-2xl p-12 flex flex-col items-center text-center gap-4">
                  <PackageOpen className="w-10 h-10 text-muted-foreground/40" />
                  <div>
                    <p className="font-display font-bold text-lg">No BOQ items yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Add your Bill of Quantities items to start tracking progress, or use the AI Ask feature to auto-populate from measurements.</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setShowAdd(true)}>
                    <Plus className="w-4 h-4 mr-1" /> Add First BOQ Item
                  </Button>
                </div>
              ) : (
                <>
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <CardTitle className="font-display">BOQ Tracking — Top Trades</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                            <XAxis dataKey="name" stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                            <RechartsTooltip
                              cursor={{ fill: "rgba(255,255,255,0.05)" }}
                              contentStyle={{ backgroundColor: "#111827", borderColor: "#1f2937", borderRadius: "8px" }}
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
                    {boqItems.map(item => (
                      <div key={item.id} className="bg-card border border-border rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/30 transition-colors">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            {item.itemCode && (
                              <Badge variant="outline" className="font-mono text-[10px]">{item.itemCode}</Badge>
                            )}
                            <span className="font-bold">{item.description}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.trade ? `${item.trade} • ` : ""}Unit: {item.unit}
                          </p>
                        </div>
                        <div className="flex-1 w-full max-w-xs">
                          <div className="flex justify-between text-xs mb-1 font-mono">
                            <span>{item.measuredQuantity} {item.unit}</span>
                            <span className="text-muted-foreground">{item.plannedQuantity} {item.unit}</span>
                          </div>
                          <Progress value={item.completionPct} className="h-2" />
                        </div>
                        <div className="text-right min-w-[80px]">
                          <p className="text-lg font-mono font-bold text-primary">{item.completionPct.toFixed(1)}%</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-6">
              <h3 className="font-display font-bold text-xl">Recent Verified Measurements</h3>
              {measurements.length === 0 ? (
                <div className="bg-card border border-dashed border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
                  No AI measurements recorded yet. Use the <strong>Ask</strong> or <strong>Photos</strong> features to start measuring.
                </div>
              ) : (
                <div className="space-y-4">
                  {measurements.slice(0, 10).map(m => (
                    <Card key={m.id} className="bg-background/50 border-border/50">
                      <CardContent className="p-4">
                        <div className="flex justify-between items-start mb-2">
                          <p className="font-bold text-sm">{m.itemType}</p>
                          {m.verified ? (
                            <Badge className="bg-primary/10 text-primary border-none">Verified</Badge>
                          ) : m.flaggedForReview ? (
                            <Badge className="bg-accent/10 text-accent border-none">Review</Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground border-none">Pending</Badge>
                          )}
                        </div>
                        <p className="text-2xl font-mono text-foreground mb-3">
                          {m.measuredValue} <span className="text-sm text-muted-foreground">{m.unit}</span>
                        </p>
                        <div className="flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                          <span>{m.consensusConfidence != null ? `Conf: ${m.consensusConfidence}%` : m.category}</span>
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
              )}
            </div>
          </div>
        </>
      )}

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Add BOQ Item</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Item Code</Label>
                <Input placeholder="e.g. C-001" value={form.itemCode} onChange={e => setForm(f => ({ ...f, itemCode: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Unit <span className="text-accent">*</span></Label>
                <Input placeholder="e.g. m³, lm, EA" value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Description <span className="text-accent">*</span></Label>
              <Input placeholder="e.g. Concrete removal — Level B1" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Planned Quantity <span className="text-accent">*</span></Label>
                <Input type="number" placeholder="0" value={form.plannedQuantity} onChange={e => setForm(f => ({ ...f, plannedQuantity: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Unit Rate ($)</Label>
                <Input type="number" placeholder="0.00" value={form.unitRate} onChange={e => setForm(f => ({ ...f, unitRate: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Trade</Label>
              <Input placeholder="e.g. Civil, Mechanical, Electrical" value={form.trade} onChange={e => setForm(f => ({ ...f, trade: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowAdd(false)}><X className="w-4 h-4 mr-1" /> Cancel</Button>
            <Button onClick={handleSave} disabled={addBoqItem.isPending || !form.description.trim() || !form.unit.trim() || !form.plannedQuantity}>
              {addBoqItem.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
              Add Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
