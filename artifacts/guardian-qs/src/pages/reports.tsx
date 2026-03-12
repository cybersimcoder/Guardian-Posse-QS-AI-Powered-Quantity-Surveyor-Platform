import { FileText, Download, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Reports() {
  const reports = [
    { title: "Weekly Progress Report", desc: "Aggregated measurements, photo deltas, and BOQ variance for the trailing 7 days.", type: "PDF" },
    { title: "Monthly QS Report", desc: "Comprehensive summary for executive review and client distribution.", type: "PDF/CSV" },
    { title: "Deficiency Report", desc: "All anomalous installations flagged by ThreatHunter and IncidentCommander agents.", type: "PDF", alert: true },
    { title: "Raw Data Export", desc: "Full database dump of all measurements with Sovereign 144 hashes.", type: "CSV/JSON" }
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">System Reports</h1>
        <p className="text-muted-foreground mt-1">Generate verified documentation backed by the Sovereign 144 Truth Engine.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {reports.map((report, i) => (
          <Card key={i} className={`glass-panel border-border/50 hover:border-primary/30 transition-colors ${report.alert ? 'border-l-accent border-l-4' : ''}`}>
            <CardContent className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div className={`p-3 rounded-lg ${report.alert ? 'bg-accent/10 text-accent' : 'bg-primary/10 text-primary'}`}>
                  {report.alert ? <ShieldAlert className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-1 bg-background border border-border rounded text-muted-foreground">
                  {report.type}
                </span>
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">{report.title}</h3>
              <p className="text-sm text-muted-foreground mb-6 h-10">{report.desc}</p>
              
              <Button className="w-full bg-background border border-border text-foreground hover:border-primary hover:text-primary transition-colors">
                <Download className="w-4 h-4 mr-2" />
                Generate
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
