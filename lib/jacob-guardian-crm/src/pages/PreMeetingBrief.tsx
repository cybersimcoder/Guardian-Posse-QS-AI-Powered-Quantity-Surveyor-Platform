import { useState, useEffect, useRef, useCallback } from "react";
import { useListCrmContacts } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { crmFetch } from "@/lib/crm-api";
import {
  Loader2, Zap, Shield, AlertTriangle, CheckCircle2,
  ChevronRight, Users, MessageSquare, ExternalLink, Lock,
  Building2, Target, TrendingUp, FileText, Mail, Globe,
  BarChart3, ChevronDown, ChevronUp, Database, RefreshCw,
  AlertCircle, Info,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface BuyingTrigger { trigger: string; urgency: "Critical" | "High" | "Medium"; rationale: string }
interface TalkingPoint  { point: string; evidence: string }

interface BriefData {
  executiveSummary: string;
  companyOverview: string;
  brandThemes: string[];
  regulatoryExposure: string[];
  buyingTriggers: BuyingTrigger[];
  painPoints: string[];
  talkingPoints: TalkingPoint[];
  gpFitScore: number;
  gpFitRationale: string;
  openingQuestion: string;
}

interface CrmplReceipt {
  tag: string;
  receiptHash: string;
  contactId: number;
  companyDomain: string;
  fieldsAccessed: string[];
  aiModel: string;
  generatedAt: string;
  govCoSig: string;
  description: string;
}

interface HunterEmail {
  firstName?: string;
  lastName?: string;
  position?: string;
  email?: string;
  confidence?: number;
  linkedinUrl?: string | null;
}

interface HunterDomain {
  organization?: string | null;
  pattern?: string | null;
  total?: number | null;
  department?: Record<string, number> | null;
  emails?: HunterEmail[];
}

interface HunterVerify {
  result?: string | null;
  score?: number | null;
  mxRecords?: boolean | null;
  smtpCheck?: boolean | null;
  acceptAll?: boolean | null;
  disposable?: boolean | null;
  webmail?: boolean | null;
}

interface HunterData {
  skipped?: boolean;
  reason?: string;
  domain?: HunterDomain | null;
  verify?: HunterVerify | null;
}

interface BriefResult {
  contact: { id: number; firstName: string; lastName: string; company?: string; title?: string; stage: string };
  brief: BriefData;
  hunterData?: HunterData;
  crmplReceipt: CrmplReceipt;
}

interface ScanPayload {
  source: string;
  riskScore: number;
  overallPosture: string;
  findings: Array<{ standardId: string; standardName: string; status: "pass"|"warn"|"fail"; finding: string; recommendation?: string }>;
  passCount: number;
  failCount: number;
  warnCount: number;
  summary?: string;
  scannedAt: string;
}

interface ComplianceScanActivity {
  id: number;
  subject: string;
  body: string;
  outcome: string | null;
  createdAt: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const URGENCY_COLOR: Record<string, string> = {
  Critical: "text-red-400 border-red-700/40 bg-red-900/20",
  High:     "text-orange-400 border-orange-700/40 bg-orange-900/20",
  Medium:   "text-yellow-400 border-yellow-700/40 bg-yellow-900/20",
};

function fitColor(score: number) {
  if (score >= 80) return "text-emerald-400";
  if (score >= 60) return "text-yellow-400";
  return "text-red-400";
}

// ── Raw Intelligence Panel ────────────────────────────────────────────────────

const VERIFY_COLOR: Record<string, string> = {
  deliverable:   "text-emerald-400",
  risky:         "text-yellow-400",
  undeliverable: "text-red-400",
};

function RawIntelPanel({ hunterData }: { hunterData?: HunterData }) {
  const [open, setOpen] = useState(false);

  const hasHunter = hunterData && !hunterData.skipped && (hunterData.domain || hunterData.verify);

  return (
    <div className="border border-border/40 bg-card/20">
      {/* Header — always visible */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-card/40 transition-colors"
      >
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
          <Database className="w-3.5 h-3.5" />
          Raw Intelligence Data
          <span className="ml-2 flex items-center gap-1.5">
            {hasHunter && (
              <span className="px-1.5 py-0.5 rounded-sm bg-emerald-900/40 border border-emerald-700/30 text-emerald-400 text-[9px] font-mono">
                HUNTER.IO ✓
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded-sm bg-border/40 text-muted-foreground/50 text-[9px] font-mono">
              APOLLO · pending key
            </span>
          </span>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/50" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/50" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-border/30">

          {/* Hunter.io domain intelligence */}
          {hasHunter && hunterData.domain && (
            <div className="space-y-3 pt-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-400/80">
                <Globe className="w-3 h-3" />
                Hunter.io · Domain Search
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  ["Organization", hunterData.domain.organization ?? "—"],
                  ["Email Pattern", hunterData.domain.pattern ?? "—"],
                  ["Employees Found", hunterData.domain.total != null ? String(hunterData.domain.total) : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="border border-border/40 bg-background/40 px-3 py-2">
                    <div className="text-[9px] font-mono text-muted-foreground/60 uppercase mb-0.5">{k}</div>
                    <div className="text-xs font-mono text-foreground">{v}</div>
                  </div>
                ))}
              </div>

              {/* Department breakdown */}
              {hunterData.domain.department && Object.keys(hunterData.domain.department).length > 0 && (
                <div>
                  <div className="flex items-center gap-2 text-[9px] font-mono text-muted-foreground/60 uppercase mb-2">
                    <BarChart3 className="w-3 h-3" /> Department Breakdown
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(hunterData.domain.department)
                      .filter(([, v]) => v > 0)
                      .sort(([, a], [, b]) => b - a)
                      .map(([dept, count]) => (
                        <span key={dept} className="text-[10px] font-mono px-2 py-0.5 border border-border/40 bg-card/40 text-muted-foreground">
                          {dept} <span className="text-primary/70">{count}</span>
                        </span>
                      ))}
                  </div>
                </div>
              )}

              {/* Sample contacts from domain */}
              {hunterData.domain.emails && hunterData.domain.emails.length > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-muted-foreground/60 uppercase mb-2">Sample Contacts at Domain</div>
                  <div className="space-y-1">
                    {hunterData.domain.emails.map((e, i) => (
                      <div key={i} className="flex items-center gap-3 text-[10px] font-mono border-b border-border/20 pb-1">
                        <span className="text-foreground/80">{e.firstName} {e.lastName}</span>
                        {e.position && <span className="text-muted-foreground/60">{e.position}</span>}
                        {e.email && <span className="text-primary/70">{e.email}</span>}
                        {e.confidence != null && <span className="ml-auto text-muted-foreground/50">{e.confidence}% conf</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Hunter.io email verification */}
          {hasHunter && hunterData.verify && (
            <div className="space-y-2 pt-2 border-t border-border/20">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-400/80">
                <Mail className="w-3 h-3" />
                Hunter.io · Email Verification
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  ["Status", <span className={`font-bold ${VERIFY_COLOR[hunterData.verify.result ?? ""] ?? "text-muted-foreground"}`}>{hunterData.verify.result ?? "—"}</span>],
                  ["Confidence", hunterData.verify.score != null ? `${hunterData.verify.score}%` : "—"],
                  ["MX Records", hunterData.verify.mxRecords == null ? "—" : hunterData.verify.mxRecords ? "✓" : "✗"],
                  ["SMTP Check", hunterData.verify.smtpCheck == null ? "—" : hunterData.verify.smtpCheck ? "✓" : "✗"],
                  ["Accept All", hunterData.verify.acceptAll == null ? "—" : hunterData.verify.acceptAll ? "yes" : "no"],
                  ["Disposable", hunterData.verify.disposable == null ? "—" : hunterData.verify.disposable ? "yes" : "no"],
                  ["Webmail", hunterData.verify.webmail == null ? "—" : hunterData.verify.webmail ? "yes" : "no"],
                ].map(([k, v]) => (
                  <div key={String(k)} className="border border-border/40 bg-background/40 px-3 py-2">
                    <div className="text-[9px] font-mono text-muted-foreground/60 uppercase mb-0.5">{k}</div>
                    <div className="text-xs font-mono">{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hunter skipped / key not set */}
          {hunterData?.skipped && (
            <p className="text-[10px] font-mono text-muted-foreground/50 pt-3">
              Hunter.io: {hunterData.reason ?? "skipped"}
            </p>
          )}

          {/* Apollo stub */}
          <div className="border border-border/30 bg-card/10 px-4 py-3 flex items-start gap-3 mt-2">
            <Database className="w-3.5 h-3.5 text-muted-foreground/30 mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">Apollo.io · Pending</div>
              <p className="text-[10px] text-muted-foreground/40 font-mono">
                Add <code className="text-primary/40">APOLLO_API_KEY</code> to unlock verified person profiles,
                employment history, company funding stage, tech stack, and revenue range — all fed directly into the AI brief.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Compliance Posture Signal ─────────────────────────────────────────────────

function postureColor(posture: string) {
  if (posture === "critical") return "text-red-400";
  if (posture === "high")     return "text-orange-400";
  if (posture === "medium")   return "text-yellow-400";
  return "text-emerald-400";
}

function postureBarColor(score: number) {
  if (score >= 75) return "bg-red-500";
  if (score >= 50) return "bg-yellow-500";
  return "bg-emerald-500";
}

function CompliancePostureSignal({ contactId }: { contactId: number }) {
  const [scan, setScan] = useState<ScanPayload | null>(null);
  const [scannedAt, setScannedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const scanOperation = useRef(0);
  useEffect(() => () => { requestId.current++; scanOperation.current++; }, [contactId]);
  useEffect(() => {
    setScan(null);
    setScannedAt(null);
    setError(null);
  }, [contactId]);

  const loadLatest = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${contactId}/compliance-scans`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const scans = await res.json() as ComplianceScanActivity[];
      if (!Array.isArray(scans)) throw new Error("Invalid compliance scan history response.");
      if (scans.length > 0) {
        const payload = JSON.parse(scans[0].body) as ScanPayload;
        if (currentRequest === requestId.current) {
          setScan(payload);
          setScannedAt(scans[0].createdAt);
        }
      }
    } catch (e) {
      if (currentRequest === requestId.current) setError(e instanceof Error ? e.message : "Failed to load scans");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [contactId]);

  useEffect(() => { loadLatest(); }, [loadLatest]);

  const runScan = async () => {
    const currentRequest = ++scanOperation.current;
    setScanning(true);
    setError(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${contactId}/compliance-scan`, { method: "POST" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      if (currentRequest === scanOperation.current) await loadLatest();
    } catch (e) {
      if (currentRequest === scanOperation.current) setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      if (currentRequest === scanOperation.current) setScanning(false);
    }
  };

  if (loading) return (
    <div className="border border-border/40 bg-card/20 p-3 text-xs font-mono text-primary animate-pulse flex items-center gap-2">
      <Shield className="w-3.5 h-3.5 shrink-0" /> Loading compliance posture…
    </div>
  );

  return (
    <div className="border border-border/40 bg-card/20 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
          <Shield className="w-3.5 h-3.5" /> GP Compliance Posture
          <span className="text-[9px] text-muted-foreground/50 normal-case">via gpcybersecurity.com</span>
        </div>
        <button
          onClick={runScan}
          disabled={scanning}
          className="flex items-center gap-1 text-[10px] font-mono border border-border/50 px-2 py-1 hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40"
        >
          {scanning ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          {scanning ? "Scanning…" : scan ? "Re-scan" : "Run Scan"}
        </button>
      </div>

      {error && (
        <div className="text-[10px] text-red-400 font-mono flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" /> {error}
        </div>
      )}

      {!scan && !error && !scanning && (
        <p className="text-xs text-muted-foreground font-mono">
          No compliance scan on record. Click "Run Scan" to assess CMMC / NIST 800-171 posture.
        </p>
      )}

      {scan && (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 text-[10px] font-mono">
            <div className="col-span-3 sm:col-span-1 border-b sm:border-b-0 sm:border-r border-border/30 pb-2 sm:pb-0 sm:pr-2 mb-1 sm:mb-0">
              <div className="text-muted-foreground/50 uppercase mb-0.5">Risk Score</div>
              <div className={`text-lg font-bold ${postureColor(scan.overallPosture)}`}>{scan.riskScore}</div>
            </div>
            <div>
              <div className="text-muted-foreground/50 uppercase mb-0.5">Posture</div>
              <div className={`font-bold uppercase ${postureColor(scan.overallPosture)}`}>{scan.overallPosture}</div>
            </div>
            <div>
              <div className="text-emerald-400/70 uppercase mb-0.5">Pass</div>
              <div className="font-bold text-emerald-400">{scan.passCount}</div>
            </div>
            <div>
              <div className="text-red-400/70 uppercase mb-0.5">Fail</div>
              <div className="font-bold text-red-400">{scan.failCount}</div>
            </div>
          </div>

          <div className="h-1.5 w-full bg-muted overflow-hidden">
            <div className={`h-full transition-all duration-500 ${postureBarColor(scan.riskScore)}`} style={{ width: `${scan.riskScore}%` }} />
          </div>

          {scan.summary && (
            <p className="text-xs text-muted-foreground border-l-2 border-primary/30 pl-3 leading-relaxed italic">
              {scan.summary}
            </p>
          )}

          {/* Top failing findings as talking points */}
          {scan.findings.filter(f => f.status === "fail").slice(0, 3).map((f, i) => (
            <div key={i} className="flex items-start gap-2 text-[10px] font-mono border-b border-border/20 pb-1">
              <AlertTriangle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-muted-foreground/60 uppercase mr-1">{f.standardId}</span>
                <span className="text-muted-foreground">{f.finding}</span>
              </div>
            </div>
          ))}

          {scannedAt && (
            <div className="text-[9px] font-mono text-muted-foreground/40">
              Scanned {new Date(scannedAt).toLocaleString()} · source: gpcybersecurity.com
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function PreMeetingBrief() {
  const { data: contacts, isLoading: contactsLoading } = useListCrmContacts({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BriefResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoTriggered = useRef(false);
  const briefRequest = useRef(0);

  useEffect(() => {
    briefRequest.current++;
    setLoading(false);
  }, [selectedId]);

  // Read contactId from URL search params and auto-select + auto-generate
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get("contactId");
    if (idParam) {
      const id = parseInt(idParam, 10);
      if (!isNaN(id)) setSelectedId(id);
    }
  }, []);

  const selectedContact = contacts?.find(c => c.id === selectedId) ?? null;

  const generateBrief = useCallback(async (idOverride?: number) => {
    const id = idOverride ?? selectedId;
    if (!id) return;
    const currentRequest = ++briefRequest.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${id}/brief`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      const data = await res.json() as BriefResult;
      if (currentRequest === briefRequest.current) setResult(data);
    } catch (e) {
      if (currentRequest === briefRequest.current) setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      if (currentRequest === briefRequest.current) setLoading(false);
    }
  }, [selectedId]);

  // Once contacts load and a contact is pre-selected, auto-generate the brief once
  useEffect(() => {
    if (!contactsLoading && selectedId && contacts?.some(c => c.id === selectedId) && !autoTriggered.current) {
      autoTriggered.current = true;
      generateBrief(selectedId);
    }
  }, [contactsLoading, selectedId, contacts, generateBrief]);

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start justify-between flex-shrink-0 gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pre-Meeting Intelligence</h1>
          <p className="text-sm text-muted-foreground font-mono">CRMPL-CR · DATA-PRIVACY ATTESTED · GOV^RND SIGNED</p>
        </div>
        <div className="text-xs font-mono border border-primary/30 px-2 py-1 text-primary bg-primary/5 w-full sm:w-auto text-center sm:text-left">
          GP-#1245 · FAM-CRM
        </div>
      </div>

      {/* Contact selector */}
      <div className="bg-card/40 border border-border/60 p-5 space-y-4 flex-shrink-0">
        <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
          Select Contact / Lead
        </p>

        {contactsLoading ? (
          <div className="text-xs font-mono text-primary animate-pulse">LOADING REGISTRY...</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
            {contacts?.map(c => (
              <button
                key={c.id}
                onClick={() => { setSelectedId(c.id); setResult(null); setError(null); }}
                className={`text-left px-3 py-2.5 border text-sm transition-colors ${
                  selectedId === c.id
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/50 bg-background/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <div className="font-medium">{c.firstName} {c.lastName}</div>
                <div className="text-xs font-mono opacity-70">{c.company ?? "—"} · {c.stage}</div>
              </button>
            ))}
          </div>
        )}

        {/* Or manual entry hint */}
        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs text-muted-foreground font-mono">
            Contact not listed?{" "}
            <Link href="/contacts" className="text-primary underline underline-offset-2 hover:text-primary/80">
              Initialize contact first →
            </Link>
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
          <Button
            onClick={() => generateBrief()}
            disabled={!selectedId || loading}
            className="font-mono rounded-none gap-2 min-h-[44px] w-full sm:w-auto"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            {loading ? "GENERATING BRIEF..." : "GENERATE INTELLIGENCE BRIEF"}
          </Button>
          {selectedContact && !loading && (
            <span className="text-xs font-mono text-muted-foreground">
              {selectedContact.firstName} {selectedContact.lastName} · {selectedContact.company}
            </span>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="border border-red-700/40 bg-red-900/20 p-4 text-sm text-red-400 font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {/* Brief result */}
      {result && (
        <div className="flex-1 overflow-y-auto space-y-5 pb-4">
          {/* Identity bar */}
          <div className="border border-primary/30 bg-primary/5 p-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="font-bold text-lg">{result.contact.firstName} {result.contact.lastName}</div>
              <div className="text-sm text-muted-foreground font-mono">
                {result.contact.title ?? "—"} · {result.contact.company ?? "—"} · stage: {result.contact.stage}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className={`text-3xl font-bold font-mono ${fitColor(result.brief.gpFitScore)}`}>
                {result.brief.gpFitScore}
              </div>
              <div className="text-xs text-muted-foreground font-mono">GP FIT<br/>SCORE</div>
            </div>
          </div>

          {/* GP Fit rationale */}
          <p className="text-sm text-muted-foreground italic border-l-2 border-primary/40 pl-3 leading-relaxed">
            {result.brief.gpFitRationale}
          </p>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Executive Summary */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <Target className="w-3.5 h-3.5" /> Executive Summary
              </div>
              <p className="text-sm leading-relaxed">{result.brief.executiveSummary}</p>
            </div>

            {/* Company Overview */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <Building2 className="w-3.5 h-3.5" /> Company Overview
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{result.brief.companyOverview}</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Brand Themes */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <TrendingUp className="w-3.5 h-3.5" /> Brand Themes
              </div>
              <ul className="space-y-1">
                {result.brief.brandThemes.map((t, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ChevronRight className="w-3 h-3 shrink-0 text-primary/50" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Regulatory Exposure */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <Shield className="w-3.5 h-3.5" /> Regulatory Exposure
              </div>
              <ul className="space-y-1">
                {result.brief.regulatoryExposure.map((r, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs font-mono text-emerald-400/80">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Buying Triggers */}
          <div className="border border-border/50 bg-card/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
              <AlertTriangle className="w-3.5 h-3.5" /> Active Buying Triggers
            </div>
            <div className="space-y-2">
              {result.brief.buyingTriggers.map((bt, i) => (
                <div key={i} className={`border px-3 py-2.5 ${URGENCY_COLOR[bt.urgency]}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">{bt.trigger}</span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 border shrink-0 ${URGENCY_COLOR[bt.urgency]}`}>
                      {bt.urgency}
                    </span>
                  </div>
                  <p className="text-xs mt-1 opacity-80">{bt.rationale}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Pain Points */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <FileText className="w-3.5 h-3.5" /> Pain Points GP Solves
              </div>
              <ul className="space-y-1.5">
                {result.brief.painPoints.map((p, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary/50" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            {/* Talking Points */}
            <div className="border border-border/50 bg-card/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                <MessageSquare className="w-3.5 h-3.5" /> Talking Points
              </div>
              <div className="space-y-3">
                {result.brief.talkingPoints.map((tp, i) => (
                  <div key={i} className="space-y-0.5">
                    <p className="text-sm font-medium">{tp.point}</p>
                    <p className="text-xs text-muted-foreground font-mono">{tp.evidence}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Opening Question */}
          <div className="border border-primary/30 bg-primary/5 p-4">
            <div className="text-xs font-mono uppercase tracking-wider text-primary mb-2">
              Opening Discovery Question
            </div>
            <p className="text-base font-medium italic">"{result.brief.openingQuestion}"</p>
          </div>

          {/* ── GP Compliance Posture Signal ──────────────────────────── */}
          <CompliancePostureSignal contactId={result.contact.id} />

          {/* ── Raw Intelligence Data ─────────────────────────────────── */}
          <RawIntelPanel hunterData={result.hunterData} />

          {/* Action row */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/contacts/${result.contact.id}`}
              className="flex items-center gap-1.5 px-4 py-2 border border-border/60 text-sm font-mono hover:border-primary/50 hover:text-primary transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              View Contact Record
            </Link>
            <a
              href="/guardian-crm/activities"
              className="flex items-center gap-1.5 px-4 py-2 border border-border/60 text-sm font-mono hover:border-primary/50 hover:text-primary transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Log Meeting Activity
            </a>
            <a
              href="/pq-messenger"
              className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground text-sm font-mono hover:bg-primary/90 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              Start Secure Meeting
            </a>
          </div>

          {/* CRMPL-CR Receipt */}
          <div className="border border-border/40 bg-card/20 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
              <Lock className="w-3.5 h-3.5" />
              {result.crmplReceipt.tag} — CRM Privacy Leak Prevention Receipt
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{result.crmplReceipt.description}</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1">
              {[
                ["Receipt Hash", result.crmplReceipt.receiptHash.slice(0, 24) + "…"],
                ["AI Model", result.crmplReceipt.aiModel],
                ["Company Domain", result.crmplReceipt.companyDomain || "—"],
                ["Generated At", new Date(result.crmplReceipt.generatedAt).toLocaleString()],
                ["Fields Accessed", result.crmplReceipt.fieldsAccessed.join(", ")],
                ["Gov Co-Sig", result.crmplReceipt.govCoSig],
              ].map(([k, v]) => (
                <div key={k} className="col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-mono text-muted-foreground/60 uppercase">{k}: </span>
                  <span className="text-[10px] font-mono text-muted-foreground">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
