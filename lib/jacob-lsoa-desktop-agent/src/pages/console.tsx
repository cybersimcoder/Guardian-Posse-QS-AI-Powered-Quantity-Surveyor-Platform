import { useState, useEffect, useRef } from 'react';
import { Link } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { 
  Activity, ShieldAlert, ShieldCheck, Terminal, Cpu, HardDrive, Server,
  Settings2, Zap, Play, XSquare, CheckSquare, Shield, AlertTriangle, ArrowLeft,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { buildSubjectMessages, retrieveSubjectSources, subjectPack, verifySubjectPack, type SubjectSource } from '@/lib/subject-grounding';
import { JacobCharacter } from '../../../../lib/brand-tokens/src/JacobCharacter';
import { modelDisplayName } from '../../../../desktop/lsoa-agent/src-main/model-display';
import { useJacobCloudAssistant } from '@workspace/jacob-shell';

import AssessmentTrainingPack from "@/components/AssessmentTrainingPack";

  Loader2

const getApiUrl = (path: string) => {
  // Shared API is registered at /api in both preview and production.
  const base = '/api/lsoa';
  return `${base}${path}`;
};

const OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text.slice(0, 240) };
    }
  }
  if (!res.ok) {
    const message = typeof data === 'object' && data && 'error' in data
      ? String((data as { error: unknown }).error)
      : `HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

type ChatMessage = {
  id: string;
  role: 'user' | 'agent';
  content: string;
  timestamp: string;
  sources?: SubjectSource[];
};

type GovernedAction = {
  actionId: string;
  governanceReceiptId: number | null;
  chainHash: string;
  tool: 'zapier.dry_run';
  instruction: string;
  params: {
    app: string;
    event: string;
    mode: 'dry_run';
    dataSummary: string;
  };
  status: 'proposed' | 'executing' | 'executed' | 'denied' | 'error';
  timestamp: string;
};

type SessionResponse = {
  ok: true;
  session: {
    session_id: string;
  };
};

type LsoaModelsResponse = {
  providers: Array<{
    provider: string;
    reachable: boolean;
    models: string[];
  }>;
  anyReachable: boolean;
};

type OllamaChatResponse = {
  message?: { content?: string };
};

type SealResponse = {
  ok: true;
  actionId: string;
  chainHash: string;
  governanceReceiptId: number | null;
};

export default function Console() {
  const cloudAssistant = useJacobCloudAssistant();
  const { toast } = useToast();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [actions, setActions] = useState<GovernedAction[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [selectedModel, setSelectedModel] = useState('');
  const [zapApp, setZapApp] = useState('Slack');
  const [zapEvent, setZapEvent] = useState('Send channel message');
  const [zapSummary, setZapSummary] = useState('');
  const initRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const sessionMutation = useMutation({
    mutationFn: async () => {
      return fetchJson<SessionResponse>(getApiUrl('/session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelProvider: 'local',
          modelName: 'ollama-local',
          modelEndpoint: OLLAMA_BASE_URL,
          cloudFallbackEnabled: false,
          os: navigator.userAgent.toLowerCase().includes('mac') ? 'macos' : 'linux'
        })
      });
    },
    onSuccess: (data) => {
      setSessionId(data.session.session_id);
    },
    onError: () => {
      toast({
        title: "Session Error",
        description: "Could not create a governed session. Actions remain unavailable.",
        variant: "destructive"
      });
    }
  });

  useEffect(() => {
    if (!initRef.current) {
      initRef.current = true;
      sessionMutation.mutate();
    }
  }, []);

  const modelsQuery = useQuery({
    queryKey: ['lsoa-local-ollama-models'],
    queryFn: () => fetchJson<LsoaModelsResponse>(getApiUrl('/models')),
    retry: false,
  });
  const availableModels = modelsQuery.data?.providers
    ?.find(provider => provider.provider === 'ollama' && provider.reachable)
    ?.models ?? [];
  const localModel = availableModels.includes(selectedModel) ? selectedModel : availableModels[0];

  const chatMutation = useMutation({
    mutationFn: async (payload: { instruction: string, localResponse: string }) => {
      if (!sessionId) throw new Error('No session');
      return fetchJson<{ ok: true }>(getApiUrl('/chat'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-lsoa-session-id': sessionId 
        },
        body: JSON.stringify({
          ...payload,
          modelName: localModel ?? 'ollama-local',
          modelProvider: 'local'
        })
      });
    }
  });

  const sealMutation = useMutation({
    mutationFn: async (payload: {
      actionType: 'zap';
      instruction: string;
      resolvedTool: 'zapier.dry_run';
      resolvedParams: GovernedAction['params'];
      idempotencyKey: string;
    }) => {
      if (!sessionId) throw new Error('No session');
      return fetchJson<SealResponse>(getApiUrl('/action/seal'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-lsoa-session-id': sessionId 
        },
        body: JSON.stringify(payload)
      });
    }
  });

  const completeMutation = useMutation({
    mutationFn: async (payload: {
      actionId: string;
      status: 'executed' | 'denied';
      resultSummary: string;
      resultContent: string;
      userConfirmed: boolean;
      modelName: string;
      modelProvider: 'local';
      idempotencyKey: string;
      approvalReference: string;
    }) => {
      if (!sessionId) throw new Error('No session');
      return fetchJson<{ ok: true; status: string }>(getApiUrl('/action/complete'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-lsoa-session-id': sessionId 
        },
        body: JSON.stringify(payload)
      });
    }
  });

  const handleSend = async (text: string) => {
    if (!text.trim() || !sessionId || !localModel || isTyping) return;
    
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text, timestamp: new Date().toISOString() };
    setChat(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      await verifySubjectPack();
      const sources = retrieveSubjectSources(text, subjectPack);
      const local = await fetchJson<OllamaChatResponse>(`${OLLAMA_BASE_URL}/api/chat`, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: localModel,
          stream: false,
          messages: buildSubjectMessages(text, subjectPack, sources),
          options: { temperature: 0.2 },
        }),
      });
      const localResponse = local.message?.content?.trim();
      if (!localResponse) throw new Error('The local model returned no response');
      await chatMutation.mutateAsync({
        instruction: text,
        localResponse
      });

      setChat(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'agent',
        content: localResponse,
        sources,
        timestamp: new Date().toISOString(),
      }]);
    } catch (error) {
      toast({
        title: "Local model unavailable",
        description: error instanceof Error ? error.message : "The local Ollama request failed.",
        variant: "destructive"
      });
    } finally {
      setIsTyping(false);
    }
  };

  const handleCreateDryRun = async () => {
    if (!sessionId || !zapApp.trim() || !zapEvent.trim() || !zapSummary.trim()) return;
    const requestKey = crypto.randomUUID();
    const params: GovernedAction['params'] = {
      app: zapApp.trim(),
      event: zapEvent.trim(),
      mode: 'dry_run',
      dataSummary: zapSummary.trim(),
    };
    try {
      const sealed = await sealMutation.mutateAsync({
        actionType: 'zap',
        instruction: `Validate a Zapier dry-run for ${params.app}: ${params.event}`,
        resolvedTool: 'zapier.dry_run',
        resolvedParams: params,
        idempotencyKey: requestKey,
      });
      setActions(prev => [{
        actionId: sealed.actionId,
        governanceReceiptId: sealed.governanceReceiptId,
        chainHash: sealed.chainHash,
        tool: 'zapier.dry_run',
        instruction: `Validate a Zapier dry-run for ${params.app}: ${params.event}`,
        params,
        status: 'proposed',
        timestamp: new Date().toISOString(),
      }, ...prev]);
      setZapSummary('');
      toast({
        title: "Dry-run sealed",
        description: "Review the exact plan before validating it. No external request has been sent.",
      });
    } catch (error) {
      toast({
        title: "Seal failed",
        description: error instanceof Error ? error.message : "The dry-run could not be sealed.",
        variant: "destructive",
      });
    }
  };

  const handleActionDecision = async (actionId: string, decision: 'executed' | 'denied') => {
    const action = actions.find(a => a.actionId === actionId);
    if (!action || !sessionId) return;

    setActions(prev => prev.map(a => a.actionId === actionId ? { ...a, status: 'executing' } : a));

    try {
      await completeMutation.mutateAsync({
        actionId,
        status: decision,
        resultSummary: decision === 'executed'
          ? 'Zapier dry-run validation completed. No external Zapier request was sent and no Zap was created or fired.'
          : 'Zapier dry-run was vetoed before validation.',
        resultContent: JSON.stringify(action.params),
        userConfirmed: decision === 'executed',
        modelName: localModel ?? 'none',
        modelProvider: 'local',
        idempotencyKey: `dry-run-${decision}`,
        approvalReference: `local-operator-${decision}-${Date.now()}`
      });
      setActions(prev => prev.map(a => a.actionId === actionId ? { ...a, status: decision } : a));
      setChat(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'agent',
        content: decision === 'executed'
          ? `Dry-run validated for ${action.params.app} / ${action.params.event}. No external request was sent.`
          : `Dry-run vetoed for ${action.params.app} / ${action.params.event}.`,
        timestamp: new Date().toISOString(),
      }]);
      toast({
        title: decision === 'executed' ? "Dry-run validated" : "Dry-run vetoed",
        description: decision === 'executed'
          ? "The governed validation receipt was recorded. No live Zap was fired."
          : "The denial was recorded before any external action.",
      });
    } catch (err) {
      setActions(prev => prev.map(a => a.actionId === actionId ? { ...a, status: 'error' } : a));
      toast({
        title: "Sync Error",
        description: err instanceof Error ? err.message : "Failed to sync the decision.",
        variant: "destructive"
      });
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat, isTyping]);

  return (
    <div className="flex flex-col h-[100dvh] bg-background text-foreground font-mono overflow-hidden">
      {/* Background FX */}
      <div className="fixed inset-0 grid-pattern pointer-events-none opacity-50" />
      <div className="fixed inset-0 scanline pointer-events-none" />
      {cloudAssistant && <details className="relative z-10 max-h-[60vh] shrink-0 overflow-auto border-b border-border p-4">
        <summary className="cursor-pointer text-sm font-semibold">Ask Jacob with a governed cloud model</summary>
        <div className="mt-3">{cloudAssistant({ workflow: "jacob", title: "Jacob · Approved cloud questions" })}</div>
      </details>}

      {/* Header */}
      <header className="shrink-0 border-b border-border bg-card/80 backdrop-blur-md p-4 flex flex-wrap items-center justify-between gap-3 z-10 relative">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="text-muted-foreground hover:text-primary transition-colors" data-testid="link-home">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-bold tracking-tight text-primary flex items-center gap-2" data-testid="text-header-title">
              <JacobCharacter pose="wave" size={24} animate={false} shadow={false} alt="" data-testid="img-console-jacob-header" />
              LSOA GOVERNANCE CONSOLE
            </h1>
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Jacob · Local Sovereign Operational Agent // Cockpit</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {!sessionId && sessionMutation.isPending && (
             <Badge variant="outline" className="border-secondary text-secondary bg-secondary/10 rounded-none h-6" data-testid="badge-connecting">
               <Activity className="w-3 h-3 mr-2 animate-pulse" />
               CONNECTING...
             </Badge>
          )}
          {sessionId && (
            <Badge variant="outline" className="border-primary text-primary bg-primary/10 rounded-none h-6 tech-glow" data-testid="badge-live">
              <Activity className="w-3 h-3 mr-2 animate-pulse" />
              LIVE RECORDING
            </Badge>
          )}
        </div>
      </header>

      <AssessmentTrainingPack />
      {/* Main Grid Layout */}
      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 z-10 relative">
        
        {/* Col 1: Status (3 cols) */}
        <div className="hidden md:flex md:col-span-3 flex-col border-r border-border bg-card/30">
          <div className="p-4 border-b border-border bg-card/60">
            <h2 className="text-sm font-semibold text-primary uppercase tracking-widest flex items-center gap-2">
              <Server className="w-4 h-4" /> Telemetry
            </h2>
          </div>
          <ScrollArea className="flex-1 p-5">
            <div className="space-y-8">
              <section>
                <div className="space-y-4 text-sm">
                  <div className="flex justify-between items-center border-b border-border/50 pb-2">
                    <span className="text-muted-foreground">Session ID</span>
                    <span className="font-mono text-xs text-foreground" data-testid="text-session-id">
                      {sessionId ? sessionId.split('-')[0] : '...'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border/50 pb-2">
                    <span className="text-muted-foreground">Local AI Readiness</span>
                    {modelsQuery.isError || !localModel ? (
                      <span className="text-destructive flex items-center gap-1 font-bold" data-testid="status-readiness">
                        <AlertTriangle className="w-3 h-3" /> UNAVAILABLE
                      </span>
                    ) : (
                       <span className="text-primary flex items-center gap-1 font-bold" data-testid="status-readiness">
                         <ShieldCheck className="w-3 h-3" /> ONLINE
                       </span>
                    )}
                  </div>
                  <div className="flex justify-between items-center border-b border-border/50 pb-2">
                    <span className="text-muted-foreground">Cloud Fallback</span>
                    <span className="text-destructive font-bold flex items-center gap-1" data-testid="text-cloud-fallback">
                      <XSquare className="w-3 h-3" /> DISABLED
                    </span>
                  </div>
                </div>
              </section>
              
              <section>
                <h3 className="text-xs font-semibold text-primary/70 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <Cpu className="w-4 h-4" /> Model Config
                </h3>
                <div className="space-y-4 text-sm">
                  <div className="flex justify-between items-center border-b border-border/50 pb-2">
                    <span className="text-muted-foreground">Provider</span>
                    <span className="font-mono text-foreground" data-testid="text-provider">local</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border/50 pb-2">
                    <span className="text-muted-foreground">Model</span>
                     <select aria-label="Local Ollama model" className="bg-background border border-border text-xs max-w-40 p-1"
                       value={localModel ?? ''} disabled={isTyping || !availableModels.length}
                       onChange={event => setSelectedModel(event.target.value)} data-testid="text-model">
                       {!availableModels.length && <option value="">not detected</option>}
                       {availableModels.map(model => <option key={model} value={model}>{modelDisplayName(model)}</option>)}
                     </select>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-4" data-testid="subject-grounding-disclosure">
                  Local reference grounding: {subjectPack.sources.length} curated excerpts, pack {subjectPack.packVersion}.
                  Not full regulatory text or model training. No customer files are added.
                </p>
              </section>
            </div>
          </ScrollArea>
          
          <div className="shrink-0 p-4 bg-background border-t border-border mt-auto">
            <div className="bg-destructive/10 border border-destructive p-3 text-xs text-destructive-foreground">
              <p className="flex gap-2 items-start" data-testid="text-disclosure">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                This workspace console logs actions for governance. A native runtime is required for execution.
              </p>
            </div>
          </div>
        </div>

        {/* Col 2: Operator Chat (5 cols) */}
        <div className="md:col-span-5 flex flex-col border-r border-border bg-background/50 relative">
          <div className="shrink-0 p-4 border-b border-border bg-card/40 flex items-center justify-between backdrop-blur-sm">
            <h2 className="text-sm font-semibold text-primary uppercase tracking-widest flex items-center gap-2">
              <Terminal className="w-4 h-4" /> Operator Command
            </h2>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-6" ref={scrollRef}>
            {chat.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground space-y-4" data-testid="console-jacob-empty">
                 <JacobCharacter pose="wave" size={96} shadow={false} />
                 <p className="text-sm opacity-70">Awaiting a local-model instruction.</p>
                 <p className="text-xs opacity-50 max-w-xs text-center">Jacob here. This web console is for planning only; the native app is where approved actions run.</p>
              </div>
            ) : (
              chat.map(msg => (
                <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[85%] p-3 border ${
                    msg.role === 'user' 
                      ? 'bg-secondary/10 border-secondary/30 text-secondary-foreground shadow-[0_0_15px_-3px_hsl(var(--secondary)/0.2)]' 
                      : 'bg-primary/5 border-primary/20 text-foreground shadow-[0_0_15px_-3px_hsl(var(--primary)/0.1)]'
                  }`} data-testid={`chat-msg-${msg.role}-${msg.id}`}>
                    <div className={`text-[10px] uppercase opacity-50 mb-2 flex items-center gap-1 ${
                      msg.role === 'user' ? 'text-secondary-foreground justify-end' : 'text-primary'
                    }`}>
                      {msg.role === 'user' ? 'Operator' : 'Agent'} // {new Date(msg.timestamp).toLocaleTimeString()}
                    </div>
                    <div className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    {msg.sources && (
                      <details className="mt-3 border-t border-border pt-2 text-xs" data-testid="chat-reference-sources">
                        <summary className="cursor-pointer">Reference context supplied ({msg.sources.length})</summary>
                        <p className="text-muted-foreground my-2">Retrieved context is not proof that the answer is correct or that each source was used.</p>
                        {!msg.sources.length && <p>No relevant curated source retrieved.</p>}
                        {msg.sources.map(source => (
                          <div key={source.sourceId} className="my-3 space-y-1">
                            <p className="font-semibold">[{source.sourceId}] {source.sourceTitle}</p>
                            <p>{source.citation} — {source.versionOrStatus}</p>
                            <p>{source.contentExcerpt}</p>
                            <p className="break-all text-muted-foreground">SHA-256: {source.sourceHash}</p>
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                </div>
              ))
            )}
            
            {isTyping && (
              <div className="flex flex-col items-start">
                 <div className="max-w-[80%] p-3 border bg-primary/5 border-primary/20 text-foreground flex items-center gap-3">
                   <div className="flex gap-1">
                     <span className="w-1.5 h-1.5 bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
                     <span className="w-1.5 h-1.5 bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
                     <span className="w-1.5 h-1.5 bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
                   </div>
                   <span className="text-xs text-primary uppercase font-bold tracking-widest">Synthesizing...</span>
                 </div>
              </div>
            )}
          </div>
          
          <div className="shrink-0 p-4 border-t border-border bg-card/60 backdrop-blur-sm">
            <form onSubmit={(e) => { e.preventDefault(); handleSend(input); }} className="flex gap-3">
              <Input 
                value={input} 
                onChange={e => setInput(e.target.value)}
                placeholder={localModel ? "Ask the local Ollama model..." : "Start Ollama with at least one model to enable chat"}
                className="rounded-none border-primary/30 bg-background/50 focus-visible:ring-primary focus-visible:border-primary font-mono h-12"
                disabled={!sessionId || !localModel || isTyping}
                data-testid="input-command"
              />
              <Button 
                type="submit" 
                disabled={!sessionId || !localModel || !input.trim() || isTyping}
                className="rounded-none bg-primary text-primary-foreground hover:bg-primary/80 h-12 px-6"
                data-testid="button-send-command"
              >
                <Play className="w-5 h-5" />
              </Button>
            </form>
          </div>
        </div>

        {/* Col 3: Action Deck (4 cols) */}
        <div className="md:col-span-4 flex flex-col bg-card/30 relative">
          <div className="shrink-0 p-4 border-b border-border bg-card/40 flex items-center justify-between backdrop-blur-sm">
            <h2 className="text-sm font-semibold text-primary uppercase tracking-widest flex items-center gap-2">
              <Zap className="w-4 h-4" /> Action Deck
            </h2>
          </div>

          <div className="shrink-0 p-4 border-b border-border bg-background/60 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                value={zapApp}
                onChange={event => setZapApp(event.target.value)}
                placeholder="Target app"
                className="rounded-none bg-card/50"
                data-testid="input-zapier-app"
              />
              <Input
                value={zapEvent}
                onChange={event => setZapEvent(event.target.value)}
                placeholder="Event"
                className="rounded-none bg-card/50"
                data-testid="input-zapier-event"
              />
            </div>
            <Input
              value={zapSummary}
              onChange={event => setZapSummary(event.target.value)}
              placeholder="Data summary only — do not enter secrets or payload contents"
              className="rounded-none bg-card/50"
              data-testid="input-zapier-summary"
            />
            <Button
              type="button"
              onClick={handleCreateDryRun}
              disabled={!sessionId || !zapApp.trim() || !zapEvent.trim() || !zapSummary.trim() || sealMutation.isPending}
              className="w-full rounded-none bg-secondary text-secondary-foreground hover:bg-secondary/90"
              data-testid="button-seal-zapier-dry-run"
            >
              {sealMutation.isPending
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : <ShieldCheck className="w-4 h-4 mr-2" />}
              Seal Zapier dry-run
            </Button>
            <p className="text-[10px] text-muted-foreground leading-relaxed" data-testid="text-zapier-dry-run-disclosure">
              This validates and receipts an intended app/event only. It does not contact Zapier, create a Zap, or fire an action.
            </p>
          </div>
          
          <ScrollArea className="flex-1 p-4">
            {actions.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center py-20 text-muted-foreground opacity-50 space-y-4">
                 <HardDrive className="w-12 h-12" />
                 <p className="text-sm text-center px-4">No governed actions synthesized.</p>
              </div>
            ) : (
              <div className="space-y-4 pb-4">
                {actions.map(action => (
                  <div key={action.actionId} className="border border-border bg-background/80 backdrop-blur flex flex-col shadow-lg" data-testid={`card-action-${action.actionId}`}>
                     
                     <div className="p-3 border-b border-border/50 flex justify-between items-center bg-card/50">
                       <Badge variant="outline" className={`rounded-none tracking-widest text-[10px] ${
                         action.status === 'proposed' ? 'border-secondary text-secondary bg-secondary/10' : 
                          action.status === 'executed' ? 'border-primary text-primary bg-primary/10' :
                          action.status === 'executing' ? 'border-blue-400 text-blue-300 bg-blue-500/10' :
                         'border-destructive text-destructive bg-destructive/10'
                       }`}>
                         {action.status.toUpperCase()}
                       </Badge>
                        <span className="text-[10px] text-muted-foreground font-mono" data-testid={`text-action-id-${action.actionId}`}>
                          ID:{action.actionId.split('-')[0]}
                       </span>
                     </div>
                     
                     <div className="p-4 space-y-4">
                       <div>
                         <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                           <Settings2 className="w-4 h-4 text-primary" />
                           {action.tool}
                         </h3>
                         <p className="text-xs text-muted-foreground mt-1 bg-muted/30 p-2 border-l-2 border-primary/50">
                           {action.instruction}
                         </p>
                       </div>

                       <div className="bg-card p-3 border border-border/50 text-xs font-mono overflow-x-auto relative group">
                         <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-primary/50 to-transparent" />
                         <div className="text-primary/70 mb-2 flex items-center justify-between">
                           <span>// ZAPIER DRY-RUN PARAMS</span>
                           <Zap className="w-3 h-3" />
                         </div>
                         <pre className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                           {JSON.stringify(action.params, null, 2)}
                         </pre>
                       </div>

                       {action.status === 'proposed' && (
                         <div className="grid grid-cols-2 gap-3 pt-2">
                           <Button 
                             variant="outline" 
                             className="rounded-none border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors"
                              onClick={() => handleActionDecision(action.actionId, 'denied')}
                              data-testid={`button-deny-${action.actionId}`}
                           >
                             <XSquare className="w-4 h-4 mr-2" /> VETO
                           </Button>
                           <Button 
                             className="rounded-none bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                              onClick={() => handleActionDecision(action.actionId, 'executed')}
                              data-testid={`button-approve-${action.actionId}`}
                           >
                              <CheckSquare className="w-4 h-4 mr-2" /> VALIDATE
                           </Button>
                         </div>
                       )}
                     </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>
        
      </main>
    </div>
  );
}
