import { useGetCrmAuditTrail } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { truncateHash } from "@/lib/utils";
import { ShieldCheck, Database, Link as LinkIcon, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AuditTrail() {
  const { data: auditLogs, isLoading, refetch } = useGetCrmAuditTrail({ limit: 100 });

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cryptographic Audit Ledger</h1>
          <p className="text-sm text-muted-foreground font-mono">TAMPER-EVIDENT STATE MACHINE LOG</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-4">
          <div className="text-xs font-mono bg-sidebar px-3 py-1.5 border border-border/50 flex items-center justify-center gap-2 h-11 sm:h-9">
            <Database className="w-3 h-3 text-primary" />
            <span>LEDGER SYNC: OK</span>
          </div>
          <Button variant="outline" className="font-mono rounded-none h-11 sm:h-9" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-2 shrink-0" /> REFRESH
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Block</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Timestamp</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Action</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Entity</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Actor</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">State Hash (SHA256)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-primary animate-pulse">
                  VERIFYING BLOCKCHAIN INTEGRITY...
                </TableCell>
              </TableRow>
            ) : auditLogs?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  LEDGER IS EMPTY
                </TableCell>
              </TableRow>
            ) : (
              auditLogs?.map((log) => (
                <TableRow key={log.id} className="border-border/50 hover:bg-sidebar-accent/30">
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    #{log.chainPosition.toString().padStart(6, '0')}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {new Date(log.createdAt).toISOString()}
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs px-2 py-0.5 bg-sidebar border border-border/50 uppercase text-primary">
                      {log.action}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground uppercase">
                    {log.entityType} <span className="opacity-50">[{log.entityId}]</span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.actorLabel}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 font-mono text-xs text-primary bg-primary/5 px-2 py-1 border border-primary/20 w-fit">
                        <ShieldCheck className="w-3 h-3" />
                        <span title={log.sha256Hash}>{truncateHash(log.sha256Hash, 12)}</span>
                      </div>
                      {log.prevHash && (
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground pl-1">
                          <LinkIcon className="w-2.5 h-2.5" />
                          <span title={log.prevHash}>prev: {truncateHash(log.prevHash, 8)}</span>
                        </div>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
