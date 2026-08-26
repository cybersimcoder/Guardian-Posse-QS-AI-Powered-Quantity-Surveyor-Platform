/**
 * FAM-PQR — Post-Quantum Key Rotation Panel
 * GP-#2150–#2159 · Patent GP-NP-126 (preparing)
 *
 * End-to-end ML-KEM-768 key rotation ceremony UI.
 * Closes the "ML-KEM-768 architecture-ready" note from FAM-FCC FCCB.
 *
 * Ceremony flow shown as a stepper:
 *   1. Generate  — PQRB: Hub mints next-epoch key pair
 *   2. Distribute — PQRC: new public key pushed to Pi fleet via FCC
 *   3. Adopt     — PQRD: Pi nodes confirm key adoption
 *   4. Complete  — PQRG+PQRE: health gate + old key archived + PQ seal
 *
 * Tabs: Ceremony · Epochs · Schedule · Adoptions · Audit Log
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type EpochStatus = "pending" | "distributing" | "active" | "archived";

interface KeyEpoch {
  epoch: number;
  pk_fingerprint: string;
  alg: string;
  status: EpochStatus;
  generated_at: string;
  distributed_at: string | null;
  completed_at: string | null;
  archived_at: string | null;
  generated_by: string | null;
  crta_tag: string;
}

interface Adoption {
  node_id: string;
  adopted_at: string;
  pk_fingerprint_confirmed: string;
  crta_tag: string;
}

interface AuditEntry {
  epoch: number;
  step: string;
  ts: string;
  actor: string | null;
  detail: Record<string, unknown>;
  crta_tag: string;
}

interface Schedule {
  cadence: "manual" | "daily" | "weekly" | "monthly";
  next_rotation_at: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

type TabId = "ceremony" | "epochs" | "schedule" | "adoptions" | "audit";

// ── Helpers ───────────────────────────────────────────────────────────────────

function relTime(ts: string | null): string {
  if (!ts) return "—";
  const d = Date.now() - new Date(ts).getTime();
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return `${Math.floor(d / 86_400_000)}d ago`;
}

const STATUS_COLORS: Record<EpochStatus, string> = {
  pending:      "border-slate-500/30 bg-slate-500/10 text-slate-400",
  distributing: "border-amber-500/30  bg-amber-500/10  text-amber-400",
  active:       "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  archived:     "border-slate-700/30  bg-slate-700/10  text-slate-600",
};

function badge(cls: string, label: string) {
  return (
    <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${cls}`}>
      {label}
    </span>
  );
}

/** Ceremony step card */
function StepCard({
  num, id, gp, title, description, done, active, children,
}: {
  num: number; id: string; gp: string; title: string; description: string;
  done: boolean; active: boolean; children?: React.ReactNode;
}) {
  return (
    <div className={`relative rounded-xl border transition-all duration-300 ${
      done   ? "border-emerald-500/30 bg-emerald-500/5" :
      active ? "border-violet-500/40 bg-violet-500/5 shadow-[0_0_20px_rgba(139,92,246,0.08)]" :
               "border-[#2a2a3a] bg-[#161620] opacity-50"
    }`}>
      {/* connector line above (except step 1) */}
      {num > 1 && (
        <div className={`absolute -top-4 left-8 w-0.5 h-4 transition-colors ${done ? "bg-emerald-500/40" : "bg-[#2a2a3a]"}`} />
      )}
      <div className="p-5">
        <div className="flex items-start gap-4">
          {/* Step number / checkmark */}
          <div className={`shrink-0 flex items-center justify-center w-9 h-9 rounded-full text-sm font-bold font-mono transition-all ${
            done   ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-400" :
            active ? "bg-violet-500/20 border border-violet-500/40 text-violet-300 animate-pulse" :
                     "bg-[#0e0e18] border border-[#2a2a3a] text-slate-600"
          }`}>
            {done ? "✓" : num}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-sm font-semibold text-white">{title}</span>
              <span className="text-[9px] font-mono text-violet-400/60">{id}</span>
              <span className="text-[9px] font-mono text-slate-400">{gp}</span>
            </div>
            <p className="text-xs text-slate-500 mb-3 leading-relaxed">{description}</p>
            {active && children}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function PqKeyRotationPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;

  const [tab, setTab]                 = useState<TabId>("ceremony");
  const [currentEpoch, setCurrentEpoch] = useState<KeyEpoch | null>(null);
  const [epochs, setEpochs]           = useState<KeyEpoch[]>([]);
  const [audit, setAudit]             = useState<AuditEntry[]>([]);
  const [schedule, setSchedule]       = useState<Schedule>({ cadence: "manual", next_rotation_at: null, updated_at: null, updated_by: null });
  const [adoptions, setAdoptions]     = useState<Adoption[]>([]);
  const [adoptionEpoch, setAdoptionEpoch] = useState<number | null>(null);
  const [busy, setBusy]               = useState(false);

  // Ceremony state
  const [pendingEpoch, setPendingEpoch] = useState<{ epoch: number; pkFingerprint: string; crta: string } | null>(null);
  const [distributingEpoch, setDistributingEpoch] = useState<{ epoch: number; pkFingerprint: string } | null>(null);
  const [lastCompletion, setLastCompletion] = useState<{ epoch: number; pqSeal: string; adoptedCount: number } | null>(null);

  // Ceremony step control
  const hasPending      = pendingEpoch !== null;
  const hasDistributing = distributingEpoch !== null;
  const step1Done = hasPending || hasDistributing || lastCompletion !== null;
  const step2Done = hasDistributing || lastCompletion !== null;
  const step3Active = hasDistributing && !lastCompletion;
  const step4Active = hasDistributing;

  // Form fields
  const [adoptNodeId, setAdoptNodeId]       = useState("");
  const [adoptSig, setAdoptSig]             = useState("");
  const [adoptResult, setAdoptResult]       = useState<string | null>(null);
  const [adoptError, setAdoptError]         = useState<string | null>(null);
  const [requiredNodes, setRequiredNodes]   = useState("");
  const [forceComplete, setForceComplete]   = useState(false);
  const [completeResult, setCompleteResult] = useState<string | null>(null);
  const [completeError, setCompleteError]   = useState<string | null>(null);
  const [schedCadence, setSchedCadence]     = useState<"manual"|"daily"|"weekly"|"monthly">("manual");
  const [schedNext, setSchedNext]           = useState("");
  const [schedResult, setSchedResult]       = useState<string | null>(null);
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);
  const [distributeResult, setDistributeResult] = useState<string | null>(null);
  const [distributeError, setDistributeError]   = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, opts?: RequestInit) => hubFetch(url, opts ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadAll = useCallback(async () => {
    const [ce, ep, au, sc] = await Promise.all([
      doFetch(`${API}api/pqr/current-epoch`),
      doFetch(`${API}api/pqr/epochs`),
      doFetch(`${API}api/pqr/audit?limit=60`),
      doFetch(`${API}api/pqr/schedule`),
    ]);
    if (ce.ok) {
      const d = await ce.json() as Record<string, unknown>;
      if (d["epoch"]) setCurrentEpoch(d as unknown as KeyEpoch);
    }
    if (ep.ok) {
      const d = await ep.json() as { epochs: KeyEpoch[] };
      const all = d.epochs ?? [];
      setEpochs(all);
      // Restore ceremony state from epoch list
      const pending = all.find(e => e.status === "pending");
      const distributing = all.find(e => e.status === "distributing");
      if (pending && !hasPending)
        setPendingEpoch({ epoch: pending.epoch, pkFingerprint: pending.pk_fingerprint, crta: pending.crta_tag });
      if (distributing)
        setDistributingEpoch({ epoch: distributing.epoch, pkFingerprint: distributing.pk_fingerprint });
    }
    if (au.ok) { const d = await au.json() as { log: AuditEntry[] }; setAudit(d.log ?? []); }
    if (sc.ok) { const d = await sc.json() as { schedule: Schedule }; setSchedule(d.schedule ?? { cadence: "manual", next_rotation_at: null, updated_at: null, updated_by: null }); setSchedCadence(d.schedule?.cadence ?? "manual"); }
  }, [doFetch, hasPending]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Load adoptions when distributing epoch is known
  useEffect(() => {
    if (!distributingEpoch) return;
    doFetch(`${API}api/pqr/adoptions/${distributingEpoch.epoch}`).then(async r => {
      if (r.ok) { const d = await r.json() as { adoptions: Adoption[]; epoch: number }; setAdoptions(d.adoptions ?? []); setAdoptionEpoch(d.epoch); }
    });
  }, [distributingEpoch, doFetch]);

  // ── Ceremony actions ───────────────────────────────────────────────────────

  async function doGenerate() {
    setBusy(true);
    const r = await doFetch(`${API}api/pqr/generate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setPendingEpoch({ epoch: d["epoch"] as number, pkFingerprint: d["pkFingerprint"] as string, crta: d["crta"] as string });
      await loadAll();
    }
    setBusy(false);
  }

  async function doDistribute() {
    if (!pendingEpoch) return;
    setDistributeError(null); setDistributeResult(null); setBusy(true);
    const r = await doFetch(`${API}api/pqr/distribute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epoch: pendingEpoch.epoch }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setDistributingEpoch({ epoch: pendingEpoch.epoch, pkFingerprint: pendingEpoch.pkFingerprint });
      setPendingEpoch(null);
      setDistributeResult(`✓ Epoch ${pendingEpoch.epoch} distributing · CRTA ${(d["crta"] as string).slice(0, 8)}…`);
      await loadAll();
    } else setDistributeError((d["error"] as string) ?? "Failed");
    setBusy(false);
  }

  async function doAdopt() {
    if (!distributingEpoch) return;
    setAdoptError(null); setAdoptResult(null);
    if (!adoptNodeId.trim() || !adoptSig.trim()) { setAdoptError("Node ID and adoption signature required"); return; }
    setBusy(true);
    const r = await doFetch(`${API}api/pqr/adoption`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        epoch: distributingEpoch.epoch,
        nodeId: adoptNodeId.trim(),
        pkFingerprintConfirmed: distributingEpoch.pkFingerprint,
        adoptionSig: adoptSig.trim(),
      }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setAdoptResult(`✓ ${adoptNodeId} adopted epoch ${distributingEpoch.epoch} · CRTA ${(d["crta"] as string).slice(0, 8)}…`);
      setAdoptNodeId(""); setAdoptSig("");
      const ra = await doFetch(`${API}api/pqr/adoptions/${distributingEpoch.epoch}`);
      if (ra.ok) { const da = await ra.json() as { adoptions: Adoption[] }; setAdoptions(da.adoptions ?? []); }
    } else setAdoptError((d["error"] as string) ?? "Adoption failed");
    setBusy(false);
  }

  async function doComplete() {
    if (!distributingEpoch) return;
    setCompleteError(null); setCompleteResult(null); setBusy(true);
    const nodeIds = requiredNodes.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
    const r = await doFetch(`${API}api/pqr/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epoch: distributingEpoch.epoch, requiredNodeIds: nodeIds, force: forceComplete }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setLastCompletion({ epoch: distributingEpoch.epoch, pqSeal: (d["pqSeal"] as string), adoptedCount: d["adoptedCount"] as number });
      setDistributingEpoch(null);
      await loadAll();
    } else setCompleteError((d["error"] as string) ?? d["missingNodes"] ? `Health gate — missing: ${(d["missingNodes"] as string[]).join(", ")}` : "Failed");
    setBusy(false);
  }

  async function doEvidence() {
    setBusy(true); setEvidenceStatus(null);
    const r = await doFetch(`${API}api/pqr/compliance-evidence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = `pqr-evidence-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setEvidenceStatus(`✓ Exported · PQ seal ${(d["pqSeal"] as string).slice(0, 16)}…`);
    } else setEvidenceStatus(`✗ ${(d["error"] as string) ?? "Failed"}`);
    setBusy(false);
  }

  async function doUpdateSchedule() {
    setBusy(true); setSchedResult(null);
    const r = await doFetch(`${API}api/pqr/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadence: schedCadence, nextRotationAt: schedNext || undefined }),
    });
    if (r.ok) { setSchedResult("✓ Schedule updated"); await loadAll(); }
    setBusy(false);
  }

  const INVENTIONS = [
    ["GP-#2150","PQRA","PQ Key Rotation Anchor"],
    ["GP-#2151","PQRB","ML-KEM-768 Key Generator"],
    ["GP-#2152","PQRC","Public Key Distributor"],
    ["GP-#2153","PQRD","Pi Key Adoption Verifier"],
    ["GP-#2154","PQRE","Old Key Archiver"],
    ["GP-#2155","PQRF","Key Rotation Scheduler"],
    ["GP-#2156","PQRG","Rotation Health Gate"],
    ["GP-#2157","PQRH","Rotation Audit Chain"],
    ["GP-#2158","PQRI","Rotation Evidence Package"],
    ["GP-#2159","PQRQ","PQ Rotation Seal"],
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="PQ Key Rotation"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "PQ Key Rotation Summary", rows: [
            { label: "Current Epoch", value: currentEpoch != null ? String(currentEpoch) : "—" },
            { label: "Key Epochs", value: (epochs ?? []).length },
            { label: "Adoptions", value: (adoptions ?? []).length },
            { label: "Schedule Cadence", value: schedCadence ?? "—" },
            { label: "Last Completion", value: typeof lastCompletion === "string" ? lastCompletion : lastCompletion ? `Epoch ${lastCompletion.epoch} completed` : "—" },
            { label: "Evidence Status", value: evidenceStatus ?? "—" },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Actions", rows: [
            { label: "Adopt Result", value: adoptResult ?? "not run" },
            { label: "Complete Result", value: completeResult ?? "not run" },
            { label: "Distribute Result", value: distributeResult ?? "not run" },
          ]},
        ]}
      />

      {/* Mac strip */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Post-Quantum Key Rotation — MacBook Pro (Hub)
          <span className="ml-3 text-slate-600 text-[10px]">NIST SP 800-208 · FIPS 203 · NSA CNSA 2.0 · EO 14028 §4</span>
        </span>
        <span className="text-slate-400">FAM-PQR · GP-NP-126</span>
      </div>

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-2 w-2 rounded-full bg-violet-400 animate-pulse" />
          <span className="text-xs font-mono text-violet-500 tracking-widest uppercase">
            FAM-PQR · GP-#2150–#2159 · GP-NP-126 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Post-Quantum Key Rotation</h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          End-to-end ML-KEM-768 key rotation ceremony. The Hub generates a new key pair each epoch,
          distributes the public key to the Pi fleet via the FAM-FCC encrypted command channel,
          verifies every Pi has adopted it, then archives the old key under a CRTA seal. 
          All FAM-FCC commands use the current active epoch key — no routing or protocol changes needed to upgrade.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {["NIST SP 800-208","NIST SP 800-57","FIPS 203 (ML-KEM-768)","NSA CNSA 2.0","CMMC SC.L2-3.13.10","NIST SC-12/13","NIST AU-10","EO 14028 §4"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-violet-500/10 text-violet-400/80 border border-violet-500/20">{b}</span>
          ))}
        </div>
      </div>

      {/* Current epoch status bar */}
      <div className="mb-5 bg-[#161620] border border-[#2a2a3a] rounded-xl px-5 py-3 flex flex-wrap items-center gap-4">
        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Current Active Epoch</div>
          <div className="text-xl font-bold text-white font-mono">
            {currentEpoch ? `Epoch ${currentEpoch.epoch}` : "None"}
          </div>
        </div>
        {currentEpoch && (
          <>
            {badge(STATUS_COLORS["active"], "active")}
            <div>
              <div className="text-[10px] font-mono text-slate-600">Public Key Fingerprint</div>
              <div className="text-xs font-mono text-emerald-400">{currentEpoch.pk_fingerprint.slice(0, 24)}…</div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-600">Activated</div>
              <div className="text-xs font-mono text-slate-400">{relTime(currentEpoch.completed_at)}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-600">Algo</div>
              <div className="text-xs font-mono text-violet-400">{currentEpoch.alg}</div>
            </div>
          </>
        )}
        {!currentEpoch && (
          <span className="text-slate-600 text-sm font-mono">Run ceremony step 1 to generate the first epoch →</span>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3 mb-4">
        <button onClick={doEvidence} disabled={busy}
          className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
          ↓ Export Compliance Evidence (PQRI)
        </button>
        <button onClick={loadAll} disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-xs font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors">
          ↺ Refresh
        </button>
      </div>
      {evidenceStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${evidenceStatus.startsWith("✓") ? "bg-violet-500/10 border-violet-500/20 text-violet-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {evidenceStatus}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-5 border-b border-[#2a2a3a]">
        {([
          ["ceremony",  "Ceremony"],
          ["epochs",    "Epoch History"],
          ["schedule",  "Schedule"],
          ["adoptions", "Adoptions"],
          ["audit",     "Audit Log"],
        ] as [TabId, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono rounded-t-lg transition-colors ${tab === t ? "bg-violet-500/15 text-violet-400 border-b-2 border-violet-500" : "text-slate-500 hover:text-slate-300"}`}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Ceremony tab ── */}
      {tab === "ceremony" && (
        <div className="space-y-4">

          {/* Success banner */}
          {lastCompletion && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-5">
              <div className="text-emerald-400 font-bold mb-1">✓ Rotation Complete — Epoch {lastCompletion.epoch} Active</div>
              <div className="text-xs font-mono text-slate-400 mb-2">
                {lastCompletion.adoptedCount} nodes adopted · old key archived under CRTA seal
              </div>
              <div className="text-[10px] font-mono text-slate-600">
                PQ seal: <span className="text-violet-400">{lastCompletion.pqSeal.slice(0, 32)}…</span>
              </div>
              <button onClick={() => setLastCompletion(null)} className="mt-3 text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">
                Start next rotation →
              </button>
            </div>
          )}

          {/* Step 1 — Generate */}
          <StepCard
            num={1} id="PQRB" gp="GP-#2151"
            title="Generate Next-Epoch Key Pair"
            description="Hub generates a fresh ML-KEM-768 key pair for the next epoch. The secret key stays on the Hub; only the public key fingerprint is exposed here."
            done={step1Done && !lastCompletion}
            active={!hasPending && !hasDistributing && !lastCompletion}
          >
            {pendingEpoch ? (
              <div className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg p-3 text-xs font-mono">
                <div className="text-slate-500 mb-1">Key pair ready</div>
                <div>Epoch <span className="text-violet-400 font-bold">{pendingEpoch.epoch}</span></div>
                <div className="text-slate-500 mt-1">PK fingerprint: <span className="text-slate-300">{pendingEpoch.pkFingerprint.slice(0, 16)}…</span></div>
                <div className="text-slate-500 mt-0.5">CRTA: {pendingEpoch.crta.slice(0, 8)}…</div>
              </div>
            ) : (
              <button onClick={doGenerate} disabled={busy}
                className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
                Generate Epoch Key → PQRB
              </button>
            )}
          </StepCard>

          {/* Step 2 — Distribute */}
          <StepCard
            num={2} id="PQRC" gp="GP-#2152"
            title="Distribute Public Key to Pi Fleet"
            description="Hub commits the new public key for distribution. In production this sends a FAM-FCC config-push command (AES-256-GCM encrypted) to every Pi node with the new public key bytes."
            done={step2Done && !lastCompletion}
            active={hasPending && !hasDistributing && !lastCompletion}
          >
            {distributeError && <div className="mb-2 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{distributeError}</div>}
            {distributeResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{distributeResult}</div>}
            {pendingEpoch && (
              <button onClick={doDistribute} disabled={busy}
                className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
                Push Key → Pi Fleet via FAM-FCC (PQRC)
              </button>
            )}
          </StepCard>

          {/* Step 3 — Adoption */}
          <StepCard
            num={3} id="PQRD" gp="GP-#2153"
            title="Pi Fleet Key Adoption"
            description="Each Pi node loads the new public key, computes HMAC-SHA256(relayKey, 'adoption:epoch:nodeId:pkFingerprint'), and reports here. The Hub verifies the signature — adoption is CRTA-sealed."
            done={false}
            active={step3Active}
          >
            {distributingEpoch && (
              <div className="space-y-3">
                {/* Adoption count */}
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="text-slate-500">Adopted so far:</span>
                  <span className="text-violet-400 font-bold">{adoptions.length}</span>
                  {adoptions.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {adoptions.map(a => (
                        <span key={a.node_id} className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">{a.node_id}</span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Distribution info */}
                <div className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg p-3 text-[11px] font-mono">
                  <div className="text-slate-600 mb-1">Pi computes:</div>
                  <div className="text-violet-400/80">HMAC-SHA256(relayKey, "adoption:{distributingEpoch.epoch}:{"{nodeId}"}:{distributingEpoch.pkFingerprint}")</div>
                  <div className="text-slate-600 mt-2 mb-0.5">Public key fingerprint (epoch {distributingEpoch.epoch}):</div>
                  <div className="text-slate-300 break-all">{distributingEpoch.pkFingerprint}</div>
                </div>

                {/* Adoption form */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-mono text-slate-500 block mb-1">Node ID</label>
                    <input value={adoptNodeId} onChange={e => setAdoptNodeId(e.target.value)} placeholder="pi-node-001"
                      className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-slate-500 block mb-1">Adoption Signature (hex)</label>
                    <input value={adoptSig} onChange={e => setAdoptSig(e.target.value)} placeholder="deadbeef…"
                      className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
                  </div>
                </div>
                {adoptError && <div className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{adoptError}</div>}
                {adoptResult && <div className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{adoptResult}</div>}
                <button onClick={doAdopt} disabled={busy}
                  className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
                  Confirm Adoption → PQRD
                </button>
              </div>
            )}
          </StepCard>

          {/* Step 4 — Complete */}
          <StepCard
            num={4} id="PQRG+PQRE+PQRQ" gp="GP-#2154–#2159"
            title="Health Gate → Archive Old Key → PQ Seal"
            description="PQRG verifies all required nodes have adopted. PQRE archives the previous active epoch under CRTA. The new epoch becomes active. PQRQ seals the entire ceremony."
            done={lastCompletion !== null}
            active={step4Active}
          >
            {distributingEpoch && (
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-mono text-slate-500 block mb-1">Required Node IDs (comma or newline separated — leave blank to skip gate)</label>
                  <textarea value={requiredNodes} onChange={e => setRequiredNodes(e.target.value)}
                    rows={2} placeholder="pi-node-001, pi-node-002, pi-sentinel-01"
                    className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
                </div>
                <label className="flex items-center gap-2 text-xs font-mono text-slate-400 cursor-pointer">
                  <input type="checkbox" checked={forceComplete} onChange={e => setForceComplete(e.target.checked)} className="accent-violet-500" />
                  Force complete even if some nodes haven't adopted (bypass health gate)
                </label>
                {completeError && <div className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{completeError}</div>}
                {completeResult && <div className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{completeResult}</div>}
                <button onClick={doComplete} disabled={busy}
                  className="px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-mono hover:bg-red-500/25 disabled:opacity-50 transition-colors">
                  Complete Rotation → Archive Old Key + PQ Seal (PQRG+PQRE+PQRQ)
                </button>
              </div>
            )}
          </StepCard>
        </div>
      )}

      {/* ── Epoch History tab ── */}
      {tab === "epochs" && (
        <div className="space-y-2">
          {epochs.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No epochs yet — run the ceremony.</div>
          ) : epochs.map(e => (
            <div key={e.epoch} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="font-mono font-bold text-white">Epoch {e.epoch}</span>
                {badge(STATUS_COLORS[e.status], e.status)}
                <span className="text-[9px] font-mono text-slate-400">{e.alg}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono text-slate-500">
                <span>Generated <span className="text-slate-300">{relTime(e.generated_at)}</span></span>
                <span>Distributed <span className="text-slate-300">{relTime(e.distributed_at)}</span></span>
                <span>Activated <span className="text-slate-300">{relTime(e.completed_at)}</span></span>
                <span>Archived <span className="text-slate-300">{relTime(e.archived_at)}</span></span>
              </div>
              <div className="mt-1.5 text-[10px] font-mono text-slate-600">
                PK fingerprint: <span className="text-slate-400">{e.pk_fingerprint.slice(0, 24)}…</span>
                &nbsp;·&nbsp;CRTA: {e.crta_tag.slice(0, 8)}…
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Schedule tab ── */}
      {tab === "schedule" && (
        <div className="max-w-lg space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Rotation Schedule · PQRF (GP-#2155)
            </div>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {(["manual","daily","weekly","monthly"] as const).map(c => (
                <button key={c} onClick={() => setSchedCadence(c)}
                  className={`px-3 py-2 rounded-lg text-xs font-mono border transition-colors ${schedCadence === c ? "border-violet-500/40 bg-violet-500/15 text-violet-300" : "border-[#2a2a3a] bg-[#0e0e18] text-slate-500 hover:text-slate-300"}`}>
                  {c}
                </button>
              ))}
            </div>
            {schedCadence !== "manual" && (
              <div className="mb-3">
                <label className="text-[10px] font-mono text-slate-500 block mb-1">Next Rotation At (ISO 8601)</label>
                <input value={schedNext} onChange={e => setSchedNext(e.target.value)} placeholder="2026-09-01T00:00:00Z"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
              </div>
            )}
            {schedResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{schedResult}</div>}
            <button onClick={doUpdateSchedule} disabled={busy}
              className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
              Save Schedule → PQRF
            </button>
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4 text-xs font-mono">
            <div className="text-slate-600 uppercase tracking-widest mb-2">Current Schedule</div>
            <div className="grid grid-cols-2 gap-2 text-slate-500">
              <span>Cadence <span className="text-violet-400">{schedule.cadence}</span></span>
              <span>Next <span className="text-slate-300">{schedule.next_rotation_at ? new Date(schedule.next_rotation_at).toLocaleDateString() : "manual"}</span></span>
              <span>Updated <span className="text-slate-300">{relTime(schedule.updated_at)}</span></span>
              <span>By <span className="text-slate-300">{schedule.updated_by ?? "—"}</span></span>
            </div>
          </div>
        </div>
      )}

      {/* ── Adoptions tab ── */}
      {tab === "adoptions" && (
        <div className="space-y-3">
          {distributingEpoch ? (
            <>
              <div className="text-xs font-mono text-slate-500 mb-2">
                Showing adoptions for distributing epoch <span className="text-violet-400">{adoptionEpoch}</span>
              </div>
              {adoptions.length === 0 ? (
                <div className="text-center py-12 text-slate-600 text-sm font-mono">No adoptions yet — waiting for Pi nodes.</div>
              ) : adoptions.map(a => (
                <div key={a.node_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 flex flex-wrap items-center gap-3">
                  <span className="font-mono text-sm text-white">{a.node_id}</span>
                  {badge("border-emerald-500/30 bg-emerald-500/10 text-emerald-400", "adopted")}
                  <span className="text-[10px] font-mono text-slate-600">{relTime(a.adopted_at)}</span>
                  <span className="text-[10px] font-mono text-slate-400 flex-1 text-right">CRTA {a.crta_tag.slice(0, 8)}…</span>
                </div>
              ))}
            </>
          ) : (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">
              No active distribution in progress.
              {epochs.length > 0 && ` Last active epoch: ${epochs.find(e => e.status === "active")?.epoch ?? "none"}.`}
            </div>
          )}
        </div>
      )}

      {/* ── Audit Log tab ── */}
      {tab === "audit" && (
        <div className="space-y-1.5">
          {audit.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No audit events yet.</div>
          ) : audit.map((e, i) => (
            <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="text-slate-600 shrink-0">{new Date(e.ts).toLocaleTimeString()}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] border border-violet-500/20 bg-violet-500/10 text-violet-400">{e.step}</span>
              <span className="text-slate-500">epoch {e.epoch}</span>
              {e.actor && <span className="text-slate-600 text-[10px]">by {e.actor}</span>}
              <span className="flex-1" />
              <span className="text-[9px] text-slate-400 shrink-0">{e.crta_tag.slice(0, 8)}…</span>
            </div>
          ))}
        </div>
      )}

      {/* Inventions */}
      <div className="mt-8 border-t border-[#2a2a3a] pt-6">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          FAM-PQR Inventions — GP-#2150–#2159 · GP-NP-126 (preparing)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {INVENTIONS.map(([gp, id, name]) => (
            <div key={id} className="bg-[#161620] border border-[#2a2a3a] rounded-lg p-2.5">
              <div className="text-[9px] font-mono text-slate-600">{gp}</div>
              <div className="text-xs font-mono text-violet-400 font-semibold">{id}</div>
              <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{name}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Full chain */}
      <div className="mt-6 bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Complete Hub→Pi Sovereignty Chain</div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-[11px] font-mono">
          {[
            { f:"FAM-PIA", l:"Identity",  d:"Hardware fingerprint · boot hash · challenge HMAC · drift→quarantine",                   c:"border-indigo-500/20 bg-indigo-500/5 text-indigo-400" },
            { f:"FAM-HTA", l:"Auth",      d:"Scoped JWT (FIPS 140-3) · health score A–D · revocation · rolling rotation",             c:"border-blue-500/20  bg-blue-500/5  text-blue-400"   },
            { f:"FAM-FCC", l:"Command",   d:"AES-256-GCM+HKDF · Hub-signed · replay-guard · forward secrecy · ML-KEM-768 slot open", c:"border-cyan-500/20  bg-cyan-500/5  text-cyan-400"   },
            { f:"FAM-HNC", l:"Network",   d:"Per-Pi VLAN/subnet · DNS authority · firewall profiles · anomaly auto-isolate",          c:"border-teal-500/20  bg-teal-500/5  text-teal-400"   },
            { f:"FAM-PQR", l:"Key Rot.",  d:"ML-KEM-768 epoch key ceremony · fleet adoption gate · old key CRTA-archived · PQ seal", c:"border-violet-500/20 bg-violet-500/5 text-violet-400" },
          ].map(c => (
            <div key={c.f} className={`rounded-lg border p-3 ${c.c}`}>
              <div className="font-semibold mb-1">{c.f} — {c.l}</div>
              <div className="text-slate-500 leading-relaxed">{c.d}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 text-[10px] font-mono text-slate-400">
          FAM-FCC FCCB reads the active epoch key from pqr_key_epochs WHERE status='active' — no routing changes when upgrading from HKDF-SHA256 simulation to native ml_kem768 (@noble/post-quantum FIPS 203)
        </div>
      </div>
    </div>
  );
}
