import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { 
  useGetGeospatialGovernanceContract,
  useListGeospatialGovernanceClients,
  useCreateGeospatialGovernanceClient,
  useRotateGeospatialGovernanceClient,
  useRevokeGeospatialGovernanceClient,
  getListGeospatialGovernanceClientsQueryKey,
  useListFrameworkNativeSources,
  getListFrameworkNativeSourcesQueryKey,
  getGetGeospatialGovernanceContractQueryKey
} from '@workspace/api-client-react';
import { GeospatialGovernanceScope, GeospatialGovernanceClient, GeospatialGovernanceClientIssued } from '@workspace/api-client-react';
import { apiHeaders, getStoredToken } from '../lib/api';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
  CardFooter
} from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Checkbox } from '../components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Loader2, Copy, AlertTriangle, Key, Shield, Info, Activity } from 'lucide-react';
import { Empty, EmptyTitle, EmptyDescription, EmptyHeader, EmptyMedia } from '../components/ui/empty';


export default function GeospatialIntegration() {
  const queryClient = useQueryClient();
  const token = getStoredToken();
  const isSignedIn = !!token;

  const { data: contract, isLoading: isLoadingContract, error: contractError } = useGetGeospatialGovernanceContract({
    query: { enabled: isSignedIn, queryKey: getGetGeospatialGovernanceContractQueryKey() },
    request: { headers: apiHeaders() }
  });

  
  const { data: frameworkSources = [], isLoading: isLoadingSources, error: sourcesError } = useListFrameworkNativeSources({
    query: { enabled: isSignedIn, queryKey: getListFrameworkNativeSourcesQueryKey() },
    request: { headers: apiHeaders() }
  });

  const targetSources = ['cmmc-l1-hub', 'nist-ai-rmf-hub', 'nist800171r3-hub', 'iec62443-3-3-hub'];
  const filteredSources = frameworkSources.filter(s => targetSources.includes(s.sourceId));
  
  const getSourceName = (id: string) => {
    switch (id) {
      case 'cmmc-l1-hub': return 'CMMC Level 1';
      case 'nist-ai-rmf-hub': return 'NIST AI RMF';
      case 'nist800171r3-hub': return 'NIST SP 800-171 Rev 3';
      case 'iec62443-3-3-hub': return 'IEC 62443-3-3';
      default: return id;
    }
  };

  const { data: clients = [], isLoading: isLoadingClients, error: clientsError } = useListGeospatialGovernanceClients({
    query: { enabled: isSignedIn, queryKey: getListGeospatialGovernanceClientsQueryKey() },
    request: { headers: apiHeaders() }
  });

  const createClient = useCreateGeospatialGovernanceClient({ request: { headers: apiHeaders() } });
  const rotateClient = useRotateGeospatialGovernanceClient({ request: { headers: apiHeaders() } });
  const revokeClient = useRevokeGeospatialGovernanceClient({ request: { headers: apiHeaders() } });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    tenantId: '',
    allowedProjectIds: '',
    scopes: [] as GeospatialGovernanceScope[],
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
  });
  
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  
  const [confirmRotate, setConfirmRotate] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const [createError, setCreateError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!formData.name || !formData.tenantId || !formData.allowedProjectIds || formData.scopes.length === 0) {
      setCreateError("All fields are required, including at least one scope.");
      return;
    }
    
    try {
      const res = await createClient.mutateAsync({
        data: {
          name: formData.name,
          tenantId: formData.tenantId,
          allowedProjectIds: formData.allowedProjectIds.split(',').map(s => s.trim()).filter(Boolean),
          scopes: formData.scopes,
          expiresAt: formData.expiresAt
        }
      });
      
      setIssuedToken(res.token);
      setIsCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: getListGeospatialGovernanceClientsQueryKey() });
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create client');
    }
  };

  const handleRotate = async () => {
    if (!confirmRotate) return;
    try {
      const res = await rotateClient.mutateAsync({ clientId: confirmRotate });
      setIssuedToken(res.token);
      setConfirmRotate(null);
      queryClient.invalidateQueries({ queryKey: getListGeospatialGovernanceClientsQueryKey() });
    } catch (err: any) {
      // ignore
    }
  };

  const handleRevoke = async () => {
    if (!confirmRevoke) return;
    try {
      await revokeClient.mutateAsync({ clientId: confirmRevoke });
      setConfirmRevoke(null);
      queryClient.invalidateQueries({ queryKey: getListGeospatialGovernanceClientsQueryKey() });
    } catch (err: any) {
      // ignore
    }
  };

  const handleCopyToken = () => {
    if (issuedToken) {
      navigator.clipboard.writeText(issuedToken);
    }
  };

  const closeTokenModal = () => {
    setIssuedToken(null);
  };

  if (!isSignedIn) {
    return (
      <div className="flex h-dvh overflow-y-auto items-center justify-center pt-20 pb-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Shield /></EmptyMedia>
            <EmptyTitle>Unauthorized</EmptyTitle>
            <EmptyDescription>Please sign in to access geospatial integration administration.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const isError = contractError || clientsError || sourcesError;
  const is401 = (contractError as any)?.status === 401 || (contractError as any)?.status === 403 || (clientsError as any)?.status === 401 || (clientsError as any)?.status === 403 || (sourcesError as any)?.status === 401 || (sourcesError as any)?.status === 403;

  if (is401) {
    return (
      <div className="flex h-dvh overflow-y-auto items-center justify-center pt-20 pb-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Shield /></EmptyMedia>
            <EmptyTitle>Access Denied</EmptyTitle>
            <EmptyDescription>You do not have permission to view geospatial integration administration.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <main
      data-testid="geospatial-integration-scroll-region"
      className="h-dvh overflow-y-auto pt-24 pb-20"
    >
    <div className="container max-w-6xl mx-auto px-4 space-y-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Geospatial Integration</h1>
        <p className="text-muted-foreground">Manage administrative clients and capabilities for geospatial governance.</p>
      </div>
      
      {isError && (
        <div className="bg-destructive/15 text-destructive p-4 rounded-md flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" />
          <span>Error loading integration data.</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="w-5 h-5" />
              Public Capability Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoadingContract ? (
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            ) : contract ? (
              <>
                <div className="space-y-1">
                  <Label>Contract Version</Label>
                  <p className="text-sm text-muted-foreground">{contract.version}</p>
                </div>
                <div className="space-y-1">
                  <Label>Nucleus Signed Round-Trip Capability</Label>
                  <p className="text-sm font-mono text-muted-foreground">Enabled - codec algorithm: NC2-LZ77</p>
                  <Badge variant="secondary" className="mt-1">codecs:request scope required</Badge>
                </div>
                <div className="space-y-1 pt-2">
                  <Label>Disclaimer</Label>
                  <div className="p-3 bg-muted rounded-md text-sm text-muted-foreground leading-relaxed">
                    <strong>Note:</strong> {contract.receiptDisclaimer || "Evidence collection does not certify compliance. It only provides verifiable data for audits."}
                  </div>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Framework Integration Posture
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingSources ? (
              <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : filteredSources.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground border border-dashed rounded-md text-sm">No supported framework sources found.</div>
            ) : (
              <div className="space-y-4">
                {filteredSources.map(f => (
                  <div key={f.sourceId} className="flex items-center justify-between border-b border-border/50 pb-3 last:border-0 last:pb-0">
                    <div>
                      <div className="font-medium">{getSourceName(f.sourceId)}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{f.sourceId}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">Score: <span className="italic">{f.score === null ? 'Not calculated' : `${f.score}%`}</span></div>
                    </div>
                    <Badge variant={f.status === "CONNECTED_WITH_EVIDENCE" ? "default" : f.status === "CONNECTED_NO_EVIDENCE" ? "secondary" : "destructive"}>
                      {f.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Administrative Clients</CardTitle>
            <CardDescription>Service accounts for automated geospatial ingestion.</CardDescription>
          </div>
          <Button onClick={() => setIsCreateOpen(true)}>Create Client</Button>
        </CardHeader>
        <CardContent>
          {isLoadingClients ? (
            <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : clients.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground border border-dashed rounded-md">No clients found.</div>
          ) : (
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Tenant</TableHead>
                    <TableHead>Allowlist</TableHead>
                    <TableHead>Key ID</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Used / Expiry</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map(client => (
                    <TableRow key={client.clientId}>
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell className="text-xs font-mono">{client.tenantId}</TableCell>
                      <TableCell className="text-xs">
                        {client.allowedProjectIds.join(', ')}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{client.keyId}</TableCell>
                      <TableCell>
                        <Badge variant={client.status === 'ACTIVE' ? 'default' : client.status === 'EXPIRED' ? 'secondary' : 'destructive'}>
                          {client.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        <div title="Last used">'-'</div>
                        <div title="Expires">Exp: {new Date(client.expiresAt).toLocaleDateString()}</div>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button size="sm" variant="outline" onClick={() => setConfirmRotate(client.clientId)} disabled={client.status !== 'ACTIVE'}>
                          Rotate
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => setConfirmRevoke(client.clientId)} disabled={client.status === 'REVOKED'}>
                          Revoke
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-hidden p-0 gap-0">
          <DialogHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-border/60">
            <DialogTitle>Create Client</DialogTitle>
            <DialogDescription>Create a new geospatial service client.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <div
              data-testid="create-client-form-scroll-region"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-4"
            >
            {createError && <div className="text-sm text-destructive">{createError}</div>}
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g. CI/CD Ingestion Worker" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tenantId">Tenant ID</Label>
              <Input id="tenantId" value={formData.tenantId} onChange={e => setFormData({...formData, tenantId: e.target.value})} placeholder="tenant-uuid" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="allowedProjectIds">Project Allowlist (comma separated)</Label>
              <Input id="allowedProjectIds" value={formData.allowedProjectIds} onChange={e => setFormData({...formData, allowedProjectIds: e.target.value})} placeholder="proj-1, proj-2" required />
            </div>
            <div className="space-y-2">
              <Label>Scopes</Label>
              <div className="grid grid-cols-1 gap-3 mt-1 sm:grid-cols-2">
                {Object.values(GeospatialGovernanceScope).map(scope => (
                  <div key={scope} className="flex items-center space-x-2">
                    <Checkbox 
                      id={`scope-${scope}`}
                      checked={formData.scopes.includes(scope)}
                      onCheckedChange={(checked) => {
                        if (checked) setFormData({...formData, scopes: [...formData.scopes, scope]});
                        else setFormData({...formData, scopes: formData.scopes.filter(s => s !== scope)});
                      }}
                    />
                    <label htmlFor={`scope-${scope}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                      {scope}
                    </label>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="expiresAt">Expiry Date</Label>
              <Input id="expiresAt" type="datetime-local" value={formData.expiresAt.substring(0, 16)} onChange={e => setFormData({...formData, expiresAt: new Date(e.target.value).toISOString()})} required />
            </div>
            </div>
            <DialogFooter className="shrink-0 border-t border-border/60 bg-background px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createClient.isPending}>
                {createClient.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmRotate} onOpenChange={(open) => !open && setConfirmRotate(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rotate Client Token</DialogTitle>
            <DialogDescription>
              Are you sure you want to rotate this client's token? The old token will be immediately invalidated and any automated processes using it will fail.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRotate(null)}>Cancel</Button>
            <Button onClick={handleRotate} disabled={rotateClient.isPending}>
              {rotateClient.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Rotate Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmRevoke} onOpenChange={(open) => !open && setConfirmRevoke(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Client</DialogTitle>
            <DialogDescription>
              This action cannot be undone. The client will be permanently disabled.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRevoke(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleRevoke} disabled={revokeClient.isPending}>
              {revokeClient.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Revoke
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TOKEN ISSUANCE MODAL (SHOWN ONCE) */}
      <Dialog open={!!issuedToken} onOpenChange={(open) => !open && closeTokenModal()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <Key className="w-5 h-5" />
              Token Issued
            </DialogTitle>
            <DialogDescription className="text-destructive font-bold pt-2 flex gap-2">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              This plaintext token is displayed exactly once. It cannot be retrieved again. Please copy it now. It is not persisted anywhere in this browser.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center space-x-2 my-4">
            <div className="grid flex-1 gap-2">
              <Label htmlFor="token" className="sr-only">Token</Label>
              <Input id="token" defaultValue={issuedToken || ''} readOnly className="font-mono text-sm bg-muted text-muted-foreground" />
            </div>
            <Button type="button" size="sm" className="px-3" onClick={handleCopyToken}>
              <span className="sr-only">Copy</span>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter className="sm:justify-start">
            <Button type="button" variant="secondary" onClick={closeTokenModal}>
              I have copied the token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </main>
  );
}
