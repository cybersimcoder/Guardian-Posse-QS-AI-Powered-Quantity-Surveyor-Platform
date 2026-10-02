import { useEffect, useState } from "react";
import { getGetCrmAuditTrailQueryKey, useGetCrmAuditTrail } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { truncateHash } from "@/lib/utils";
import { ShieldCheck, Database, Link as LinkIcon, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGpAuthState } from "@/lib/gp-auth";
import { crmFetch } from "@/lib/crm-api";

interface AuditVerification {
  status: "valid" | "valid_with_legacy_unverified" | "invalid";
  valid: boolean;
  structurallyValid: boolean;
  cryptographicallyAuthenticated: false;
  entriesChecked: number;
  legacyUnverifiableEntries: number;
  verifiedV2Entries: number;
  firstBrokenEntryId: number | null;
  prefixAnchored: boolean;
  truncated: boolean;
  cryptographicState: string;
  note: string;
}

export default function AuditTrail() {
  const auth = useGpAuthState();
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationSubject, setVerificationSubject] = useState<string | null>(null);
  const [verificationReload, setVerificationReload] = useState(0);
  const params = { limit: 100 };
  const authReady = auth.status === "ready";
  const { data: auditLogs, isLoading, isFetching, isError, error, refetch } = useGetCrmAuditTrail(params, {
    query: {
      enabled: authReady,
      queryKey: [...getGetCrmAuditTrailQueryKey(params), auth.subject ?? "platform"],
    },
  });
  const loadError = auth.status === "error"
    ? auth.error ?? "Could not establish an authenticated CRM session."
    : isError
      ? error instanceof Error ? error.message : "Could not load the audit trail."
      : null;

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setVerification(null);
    setVerificationSubject(null);
    setVerificationError(null);
    setVerificationLoading(auth.status === "ready");
    if (auth.status !== "ready") {
      if (auth.status === "error") setVerificationError(auth.error ?? "Could not establish an authenticated CRM session.");
      if (auth.status === "signed-out") setVerificationError("Sign in to verify the audit chain.");
      return () => { current = false; controller.abort(); };
    }

    const subject = auth.subject ?? "platform";
    async function verifyChain() {
      try {
        const response = await crmFetch("/api/crm/audit-trail/verify", { signal: controller.signal });
        if (!response.ok) {
          const body = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `Audit-chain verification failed (HTTP ${response.status}).`);
        }
        const result = await response.json() as AuditVerification;
        if (current) {
          setVerification(result);
          setVerificationSubject(subject);
        }
      } catch (error) {
        if (current && (error as Error)?.name !== "AbortError") {
          setVerificationError(error instanceof Error ? error.message : "Audit-chain verification failed.");
        }
      } finally {
        if (current) setVerificationLoading(false);
      }
    }
    void verifyChain();
    return () => { current = false; controller.abort(); };
  }, [auth.status, auth.subject, auth.error, verificationReload]);

  const currentVerification = verificationSubject === (auth.subject ?? "platform") && auth.status === "ready"
    ? verification
    : null;

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cryptographic Audit Ledger</h1>
          <p className="text-sm text-muted-foreground font-mono">CRM HASH CHAIN · UNKEYED SHA-256</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-4">
          <div className="text-xs font-mono bg-sidebar px-3 py-1.5 border border-border/50 flex items-center justify-center gap-2 h-11 sm:h-9">
            <Database className={`w-3 h-3 ${loadError ? "text-red-400" : "text-primary"}`} />
            <span>{loadError ? "LEDGER DATA: ERROR" : isLoading || isFetching || !authReady ? "LEDGER DATA: LOADING" : "LEDGER DATA: LOADED"}</span>
          </div>
          <Button variant="outline" className="font-mono rounded-none h-11 sm:h-9" onClick={() => { void refetch(); setVerificationReload(value => value + 1); }} disabled={!authReady || isFetching || verificationLoading} data-testid="button-refresh-audit-trail">
            <RefreshCw className="w-4 h-4 mr-2 shrink-0" /> REFRESH
          </Button>
        </div>
      </div>

      <section className="border border-border/50 bg-card/30 p-4 space-y-2" aria-label="Server audit-chain verification">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Server-reported chain verification</h2>
          {verificationLoading && <span className="text-xs font-mono text-primary animate-pulse">VERIFYING…</span>}
          {!verificationLoading && verificationError && (
            <span className="text-xs font-mono text-red-400" role="alert" data-testid="status-audit-verification-error">{verificationError}</span>
          )}
        </div>
        {currentVerification && (
          <>
            <div className={`text-sm font-mono ${currentVerification.status === "invalid" ? "text-red-400" : "text-primary"}`} data-testid="status-audit-verification">
              {currentVerification.status === "invalid"
                ? "CHAIN CHECK FAILED"
                : currentVerification.status === "valid_with_legacy_unverified"
                  ? "STRUCTURE CHECKED · LEGACY DIGESTS UNVERIFIABLE"
                  : currentVerification.verifiedV2Entries > 0
                    ? "V2 HASHES RECOMPUTED · NOT CRYPTOGRAPHICALLY AUTHENTICATED"
                    : "NO V2 HASHES PRESENT · NOT CRYPTOGRAPHICALLY AUTHENTICATED"}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[10px] font-mono text-muted-foreground">
              <span>FORMAT: {currentVerification.cryptographicState.toUpperCase()}</span>
              <span>ENTRIES CHECKED: {currentVerification.entriesChecked}</span>
              <span>V2 HASHES RECOMPUTED: {currentVerification.verifiedV2Entries}</span>
              <span>LEGACY UNVERIFIABLE: {currentVerification.legacyUnverifiableEntries}</span>
              <span>START ANCHORED: {currentVerification.prefixAnchored ? "YES" : "NO"}</span>
              {currentVerification.truncated && <span>CHECK INCOMPLETE: RESULT TRUNCATED</span>}
              {currentVerification.firstBrokenEntryId !== null && <span>FIRST BROKEN ENTRY: {currentVerification.firstBrokenEntryId}</span>}
            </div>
            <p className="text-[10px] font-mono text-muted-foreground/80" data-testid="text-audit-verification-caveat">
              {currentVerification.note} Cryptographic authentication: {currentVerification.cryptographicallyAuthenticated ? "yes" : "no"}.
            </p>
          </>
        )}
        {!verificationLoading && !verificationError && !currentVerification && (
          <p className="text-xs font-mono text-muted-foreground">CHAIN VERIFICATION NOT AVAILABLE.</p>
        )}
      </section>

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
            {!authReady && auth.status === "loading" ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-primary animate-pulse">
                  VERIFYING CRM SESSION…
                </TableCell>
              </TableRow>
            ) : auth.status === "signed-out" ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-muted-foreground" role="status" data-testid="status-audit-auth-required">
                  SIGN IN TO VIEW THE AUDIT LEDGER
                </TableCell>
              </TableRow>
            ) : isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-primary animate-pulse">
                  LOADING AUDIT RECORDS...
                </TableCell>
              </TableRow>
            ) : loadError ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-red-400" role="alert" data-testid="status-audit-load-error">
                  <span className="inline-flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {loadError}</span>
                </TableCell>
              </TableRow>
            ) : auditLogs?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO AUDIT RECORDS FOUND
                </TableCell>
              </TableRow>
            ) : (
              auditLogs?.map((log) => (
                <TableRow key={log.id} className="border-border/50 hover:bg-sidebar-accent/30" data-testid={`row-audit-record-${log.id}`}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    #{log.chainPosition.toString().padStart(6, '0')}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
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
