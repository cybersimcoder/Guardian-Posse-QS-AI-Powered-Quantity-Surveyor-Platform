import React, { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import {
  Shield, Activity, Lock, Database, FileCheck2, AlertTriangle, Key, Users, Hash, Code, Server, Info, Network, Plus, CheckCircle2, ChevronRight, Inbox, Send, ShieldAlert,
} from 'lucide-react';
import {
  useFabricStatus,
  useFabricAudit,
  useFabricEnrollKey,
  useFabricRevokeKey,
  useFabricDiscover,
  useFabricPin,
  useFabricCreateDraft,
  useFabricApprove,
  useFabricSignature,
  useFabricQueue,
  useFabricDispatch,
  useFabricPollAck,
  useFabricReplay,
  useFabricAckDraft,
  useFabricAckSignature,
  useFabricProjectEvidence,
} from '@/hooks/use-guardian-fabric';

type FabricTab = 'connections' | 'inbox' | 'outbox' | 'audit' | 'actions';

export default function ConnectionFabric() {
  const { toast } = useToast();
  const [projectId, setProjectId] = useState<number>(1);
  const [pilotId, setPilotId] = useState<string>('pilot-1');
  const [activeTab, setActiveTab] = useState<FabricTab>('connections');

  const { data: statusData, isLoading: isLoadingStatus, error: statusError } = useFabricStatus(projectId);
  const { data: auditData, isLoading: isLoadingAudit, error: auditError } = useFabricAudit(projectId);

  // Mutations
  const mEnroll = useFabricEnrollKey();
  const mRevoke = useFabricRevokeKey();
  const mDiscover = useFabricDiscover();
  const mPin = useFabricPin();
  const mDraft = useFabricCreateDraft();
  const mApprove = useFabricApprove();
  const mSignature = useFabricSignature();
  const mQueue = useFabricQueue();
  const mDispatch = useFabricDispatch();
  const mPollAck = useFabricPollAck();
  const mReplay = useFabricReplay();
  const mAckDraft = useFabricAckDraft();
  const mAckSignature = useFabricAckSignature();
  const mProjectEvidence = useFabricProjectEvidence();

  const handleMutation = async (promise: Promise<any>, successMsg: string) => {
    try {
      await promise;
      toast({ title: 'Success', description: successMsg });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  const connections = statusData?.status || [];
  const envelopes = auditData?.envelopes || [];
  const events = auditData?.events || [];
  const inbound = envelopes.filter((e: any) => e.direction === 'INBOUND');
  const outbound = envelopes.filter((e: any) => e.direction === 'OUTBOUND');

  return (
    <div className="min-h-screen bg-background text-foreground pt-16 font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-md px-6 py-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 text-primary rounded-xl border border-primary/20 shadow-[0_0_20px_rgba(0,0,0,0.1)] shadow-primary/10">
              <Network className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Connection Fabric</h1>
              <p className="text-muted-foreground text-sm flex items-center gap-2 mt-1">
                <Shield className="w-3.5 h-3.5" />
                Protected Operator Workspace — Cryptographically Secure Control Plane
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3 bg-background border border-border rounded-lg p-2 shadow-sm">
            <div className="flex flex-col px-2">
              <label className="text-[10px] uppercase text-muted-foreground font-mono tracking-wider">Project ID</label>
              <input 
                type="number" 
                value={projectId} 
                onChange={e => setProjectId(Number(e.target.value))}
                className="bg-transparent border-none text-sm font-semibold w-16 focus:ring-0 p-0"
              />
            </div>
            <div className="w-px h-8 bg-border"></div>
            <div className="flex flex-col px-2">
              <label className="text-[10px] uppercase text-muted-foreground font-mono tracking-wider">Pilot ID</label>
              <input 
                type="text" 
                value={pilotId} 
                onChange={e => setPilotId(e.target.value)}
                className="bg-transparent border-none text-sm font-semibold w-24 focus:ring-0 p-0"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-border bg-background sticky top-16 z-10">
        <div className="max-w-7xl mx-auto flex overflow-x-auto hide-scrollbar">
          {[
            { id: 'connections', label: 'Connections & Status', icon: Activity },
            { id: 'inbox', label: `Inbox (${inbound.length})`, icon: Inbox },
            { id: 'outbox', label: `Outbox (${outbound.length})`, icon: Send },
            { id: 'actions', label: 'Operations', icon: Code },
            { id: 'audit', label: 'Audit Chain', icon: Database },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as FabricTab)}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
                activeTab === t.id 
                  ? 'border-primary text-primary bg-primary/5' 
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30'
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Connections Tab */}
        {activeTab === 'connections' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Activity className="w-5 h-5 text-primary" /> Active Connections
              </h2>
            </div>
            
            {isLoadingStatus ? (
              <div className="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
                <Loader />
                <span>Loading fabric state...</span>
              </div>
            ) : statusError ? (
              <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive">
                <h3 className="font-semibold flex items-center gap-2 mb-2"><AlertTriangle className="w-5 h-5" /> Status Error</h3>
                <p>{(statusError as Error).message}</p>
              </div>
            ) : connections.length === 0 ? (
              <div className="p-12 rounded-xl border border-dashed border-border flex flex-col items-center gap-4 text-center">
                <Network className="w-12 h-12 text-muted-foreground/30" />
                <div>
                  <h3 className="font-semibold text-lg">No Fabric Connections</h3>
                  <p className="text-muted-foreground text-sm mt-1 max-w-md mx-auto">
                    This project has no active Guardian Connection Fabric partnerships. Use the Operations tab to discover or enroll a partner.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {connections.map((c: any, i: number) => (
                  <div key={i} className="rounded-xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                    <div className={`p-4 border-b ${
                      c.state === 'CONNECTED' ? 'bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-400' :
                      c.state === 'DEGRADED' || c.state === 'INCOMPATIBLE' ? 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' :
                      c.state === 'REVOKED' ? 'bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-400' :
                      'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400'
                    }`}>
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-lg">{c.partnerId}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-background/50 border border-current/20">
                              {c.state}
                            </span>
                            {c.state === 'DEGRADED' && <AlertTriangle className="w-4 h-4 ml-2" />}
                            {c.state === 'INCOMPATIBLE' && <ShieldAlert className="w-4 h-4 ml-2" />}
                            {c.state === 'CONNECTED' && <CheckCircle2 className="w-4 h-4 ml-2" />}
                          </div>
                          <p className="text-sm mt-1 opacity-90">{c.reason}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs uppercase font-mono tracking-wider opacity-70">Next Action</p>
                          <p className="text-sm font-medium mt-0.5">{c.nextOperatorAction}</p>
                        </div>
                      </div>
                    </div>
                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-muted/20">
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Pinned Manifest Digest</p>
                        <p className="text-sm font-mono truncate" title={c.pinnedManifestDigest || 'None'}>
                          {c.pinnedManifestDigest ? c.pinnedManifestDigest.substring(0, 16) + '...' : 'None'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Active Key Fingerprint</p>
                        <p className="text-sm font-mono truncate" title={c.activeKeyFingerprint || 'None'}>
                          {c.activeKeyFingerprint ? c.activeKeyFingerprint.substring(0, 16) + '...' : 'None'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Backlog</p>
                        <p className="text-sm font-medium">
                          {c.pendingInboxCount} In / {c.pendingOutboxCount} Out
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Last Verified Ack</p>
                        <p className="text-sm font-medium">
                          {c.lastVerifiedAckAt ? new Date(c.lastVerifiedAckAt).toLocaleString() : 'Never'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Legacy Relay Warning */}
            <div className="mt-8 rounded-lg bg-muted border border-border p-4 flex gap-3 items-start text-muted-foreground">
              <Info className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground mb-1">Legacy Relay Isolation</p>
                <p>
                  Legacy GP Relay statuses are not shown here. The Connection Fabric relies purely on pinned cryptographic out-of-band discovery and operator verification.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Inbox Tab */}
        {activeTab === 'inbox' && (
          auditError ? (
            <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive mt-6">
              <h3 className="font-semibold flex items-center gap-2 mb-2"><AlertTriangle className="w-5 h-5" /> Audit Error</h3>
              <p>{(auditError as Error).message}</p>
            </div>
          ) : (
          <EnvelopeList 
            envelopes={inbound} 
            title="Inbound Envelopes" 
            icon={Inbox}
            actions={(env) => (
              <div className="flex gap-2 mt-3">
                {env.state === 'ACK_PENDING' && (
                  <AckDraftAction 
                    messageId={env.messageId} 
                    projectId={projectId} 
                    mAckDraft={mAckDraft} 
                    mAckSignature={mAckSignature}
                    handleMutation={handleMutation} 
                  />
                )}
                {env.state === 'ACKNOWLEDGED_RECEIVED' && (
                  <div className="flex gap-2">
                    <AckDraftAction 
                      messageId={env.messageId} 
                      projectId={projectId} 
                      mAckDraft={mAckDraft} 
                      mAckSignature={mAckSignature}
                      handleMutation={handleMutation}
                      forceReview={true} 
                    />
                  </div>
                )}
                {env.state === 'ACKNOWLEDGED_REVIEW' && !env.evidenceProjectionId && (
                  <button
                    onClick={() => handleMutation(mProjectEvidence.mutateAsync({ projectId, messageId: env.messageId }), 'Evidence projected.')}
                    disabled={mProjectEvidence.isPending}
                    className="px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded hover:opacity-90"
                  >
                    Project Candidate Evidence
                  </button>
                )}
                {env.evidenceProjectionId && (
                  <span className="px-3 py-1 bg-green-500/20 text-green-700 dark:text-green-400 text-xs font-semibold rounded flex items-center gap-1 border border-green-500/30">
                    <CheckCircle2 className="w-3.5 h-3.5" /> COLLECTED / Proposed
                  </span>
                )}
              </div>
            )}
          />
          )
        )}

        {/* Outbox Tab */}
        {activeTab === 'outbox' && (
          auditError ? (
            <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive mt-6">
              <h3 className="font-semibold flex items-center gap-2 mb-2"><AlertTriangle className="w-5 h-5" /> Audit Error</h3>
              <p>{(auditError as Error).message}</p>
            </div>
          ) : (
          <EnvelopeList 
            envelopes={outbound} 
            title="Outbound Envelopes" 
            icon={Send}
            actions={(env) => (
              <div className="flex flex-wrap gap-2 mt-3">
                {env.state === 'DRAFT' && (
                  <button
                    onClick={() => handleMutation(mApprove.mutateAsync({ projectId, messageId: env.messageId }), 'Draft approved. Ready for offline signature.')}
                    disabled={mApprove.isPending}
                    className="px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded hover:opacity-90"
                  >
                    Human Approve
                  </button>
                )}
                {env.state === 'HUMAN_APPROVED' && (
                  <AttachSignatureAction 
                    messageId={env.messageId} 
                    projectId={projectId} 
                    mSignature={mSignature} 
                    handleMutation={handleMutation} 
                    preimage={env.canonicalPreimage} 
                  />
                )}
                {env.state === 'SIGNED' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleMutation(mQueue.mutateAsync({ projectId, messageId: env.messageId }), 'Envelope queued.')}
                      disabled={mQueue.isPending}
                      className="px-3 py-1 bg-blue-500 text-white text-xs font-semibold rounded hover:opacity-90"
                    >
                      Queue
                    </button>
                    <button
                      onClick={() => handleMutation(mDispatch.mutateAsync({ projectId, messageId: env.messageId }), 'Envelope dispatched explicitly.')}
                      disabled={mDispatch.isPending}
                      className="px-3 py-1 border border-blue-500 text-blue-500 text-xs font-semibold rounded hover:bg-blue-500/10"
                    >
                      One-Shot Dispatch
                    </button>
                  </div>
                )}
                {(env.state === 'SUBMITTED' || env.state === 'SUBMITTED_UNKNOWN' || env.state === 'ACK_PENDING') && (
                  <button
                    onClick={() => handleMutation(mPollAck.mutateAsync({ projectId, messageId: env.messageId }), 'Polled remote for ack.')}
                    disabled={mPollAck.isPending}
                    className="px-3 py-1 bg-muted-foreground/20 text-foreground text-xs font-semibold rounded hover:bg-muted-foreground/30"
                  >
                    Poll Signed Ack
                  </button>
                )}
                {(env.state === 'REJECTED' || env.state === 'SUBMITTED_UNKNOWN' || env.state === 'ACK_PENDING') && (
                  <button
                    onClick={() => handleMutation(mReplay.mutateAsync({ projectId, messageId: env.messageId }), 'Replay created. Fresh approval required.')}
                    disabled={mReplay.isPending}
                    className="px-3 py-1 border border-border text-xs font-semibold rounded hover:bg-muted"
                  >
                    Replay
                  </button>
                )}
              </div>
            )}
          />
          )
        )}

        {/* Operations Tab */}
        {activeTab === 'actions' && (
          <div className="space-y-8 animate-in fade-in duration-300">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <Code className="w-5 h-5 text-primary" /> Operations
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Partner Discovery & Pin */}
              <div className="bg-card border border-border rounded-xl p-6 space-y-4 shadow-sm">
                <h3 className="font-bold border-b border-border pb-2 flex items-center gap-2">
                  <Network className="w-4 h-4" /> Discovery & Pinning
                </h3>
                <form 
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    try {
                      const res = await mDiscover.mutateAsync({
                        projectId,
                        partnerId: fd.get('partnerId') as string,
                        pilotId,
                      });
                      if (res.state === 'DEGRADED' || res.state === 'INCOMPATIBLE') {
                        let msg = res.error || 'Discovery failed';
                        if (msg.includes('HTTP 404')) {
                           msg = 'Fabric endpoint unavailable (HTTP 404) - partnership site may be online but Fabric is unconfigured.';
                        }
                        toast({ title: `Discovery ${res.state}`, description: msg, variant: 'destructive' });
                      } else {
                        toast({ title: 'Success', description: 'Discovery completed.' });
                      }
                    } catch (err: any) {
                      toast({ title: 'Error', description: err.message, variant: 'destructive' });
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">Partner ID</label>
                    <input name="partnerId" required className="w-full bg-background border border-input rounded p-2 text-sm mt-1 focus:ring-1 focus:ring-primary outline-none" placeholder="guardian-posse" />
                  </div>
                  <button type="submit" disabled={mDiscover.isPending} className="w-full py-2 bg-primary text-primary-foreground font-semibold rounded text-sm hover:opacity-90 transition-opacity">
                    Discover Partner Contract
                  </button>
                </form>

                <div className="pt-4 border-t border-border mt-4">
                  <h4 className="text-sm font-semibold mb-3">Out-of-band Pin</h4>
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      handleMutation(mPin.mutateAsync({
                        projectId, pilotId,
                        partnerId: fd.get('partnerId') as string,
                        manifestDigest: fd.get('manifestDigest') as string,
                        keyFingerprint: fd.get('keyFingerprint') as string,
                      }), 'Contract pinned successfully.');
                    }}
                    className="space-y-3"
                  >
                    <input name="partnerId" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Partner ID" />
                    <input name="manifestDigest" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none font-mono text-xs" placeholder="Manifest Digest (SHA256)" />
                    <input name="keyFingerprint" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none font-mono text-xs" placeholder="Key Fingerprint (SHA256)" />
                    <button type="submit" disabled={mPin.isPending} className="w-full py-2 bg-secondary text-secondary-foreground border border-border font-semibold rounded text-sm hover:bg-secondary/80 transition-colors">
                      Pin Explicitly
                    </button>
                  </form>
                </div>
              </div>

              {/* Key Management */}
              <div className="bg-card border border-border rounded-xl p-6 space-y-4 shadow-sm">
                <h3 className="font-bold border-b border-border pb-2 flex items-center gap-2">
                  <Key className="w-4 h-4" /> Key Enrollment
                </h3>
                <p className="text-xs text-muted-foreground">Only enrol public keys. Private keys must remain offline.</p>
                <form 
                  onSubmit={e => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    handleMutation(mEnroll.mutateAsync({
                      projectId, pilotId,
                      partnerId: fd.get('partnerId') as string,
                      keyId: fd.get('keyId') as string,
                      publicKeyPem: fd.get('publicKeyPem') as string,
                      expiresAt: (fd.get('expiresAt') as string) || undefined,
                    }), 'Public key enrolled.');
                  }}
                  className="space-y-3"
                >
                  <input name="partnerId" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Partner ID" />
                  <input name="keyId" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Key ID (e.g., k-1)" />
                  <textarea name="publicKeyPem" required className="w-full bg-background border border-input rounded p-2 text-xs font-mono focus:ring-1 focus:ring-primary outline-none h-24" placeholder="-----BEGIN PUBLIC KEY-----..." />
                  <input name="expiresAt" type="datetime-local" className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none text-muted-foreground" />
                  <button type="submit" disabled={mEnroll.isPending} className="w-full py-2 bg-primary text-primary-foreground font-semibold rounded text-sm hover:opacity-90 transition-opacity">
                    Enroll Public Key
                  </button>
                </form>

                <div className="pt-4 border-t border-border mt-4">
                  <h4 className="text-sm font-semibold mb-3 text-destructive">Revoke Key</h4>
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      handleMutation(mRevoke.mutateAsync({
                        projectId,
                        partnerId: fd.get('partnerId') as string,
                        keyId: fd.get('keyId') as string,
                      }), 'Key revoked.');
                    }}
                    className="flex gap-2"
                  >
                    <input name="partnerId" required className="flex-1 bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-destructive outline-none" placeholder="Partner ID" />
                    <input name="keyId" required className="w-24 bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-destructive outline-none" placeholder="Key ID" />
                    <button type="submit" disabled={mRevoke.isPending} className="px-4 py-2 bg-destructive/10 text-destructive border border-destructive/20 font-semibold rounded text-sm hover:bg-destructive hover:text-destructive-foreground transition-colors">
                      Revoke
                    </button>
                  </form>
                </div>
              </div>
              
              {/* Draft Creation */}
              <div className="bg-card border border-border rounded-xl p-6 space-y-4 shadow-sm md:col-span-2">
                <h3 className="font-bold border-b border-border pb-2 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4" /> Create Reference-Only Draft
                </h3>
                <form 
                  onSubmit={e => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    handleMutation(mDraft.mutateAsync({
                      projectId, pilotId,
                      recipient: fd.get('recipient') as string,
                      purpose: fd.get('purpose') as string,
                      classification: fd.get('classification') as any,
                      payload: {
                        sha256: fd.get('payloadSha') as string,
                        byteCount: Number(fd.get('payloadBytes')),
                        reference: fd.get('payloadRef') as string,
                      },
                      manifestDigest: fd.get('manifestDigest') as string,
                    }), 'Draft created in outbox.');
                  }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  <div className="space-y-3">
                    <input name="recipient" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Recipient Partner ID" />
                    <input name="purpose" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Purpose" />
                    <select name="classification" className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none">
                      <option value="PUBLIC">PUBLIC</option>
                      <option value="INTERNAL">INTERNAL</option>
                      <option value="CUI">CUI</option>
                    </select>
                    <input name="manifestDigest" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none font-mono text-xs" placeholder="Expected Manifest Digest (SHA256)" />
                  </div>
                  <div className="space-y-3">
                    <div className="p-3 bg-muted rounded border border-border">
                      <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wider">Payload Reference</p>
                      <input name="payloadSha" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none font-mono text-xs mb-2" placeholder="Payload SHA256" />
                      <input name="payloadBytes" type="number" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none mb-2" placeholder="Payload Byte Count" />
                      <input name="payloadRef" required className="w-full bg-background border border-input rounded p-2 text-sm focus:ring-1 focus:ring-primary outline-none" placeholder="Payload Reference URI" />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <button type="submit" disabled={mDraft.isPending} className="w-full py-3 bg-primary text-primary-foreground font-semibold rounded text-sm hover:opacity-90 transition-opacity">
                      Create Draft
                    </button>
                  </div>
                </form>
              </div>

            </div>
          </div>
        )}

        {/* Audit Tab */}
        {activeTab === 'audit' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Database className="w-5 h-5 text-primary" /> Immutable Audit Ledger
              </h2>
              {auditData?.continuity && (
                <div className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-2 ${
                  auditData.continuity.valid ? 'bg-green-500/10 border-green-500/20 text-green-600 dark:text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
                }`}>
                  {auditData.continuity.valid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  CHAIN {auditData.continuity.valid ? 'VALID' : 'BROKEN'}
                </div>
              )}
            </div>

            {isLoadingAudit ? (
              <div className="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
                <Loader />
                <span>Loading ledger...</span>
              </div>
            ) : auditError ? (
              <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive">
                <h3 className="font-semibold flex items-center gap-2 mb-2"><AlertTriangle className="w-5 h-5" /> Audit Error</h3>
                <p>{(auditError as Error).message}</p>
              </div>
            ) : events.length === 0 ? (
              <div className="p-12 rounded-xl border border-dashed border-border text-center text-muted-foreground">
                No events in the ledger.
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-muted text-muted-foreground text-xs uppercase font-mono tracking-wider border-b border-border">
                      <tr>
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Event Type</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Message Ref</th>
                        <th className="px-4 py-3">Digest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {events.map((e: any) => (
                        <tr key={e.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 font-mono text-xs opacity-50">{e.id}</td>
                          <td className="px-4 py-3 whitespace-nowrap opacity-70">{new Date(e.createdAt).toLocaleString()}</td>
                          <td className="px-4 py-3 font-medium text-primary/90">{e.eventType}</td>
                          <td className="px-4 py-3 text-xs opacity-70">{e.actor}</td>
                          <td className="px-4 py-3 font-mono text-xs opacity-70">{e.envelopeMessageId ? e.envelopeMessageId.substring(0, 8) + '...' : '-'}</td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground truncate max-w-[150px]" title={e.eventSha256}>{e.eventSha256}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function Loader() {
  return <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>;
}

// ── Shared Envelope List ───────────────────────────────────────────
function EnvelopeList({ envelopes, title, icon: Icon, actions }: { envelopes: any[], title: string, icon: any, actions: (env: any) => React.ReactNode }) {
  if (envelopes.length === 0) {
    return (
      <div className="animate-in fade-in duration-300">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <Icon className="w-5 h-5 text-primary" /> {title}
        </h2>
        <div className="p-12 rounded-xl border border-dashed border-border text-center text-muted-foreground flex flex-col items-center">
          <Icon className="w-12 h-12 mb-3 opacity-20" />
          <p>No envelopes found.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <Icon className="w-5 h-5 text-primary" /> {title}
      </h2>
      <div className="grid grid-cols-1 gap-4">
        {envelopes.map(e => (
          <div key={e.id} className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
            <div className="p-4 border-b border-border bg-muted/20 flex flex-wrap justify-between items-start gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-sm font-bold">{e.messageId}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-background border border-border text-primary">
                    {e.state}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-secondary/20 text-secondary-foreground">
                    {e.classification}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <span className="font-semibold text-foreground">{e.sender}</span>
                  <ChevronRight className="w-3 h-3 opacity-50" />
                  <span className="font-semibold text-foreground">{e.recipient}</span>
                </p>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>Issued: {new Date(e.issuedAt).toLocaleString()}</p>
                <p className="mt-0.5">Expires: {new Date(e.expiresAt).toLocaleString()}</p>
              </div>
            </div>
            
            <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 font-mono">Context</p>
                <div className="text-sm grid grid-cols-[100px_1fr] gap-x-2 gap-y-1">
                  <span className="opacity-70">Pilot ID:</span> <span className="font-medium">{e.pilotId}</span>
                  <span className="opacity-70">Purpose:</span> <span className="font-medium">{e.purpose}</span>
                  <span className="opacity-70">Sequence:</span> <span className="font-mono">{e.sequence}</span>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 font-mono">Payload Reference</p>
                <div className="text-sm grid grid-cols-[100px_1fr] gap-x-2 gap-y-1">
                  <span className="opacity-70">Digest:</span> <span className="font-mono truncate" title={e.payloadSha256}>{e.payloadSha256?.substring(0, 24)}...</span>
                  <span className="opacity-70">Size:</span> <span>{e.payloadByteCount} bytes</span>
                  <span className="opacity-70">URI:</span> <span className="truncate" title={e.payloadReference}>{e.payloadReference}</span>
                </div>
              </div>
            </div>

            {(e.submissionError || e.discoveryError) && (
              <div className="px-4 py-2 bg-destructive/10 border-t border-destructive/20 text-destructive text-sm flex gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p>{e.submissionError || e.discoveryError}</p>
              </div>
            )}

            <div className="px-4 py-3 bg-muted/10 border-t border-border flex flex-wrap gap-2 items-center justify-between">
              <div className="flex-1">
                {actions(e)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Local Sub-components for specific actions ──────────────────────
function AttachSignatureAction({ messageId, projectId, mSignature, handleMutation, preimage }: any) {
  const [open, setOpen] = useState(false);
  
  if (!open) return (
    <button onClick={() => setOpen(true)} className="px-3 py-1 bg-secondary text-secondary-foreground text-xs font-semibold rounded hover:bg-secondary/80">
      Attach Signature
    </button>
  );

  return (
    <div className="w-full mt-2 p-3 bg-background border border-border rounded-lg shadow-sm">
      <div className="mb-3">
        <p className="text-xs font-semibold text-muted-foreground mb-1">Canonical Preimage (Sign this exact JSON offline):</p>
        <pre className="text-[10px] p-2 bg-muted rounded overflow-x-auto text-muted-foreground border border-border/50">{preimage}</pre>
      </div>
      <form onSubmit={e => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        handleMutation(mSignature.mutateAsync({ projectId, messageId, signature: fd.get('signature') as string }), 'Signature attached.');
        setOpen(false);
      }} className="flex gap-2">
        <input name="signature" required placeholder="Base64URL Signature" className="flex-1 bg-transparent border border-input rounded px-2 py-1 text-xs font-mono" />
        <button type="submit" disabled={mSignature.isPending} className="px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded">Submit</button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1 border border-border text-xs rounded hover:bg-muted">Cancel</button>
      </form>
    </div>
  );
}

function AckDraftAction({ messageId, projectId, mAckDraft, mAckSignature, handleMutation, forceReview }: any) {
  const [open, setOpen] = useState(false);
  const [preimage, setPreimage] = useState<string | null>(null);
  
  if (!open) return (
    <button onClick={() => setOpen(true)} className="px-3 py-1 bg-secondary text-secondary-foreground text-xs font-semibold rounded hover:bg-secondary/80">
      {forceReview ? 'Promote to Review' : 'Create Ack Draft'}
    </button>
  );

  if (preimage) {
    return (
      <div className="w-full mt-2 p-3 bg-background border border-border rounded-lg shadow-sm">
        <div className="mb-3">
          <p className="text-xs font-semibold text-muted-foreground mb-1">Canonical Preimage (Sign this exact JSON offline):</p>
          <pre className="text-[10px] p-2 bg-muted rounded overflow-x-auto text-muted-foreground border border-border/50">{preimage}</pre>
        </div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          await handleMutation(mAckSignature.mutateAsync({ 
            projectId, messageId, signature: fd.get('signature') as string 
          }), 'Ack signature published.');
          setPreimage(null);
          setOpen(false);
        }} className="flex gap-2">
          <input name="signature" required placeholder="Base64URL Signature" className="flex-1 bg-transparent border border-input rounded px-2 py-1 text-xs font-mono" />
          <button type="submit" disabled={mAckSignature?.isPending} className="px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded">Publish</button>
          <button type="button" onClick={() => { setPreimage(null); setOpen(false); }} className="px-3 py-1 border border-border text-xs rounded hover:bg-muted">Cancel</button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full mt-2 p-3 bg-background border border-border rounded-lg shadow-sm">
      <form onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        try {
          const res = await mAckDraft.mutateAsync({ 
            projectId, messageId,
            disposition: fd.get('disposition') as any, 
            reason: (fd.get('reason') as string) || undefined
          });
          setPreimage(res.canonicalPreimage);
          // Don't call handleMutation here because we handle the success explicitly by setting preimage
        } catch (err: any) {
          handleMutation(Promise.reject(err), '');
        }
      }} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <select name="disposition" defaultValue={forceReview ? "ACCEPTED_FOR_REVIEW" : "RECEIVED"} className="bg-transparent border border-input rounded px-2 py-1 text-xs">
            {!forceReview && <option value="RECEIVED">RECEIVED</option>}
            <option value="ACCEPTED_FOR_REVIEW">ACCEPTED FOR REVIEW</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <input name="reason" placeholder="Optional Reason" className="flex-1 bg-transparent border border-input rounded px-2 py-1 text-xs" />
        </div>
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => setOpen(false)} className="px-3 py-1 border border-border text-xs rounded hover:bg-muted">Cancel</button>
          <button type="submit" disabled={mAckDraft.isPending} className="px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded">Draft Ack</button>
        </div>
      </form>
    </div>
  );
}
