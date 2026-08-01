import { useGetCrmDashboard } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { Activity, Briefcase, DollarSign, Users, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GovRndCoSig } from "@/components/ui/GovRndCoSig";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: dashboard, isLoading } = useGetCrmDashboard();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Mission Control</h1>
        <p className="text-muted-foreground font-mono text-sm">
          Truth Algorithm Active: <span className="text-primary">Ω = N·(Φ_W·R·Ψ_B·δ_A)</span>
        </p>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <div className="text-primary font-mono animate-pulse">CONNECTING TO SECURE ENCLAVE...</div>
        </div>
      )}

      {dashboard && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="bg-card/50 border-border/50">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Pipeline Value</CardTitle>
                <DollarSign className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">{formatCurrency(dashboard.pipelineValue)}</div>
                <p className="text-xs text-muted-foreground mt-1 flex justify-between">
                  <span>Weighted:</span>
                  <span className="font-mono text-primary">{formatCurrency(dashboard.weightedValue)}</span>
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/50">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Active Deals</CardTitle>
                <Briefcase className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">{dashboard.activeDeals}</div>
                <p className="text-xs text-muted-foreground mt-1 flex justify-between">
                  <span>Won This Month:</span>
                  <span className="font-mono text-primary">{dashboard.closedWonThisMonth}</span>
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/50">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Contacts</CardTitle>
                <Users className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">{dashboard.totalContacts}</div>
                <p className="text-xs text-muted-foreground mt-1">Under Surveillance</p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 blur-2xl" />
              <CardHeader className="flex flex-row items-center justify-between pb-2 relative z-10">
                <CardTitle className="text-sm font-medium text-muted-foreground">Network Ω Score</CardTitle>
                <ShieldCheck className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="relative z-10">
                <div className="text-2xl font-bold font-mono text-primary">{dashboard.avgOmegaScore.toFixed(3)}</div>
                <div className="mt-2 h-1.5 w-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${Math.min(dashboard.avgOmegaScore * 100, 100)}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="col-span-1 bg-card/50 border-border/50">
              <CardHeader>
                <CardTitle className="text-lg">Recent Verified Activities</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {dashboard.recentActivities.length === 0 ? (
                    <div className="text-sm text-muted-foreground py-4 font-mono text-center border border-dashed border-border">
                      NO RECENT ACTIVITY DETECTED
                    </div>
                  ) : (
                    dashboard.recentActivities.map(activity => (
                      <div key={activity.id} className="flex items-start gap-4 pb-4 border-b border-border/50 last:border-0 last:pb-0">
                        <div className="mt-0.5 p-1.5 bg-sidebar-accent border border-border rounded-sm">
                          <Activity className="w-4 h-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium truncate">{activity.subject}</p>
                            <span className="text-xs text-muted-foreground font-mono whitespace-nowrap">
                              {new Date(activity.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <CrtaReceipt hash={activity.crtaReceiptHash} />
                            <GovRndCoSig signature={activity.govRndCoSig} />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="mt-4 pt-4 border-t border-border/50 text-center">
                  <Link href="/activities" className="text-xs font-mono text-primary hover:underline uppercase tracking-wider">
                    View All Activities &rarr;
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card className="col-span-1 bg-card/50 border-border/50">
              <CardHeader>
                <CardTitle className="text-lg">Pipeline Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(dashboard.stageCounts).map(([stage, count]) => {
                    const percentage = dashboard.activeDeals > 0
                      ? (count / dashboard.activeDeals) * 100
                      : 0;
                    return (
                      <div key={stage} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-mono uppercase tracking-wider text-muted-foreground">{stage.replace("_", " ")}</span>
                          <span className="font-mono">{count}</span>
                        </div>
                        <div className="h-1.5 w-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary/60 transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* ── Related GP Innovations ──────────────────────────────────────── */}
      <div className="pt-2 border-t border-border/30">
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
          Related GP innovations · guardian-qs
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              href: "/vcg-trade-governance",
              badge: "VTGSD-CR",
              label: "VeriGate Trade Governance",
              desc: "FAM-VTG: 10 inventions binding trade win-rate as a cryptographic claim — GP-#1368–#1377.",
              color: "#f59e0b",
            },
            {
              href: "/verigate-sovereign-bridge",
              badge: "VGSSD-CR",
              label: "VeriGate Sovereign Bridge",
              desc: "FAM-VGS: Gate A (7-layer) + Gate B (6-layer) blockchain-on-blockchain with Ω₁–Ω₄ codewords — GP-#1623–#1632.",
              color: "#22c55e",
            },
            {
              href: "/sovereign-platform-network",
              badge: "SPNSD-CR",
              label: "Sovereign Platform Network",
              desc: "FAM-SPN: receipt-native mesh; SPNSD-CR embeds VGSSD-CR meta-meta-chain — GP-#1633–#1642.",
              color: "#818cf8",
            },
            {
              href: "/",
              badge: "GP-#1–#1642",
              label: "Guardian QS — Full Suite",
              desc: "160+ GP receipt chains across legal, medical, nuclear, grid, and federal compliance.",
              color: "#06b6d4",
            },
          ].map((link) => (
            <a
              key={link.badge}
              href={link.href}
              className="flex flex-col gap-2 p-4 rounded-lg border hover:opacity-90 transition-all group"
              style={{ borderColor: `${link.color}20`, background: `${link.color}05` }}
            >
              <span className="text-[10px] font-mono font-bold" style={{ color: link.color }}>{link.badge}</span>
              <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">{link.label}</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed flex-1">{link.desc}</p>
              <span className="text-[10px] font-mono" style={{ color: `${link.color}80` }}>→ View innovation</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
