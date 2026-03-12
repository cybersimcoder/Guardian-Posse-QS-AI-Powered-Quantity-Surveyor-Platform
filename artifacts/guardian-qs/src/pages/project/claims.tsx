import { useRoute } from "wouter";
import { FileSpreadsheet, Plus, Download, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { exportClaimPDF } from "@/lib/export-pdf";
import { GenerateClaimModal } from "@/components/GenerateClaimModal";
import { useState } from "react";

interface Claim {
  id: number;
  claimNumber: number;
  periodStart: string;
  periodEnd: string;
  value: number;
  status: string;
  hash: string | null;
}

const PROJECT_NAME = "Project Liano (10001 Lima Road)";
const PROJECT_ADDRESS = "10001 Lima Road, Fort Wayne, IN";

export default function ProgressClaims() {
  const [match, params] = useRoute("/projects/:id/claims");
  const projectId = Number(params?.id ?? 1);

  const [exporting, setExporting] = useState<number | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [claims, setClaims] = useState<Claim[]>([
    { id: 1, claimNumber: 3, periodStart: "2023-09-30", periodEnd: "2023-10-30", value: 145000, status: "approved", hash: "9x8y7z4a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9" },
    { id: 2, claimNumber: 4, periodStart: "2023-10-31", periodEnd: "2023-11-29", value: 210500, status: "submitted", hash: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3" },
    { id: 3, claimNumber: 5, periodStart: "2023-11-30", periodEnd: "2023-12-30", value: 89000, status: "draft", hash: null },
  ]);

  const handleExport = async (claim: Claim) => {
    setExporting(claim.id);
    await new Promise(r => setTimeout(r, 300));
    exportClaimPDF({
      claimNumber: claim.claimNumber,
      periodStart: claim.periodStart,
      periodEnd: claim.periodEnd,
      value: claim.value,
      status: claim.status,
      hash: claim.hash,
      projectName: PROJECT_NAME,
      projectAddress: PROJECT_ADDRESS,
    });
    setExporting(null);
  };

  const handleCreated = (claim: Claim) => {
    setClaims(prev => [...prev, claim]);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Progress Claims</h1>
          <p className="text-muted-foreground mt-1">Generate mathematically verified payment applications.</p>
        </div>
        <Button
          className="bg-primary text-primary-foreground font-bold tracking-wide"
          onClick={() => setShowGenerate(true)}
        >
          <Plus className="w-4 h-4 mr-2" />
          GENERATE CLAIM
        </Button>
      </div>

      <div className="grid grid-cols-1 space-y-4">
        {claims.map(claim => (
          <Card key={claim.id} className="glass-panel border-border/50 hover:border-primary/30 transition-colors">
            <CardContent className="p-6 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-background border border-border flex items-center justify-center">
                  <FileSpreadsheet className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground flex items-center gap-3">
                    Claim #{claim.claimNumber}
                    {claim.status === 'approved' && <Badge className="bg-primary/20 text-primary border-primary/30"><CheckCircle2 className="w-3 h-3 mr-1"/> Approved</Badge>}
                    {claim.status === 'submitted' && <Badge className="bg-secondary/20 text-secondary border-secondary/30">Submitted</Badge>}
                    {claim.status === 'draft' && <Badge variant="outline" className="text-muted-foreground">Draft</Badge>}
                  </h3>
                  <p className="text-sm text-muted-foreground font-mono mt-1">
                    {new Date(claim.periodStart).toLocaleDateString()} - {new Date(claim.periodEnd).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="text-right flex-1 md:flex-none">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Claim Value</p>
                <p className="text-2xl font-mono font-bold text-foreground">${claim.value.toLocaleString()}</p>
              </div>

              <div className="flex flex-col gap-2 min-w-[200px]">
                {claim.hash && (
                  <div className="bg-background/80 border border-border rounded px-2 py-1 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-3 h-3 text-cyan-500" />
                    <span className="text-[10px] font-mono text-cyan-500 truncate">Verified: {claim.hash.substring(0, 8)}...</span>
                  </div>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs text-foreground"
                  onClick={() => handleExport(claim)}
                  disabled={exporting === claim.id}
                >
                  {exporting === claim.id ? (
                    <>
                      <span className="w-3 h-3 mr-2 rounded-full border-2 border-primary border-t-transparent animate-spin inline-block" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Download className="w-3 h-3 mr-2" /> Export PDF
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <GenerateClaimModal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        projectId={projectId}
        onCreated={handleCreated}
      />
    </div>
  );
}
