import { useListCnAudit } from "@workspace/api-client-react";
import { ScrollText, ShieldCheck, Clock } from "lucide-react";

const ACTION_LABELS: Record<string, string> = {
  case_created: "Case Created",
  case_updated: "Case Updated",
  case_deleted: "Case Deleted",
  output_generated: "Document Generated",
  output_viewed: "Document Viewed",
  output_edited: "Document Edited",
  output_approved: "Document Approved",
  output_exported: "Document Exported",
  output_deleted: "Document Deleted",
};

const ACTION_COLORS: Record<string, string> = {
  case_created: "bg-teal-100 text-teal-700",
  case_updated: "bg-blue-100 text-blue-700",
  case_deleted: "bg-red-100 text-red-700",
  output_generated: "bg-purple-100 text-purple-700",
  output_viewed: "bg-gray-100 text-gray-600",
  output_edited: "bg-amber-100 text-amber-700",
  output_approved: "bg-emerald-100 text-emerald-700",
  output_exported: "bg-blue-100 text-blue-700",
  output_deleted: "bg-red-100 text-red-700",
};

export function AuditLog() {
  const { data: entries = [], isLoading } = useListCnAudit({});

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">Audit Log</h1>
        <p className="text-sm text-muted-foreground mt-1">Immutable record of all clinical documentation actions</p>
      </div>

      {/* HIPAA compliance note */}
      <div className="flex items-start gap-3 px-4 py-3 bg-teal-50 border border-teal-200 rounded-xl mb-6">
        <ShieldCheck className="w-4.5 h-4.5 text-teal-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium text-teal-800">HIPAA-aligned audit trail</p>
          <p className="text-xs text-teal-700 mt-0.5">
            All actions — including AI generation, human review, and approval — are permanently recorded here.
            Every document must be approved by a clinician before export. This log is read-only.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 bg-card border border-border rounded-2xl">
          <ScrollText className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No audit entries yet</p>
          <p className="text-xs text-muted-foreground mt-1">Actions will appear here as you use ClaraNotes</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="divide-y divide-border">
            {entries.map((e) => (
              <div key={e.id} className="flex items-start gap-4 px-5 py-3.5 hover:bg-muted/30 transition-colors">
                <div className="shrink-0 mt-0.5">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        ACTION_COLORS[e.action] ?? "bg-muted text-muted-foreground"
                      }`}
                    >
                      {ACTION_LABELS[e.action] ?? e.action}
                    </span>
                    {e.caseId && (
                      <span className="text-xs text-muted-foreground">Case #{e.caseId}</span>
                    )}
                    {e.outputId && (
                      <span className="text-xs text-muted-foreground">Doc #{e.outputId}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {new Date(e.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="shrink-0 text-xs text-muted-foreground font-mono">
                  #{e.id}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
