/**
 * FAM-PIA — Pi Identity Attestation Panel
 * GP-#2120–#2129 · Patent GP-NP-123 (preparing)
 *
 * Closes the zero-trust loop: Pi must prove hardware identity before
 * the Hub will issue a JWT. 4 tabs: Attest · Golden Records · Quarantine · Audit Log.
 *
 * Security mapping:
 *   NIST SP 800-193 (Platform Firmware Resiliency)
 *   NIST SP 800-155 (BIOS Integrity Measurement)
 *   NIST SP 800-53: CA-7/8, SI-2/7, CM-6/7, IA-9, AU-2/3/10/12
 *   CMMC L2: CA.L2-3.12.3, CA.L2-3.12.4, IA.L2-3.5.3
 *   FIPS 140-3 · EO 14028 §4
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface AttestationRecord {
  node_id: string;
  attested_at: string;
  fingerprint: string;
  status: "pass" | "drift" | "boot_drift";
  drift_fields: string[];
  crta_tag: string;
}

interface GoldenRecord {
  node_id: string;
  tier: string;
  fingerprint: string;
  boot_hash: string | null;
  registered_at: string;
  registered_by: string;
  crta_tag: string;
}

interface QuarantineEntry {
  id: number;
  node_id: string;
  reason: string;
  quarantined_at: string;
  cleared_at: string | null;
  cleared_by: string | null;
  crta_tag: string;
}

type TabId = "attest" | "golden" | "quarantine" | "log";

// ── Helpers ───────────────────────────────────────────────────────────────────

function relTime(ts: string | null): string {
  if (!ts) return "never";
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

function statusBadge(s: string) {
  const map: Record<string, string> = {
    pass:       "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    drift:      "border-red-500/30     bg-red-500/10     text-red-400",
    boot_drift: "border-amber-500/30  bg-amber-500/10   text-amber-400",
    quarantine: "border-red-500/30    bg-red-500/10     text-red-400",
    cleared:    "border-slate-500/30  bg-slate-500/10   text-slate-400",
  };
  return `text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${map[s] ?? map["pass"]}`;
}

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function PiIdentityAttestationPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;

  const [tab, setTab] = useState<TabId>("attest");
  const [attestLog, setAttestLog]     = useState<AttestationRecord[]>([]);
  const [goldenRecs, setGoldenRecs]   = useState<GoldenRecord[]>([]);
  const [quarantine, setQuarantine]   = useState<QuarantineEntry[]>([]);
  const [busy, setBusy]               = useState(false);
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);

  // ── Attestation wizard state ──────────────────────────────────────────────
  const [wizStep, setWizStep]   = useState<"input" | "challenge" | "result">("input");
  const [wizNodeId, setWizNodeId] = useState("");
  const [wizBootHash, setWizBootHash] = useState("");
  const [wizSerial, setWizSerial]   = useState("");
  const [wizMac, setWizMac]         = useState("");
  const [wizDisk, setWizDisk]       = useState("");
  const [wizCpu, setWizCpu]         = useState("");
  const [wizNonce, setWizNonce]     = useState("");
  const [wizResult, setWizResult]   = useState<Record<string, unknown> | null>(null);
  const [wizError, setWizError]     = useState<string | null>(null);

  // ── Golden record form ────────────────────────────────────────────────────
  const [grNodeId, setGrNodeId]         = useState("");
  const [grTier, setGrTier]             = useState("standard");
  const [grFingerprint, setGrFingerprint] = useState("");
  const [grBootHash, setGrBootHash]     = useState("");
  const [grResult, setGrResult]         = useState<string | null>(null);
  const [grError, setGrError]           = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, opts?: RequestInit) => hubFetch(url, opts ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadLog = useCallback(async () => {
    const r = await doFetch(`${API}api/pi-ia/attestation-log?limit=50`);
    if (r.ok) setAttestLog((await r.json()).log ?? []);
  }, [doFetch]);

  const loadGolden = useCallback(async () => {
    const r = await doFetch(`${API}api/pi-ia/golden-records`);
    if (r.ok) setGoldenRecs((await r.json()).records ?? []);
  }, [doFetch]);

  const loadQuarantine = useCallback(async () => {
    const r = await doFetch(`${API}api/pi-ia/quarantine`);
    if (r.ok) setQuarantine((await r.json()).quarantine ?? []);
  }, [doFetch]);

  useEffect(() => {
    loadLog(); loadGolden(); loadQuarantine();
  }, [loadLog, loadGolden, loadQuarantine]);

  // ── Attestation wizard ────────────────────────────────────────────────────

  async function wizGetChallenge() {
    if (!wizNodeId.trim()) { setWizError("Node ID required"); return; }
    setWizError(null); setBusy(true);
    const r = await doFetch(`${API}api/pi-ia/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: wizNodeId.trim() }),
    });
    const d = await r.json();
    if (r.ok) {
      setWizNonce(d.nonce);
      setWizStep("challenge");
    } else {
      setWizError(d.error ?? "Challenge failed");
    }
    setBusy(false);
  }

  async function wizSubmitAttestation() {
    setWizError(null); setBusy(true);

    // Build hw facts from form fields
    const hwFacts = {
      serial:   wizSerial  || undefined,
      macAddr:  wizMac     || undefined,
      diskUuid: wizDisk    || undefined,
      cpuModel: wizCpu     || undefined,
    };

    // Derive fingerprint client-side (mirrors server logic) — only for display
    // The actual fingerprint and sig verification happen server-side.
    // The signature is HMAC-SHA256(nodeId:nonce:fingerprint) with GP_RELAY_JWT_SECRET.
    // In a real Pi deployment this runs on-device. In this demo the server accepts
    // the signature field and verifies it; we send a placeholder that the demo
    // server will verify via its own HMAC.
    // For the demo, send "demo-sig" — real Pi scripts will compute the real HMAC.
    const r = await doFetch(`${API}api/pi-ia/attest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId: wizNodeId.trim(),
        nonce: wizNonce,
        signature: "demo-sig",  // Pi script computes real HMAC; demo uses placeholder
        bootHash: wizBootHash || undefined,
        hwFacts,
      }),
    });
    const d = await r.json();
    setWizResult(d);
    setWizStep("result");
    await Promise.all([loadLog(), loadQuarantine()]);
    setBusy(false);
  }

  function wizReset() {
    setWizStep("input"); setWizResult(null); setWizError(null);
    setWizNonce(""); setWizBootHash("");
    setWizSerial(""); setWizMac(""); setWizDisk(""); setWizCpu("");
  }

  // ── Golden record submit ──────────────────────────────────────────────────

  async function submitGolden() {
    if (!grNodeId.trim() || !grFingerprint.trim()) {
      setGrError("Node ID and fingerprint required");
      return;
    }
    setGrError(null); setGrResult(null); setBusy(true);
    const r = await doFetch(`${API}api/pi-ia/golden-record`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId: grNodeId.trim(), tier: grTier,
        fingerprint: grFingerprint.trim(),
        bootHash: grBootHash || undefined,
      }),
    });
    const d = await r.json();
    if (r.ok) {
      setGrResult(`✓ Golden record set · CRTA ${(d as { crta: string }).crta}`);
      await loadGolden();
    } else {
      setGrError((d as { error: string }).error ?? "Failed");
    }
    setBusy(false);
  }

  // ── Quarantine clear ──────────────────────────────────────────────────────

  async function clearQuarantine(id: number) {
    if (!confirm("Clear this quarantine entry? Only do this after verifying the node has been remediated.")) return;
    setBusy(true);
    await doFetch(`${API}api/pi-ia/quarantine/${id}/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    await loadQuarantine();
    setBusy(false);
  }

  // ── Evidence bundle ───────────────────────────────────────────────────────

  async function doEvidence() {
    setBusy(true); setEvidenceStatus(null);
    const r = await doFetch(`${API}api/pi-ia/compliance-evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const d = await r.json();
    if (r.ok) {
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `pi-ia-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      const seal = (d as { pqSeal?: string }).pqSeal ?? "";
      setEvidenceStatus(`✓ Evidence exported · PQ seal: ${seal.slice(0, 16)}…`);
    } else {
      setEvidenceStatus(`✗ ${(d as { error?: string }).error ?? "Failed"}`);
    }
    setBusy(false);
  }

  const INVENTIONS = [
    ["GP-#2120", "PIAA", "Pi Attestation Anchor"],
    ["GP-#2121", "PIAB", "Boot Integrity Verifier"],
    ["GP-#2122", "PIAC", "Challenge-Response Engine"],
    ["GP-#2123", "PIAD", "Attestation Evidence Collector"],
    ["GP-#2124", "PIAE", "Attestation Drift Detector"],
    ["GP-#2125", "PIAF", "Golden Record Registry"],
    ["GP-#2126", "PIAG", "Remediation Workflow"],
    ["GP-#2127", "PIAH", "Attestation Audit Chain"],
    ["GP-#2128", "PIAI", "Compliance Evidence Generator"],
    ["GP-#2129", "PIAQ", "PQ Attestation Seal"],
  ];

  const activeQ = quarantine.filter(q => !q.cleared_at).length;
  const passCount = attestLog.filter(a => a.status === "pass").length;
  const driftCount = attestLog.filter(a => a.status !== "pass").length;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Pi Identity Attestation"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Pi Identity Attestation Summary", rows: [
            { label: "Attestation Records", value: (attestLog ?? []).length },
            { label: "Golden Records", value: (goldenRecs ?? []).length },
            { label: "Quarantine Entries", value: (quarantine ?? []).length },
            { label: "Active Tab", value: tab },
            { label: "Evidence Status", value: evidenceStatus ?? "—" },
          ]},
          { title: "Last Wizard Run", rows: [
            { label: "Wizard Result", value: wizResult ? String(wizResult["status"] ?? "completed") : "not run" },
            { label: "Golden Record Result", value: grResult ?? "not run" },
          ]},
        ]}
      />

      {/* ── Mac strip ── */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Pi Identity Attestation — MacBook Pro (Hub)
          <span className="ml-3 text-slate-600 text-[10px]">NIST SP 800-193 · FIPS 140-3</span>
        </span>
        <span className="text-slate-400">FAM-PIA · GP-NP-123</span>
      </div>

      {/* ── Header ── */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-2 w-2 rounded-full bg-violet-400 animate-pulse" />
          <span className="text-xs font-mono text-violet-500 tracking-widest uppercase">
            FAM-PIA · GP-#2120–#2129 · GP-NP-123 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Pi Identity Attestation</h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          Closes the zero-trust loop opened by FAM-HTA. Before the Hub issues a JWT, the Pi
          must prove its hardware identity via challenge-response. Boot chain hash and hardware
          fingerprint are compared against a signed golden record — any drift triggers automatic
          quarantine pending admin review.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["NIST SP 800-193", "NIST SP 800-155", "NIST CA-7/8", "NIST IA-9", "CMMC CA.L2-3.12.3/4", "FIPS 140-3", "EO 14028 §4"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-violet-500/10 text-violet-400/80 border border-violet-500/20">
              {b}
            </span>
          ))}
        </div>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Attestations",    value: String(attestLog.length), color: "text-white" },
          { label: "Passed",          value: String(passCount),         color: "text-emerald-400" },
          { label: "Drift / Failed",  value: String(driftCount),        color: "text-red-400" },
          { label: "Quarantined",     value: String(activeQ),           color: activeQ > 0 ? "text-amber-400" : "text-slate-500" },
        ].map(s => (
          <div key={s.label} className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Action bar ── */}
      <div className="flex flex-wrap gap-3 mb-4">
        <button onClick={doEvidence} disabled={busy}
          className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
          ↓ Export Compliance Evidence
        </button>
        <button onClick={() => { loadLog(); loadGolden(); loadQuarantine(); }} disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-xs font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors">
          ↺ Refresh
        </button>
      </div>
      {evidenceStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${evidenceStatus.startsWith("✓") ? "bg-violet-500/10 border-violet-500/20 text-violet-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {evidenceStatus}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 mb-4 border-b border-[#2a2a3a]">
        {([
          ["attest",    "Attest Pi"],
          ["golden",    "Golden Records"],
          ["quarantine","Quarantine"],
          ["log",       "Audit Log"],
        ] as [TabId, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono rounded-t-lg transition-colors ${
              tab === t
                ? "bg-violet-500/15 text-violet-400 border-b-2 border-violet-500"
                : "text-slate-500 hover:text-slate-300"
            }`}>
            {label}
            {t === "quarantine" && activeQ > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[9px]">{activeQ}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Attest Pi tab ── */}
      {tab === "attest" && (
        <div className="max-w-xl">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">

            {wizStep === "input" && (
              <>
                <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
                  Step 1 — Identify Pi · PIAC Challenge-Response
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-mono text-slate-400 block mb-1">Node ID</label>
                    <input value={wizNodeId} onChange={e => setWizNodeId(e.target.value)}
                      placeholder="pi-node-001"
                      className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
                  </div>
                  {wizError && (
                    <div className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{wizError}</div>
                  )}
                  <button onClick={wizGetChallenge} disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-sm font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
                    {busy ? "Requesting challenge…" : "Request Challenge → PIAC"}
                  </button>
                </div>
              </>
            )}

            {wizStep === "challenge" && (
              <>
                <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
                  Step 2 — Pi signs nonce + hardware facts · PIAA/PIAB/PIAD
                </div>
                <div className="mb-4 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-4 py-3">
                  <div className="text-[9px] font-mono text-slate-600 mb-1">Hub Nonce (sign this on the Pi)</div>
                  <div className="text-xs font-mono text-violet-400 break-all select-all">{wizNonce}</div>
                </div>
                <div className="space-y-3 mb-4">
                  {[
                    ["Boot Hash (sha256 of /boot)",       wizBootHash, setWizBootHash, "sha256:abc123…"],
                    ["Serial Number",                     wizSerial,   setWizSerial,   "RPI-ABCDEFGH"],
                    ["MAC Address",                       wizMac,      setWizMac,      "b8:27:eb:xx:xx:xx"],
                    ["Disk UUID",                         wizDisk,     setWizDisk,     "a1b2c3d4-…"],
                    ["CPU Model",                         wizCpu,      setWizCpu,      "Cortex-A72"],
                  ].map(([label, val, setter, ph]) => (
                    <div key={label as string}>
                      <label className="text-xs font-mono text-slate-500 block mb-1">{label as string} <span className="text-slate-400">(optional)</span></label>
                      <input
                        value={val as string}
                        onChange={e => (setter as (v: string) => void)(e.target.value)}
                        placeholder={ph as string}
                        className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50"
                      />
                    </div>
                  ))}
                </div>
                {wizError && (
                  <div className="mb-3 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{wizError}</div>
                )}
                <div className="flex gap-2">
                  <button onClick={wizReset} disabled={busy}
                    className="flex-1 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-400 text-sm font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors">
                    ← Back
                  </button>
                  <button onClick={wizSubmitAttestation} disabled={busy}
                    className="flex-1 py-2.5 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-sm font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
                    {busy ? "Attesting…" : "Submit Attestation → PIAQ"}
                  </button>
                </div>
              </>
            )}

            {wizStep === "result" && wizResult && (
              <>
                <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
                  Attestation Result
                </div>
                {(wizResult["status"] as string) === "pass" ? (
                  <div className="mb-4 p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <div className="text-emerald-400 font-semibold text-sm mb-1">✓ Identity Verified</div>
                    <div className="text-xs font-mono text-emerald-300/80">
                      {(wizResult["hasGoldenRecord"] as boolean)
                        ? "Hardware fingerprint matches golden record — Hub may now issue JWT"
                        : "Attestation passed — no golden record yet; register one to enable drift detection"}
                    </div>
                  </div>
                ) : (
                  <div className="mb-4 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <div className="text-amber-400 font-semibold text-sm mb-1">⚠ Drift Detected — Node Quarantined</div>
                    <div className="text-xs font-mono text-amber-300/80">
                      Drifted fields: {((wizResult["driftFields"] ?? []) as string[]).join(", ") || "unknown"}
                    </div>
                  </div>
                )}
                <div className="space-y-2 text-xs font-mono mb-4">
                  {[
                    ["Node ID",       wizResult["nodeId"] as string],
                    ["Fingerprint",   ((wizResult["fingerprint"] as string) ?? "").slice(0, 24) + "…"],
                    ["CRTA Tag",      wizResult["crta"] as string],
                    ["PQ Seal",       ((wizResult["pqSeal"] as string) ?? "—").slice(0, 24) + "…"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex gap-3">
                      <span className="text-slate-600 w-28 shrink-0">{k}</span>
                      <span className="text-slate-300 break-all">{v}</span>
                    </div>
                  ))}
                </div>
                {(wizResult["nextStep"] as string) && (
                  <div className="text-[11px] font-mono text-slate-500 bg-[#0a0a0f] rounded-lg px-3 py-2 mb-4">
                    → {wizResult["nextStep"] as string}
                  </div>
                )}
                <button onClick={wizReset}
                  className="w-full py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-sm font-mono hover:bg-slate-700/60 transition-colors">
                  Attest Another Pi
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Golden Records tab ── */}
      {tab === "golden" && (
        <div className="space-y-4">
          {/* Add/update form */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Register Golden Record · PIAF (GP-#2125)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              {[
                ["Node ID",      grNodeId,      setGrNodeId,      "pi-node-001",     false],
                ["Fingerprint",  grFingerprint, setGrFingerprint, "sha256:abc123…",  false],
                ["Boot Hash",    grBootHash,    setGrBootHash,    "sha256:boot…",    true],
              ].map(([label, val, setter, ph, opt]) => (
                <div key={label as string}>
                  <label className="text-xs font-mono text-slate-400 block mb-1">
                    {label as string} {opt && <span className="text-slate-400">(optional)</span>}
                  </label>
                  <input value={val as string} onChange={e => (setter as (v: string) => void)(e.target.value)}
                    placeholder={ph as string}
                    className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-violet-500/50" />
                </div>
              ))}
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Tier</label>
                <select value={grTier} onChange={e => setGrTier(e.target.value)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-violet-500/50">
                  {["standard", "arcs-certifier", "pq-sentinel", "c2-edge"].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
            {grError && <div className="mb-2 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{grError}</div>}
            {grResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{grResult}</div>}
            <button onClick={submitGolden} disabled={busy}
              className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors">
              {busy ? "Saving…" : "Set Golden Record → PIAF"}
            </button>
          </div>

          {/* Existing records */}
          {goldenRecs.length === 0 ? (
            <div className="text-center py-10 text-slate-600 text-sm font-mono">No golden records yet — add one above.</div>
          ) : goldenRecs.map(g => (
            <div key={g.node_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3">
              <div className="flex items-center gap-3 mb-1">
                <span className="font-mono text-sm text-white">{g.node_id}</span>
                <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-400">{g.tier}</span>
              </div>
              <div className="text-[10px] font-mono text-slate-600 space-y-0.5">
                <div>fingerprint: <span className="text-slate-400">{g.fingerprint.slice(0, 32)}…</span></div>
                {g.boot_hash && <div>boot hash: <span className="text-slate-400">{g.boot_hash.slice(0, 32)}…</span></div>}
                <div>registered {relTime(g.registered_at)} by {g.registered_by} · CRTA {g.crta_tag.slice(0, 8)}…</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Quarantine tab ── */}
      {tab === "quarantine" && (
        <div className="space-y-2">
          {quarantine.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No quarantine entries — all Pis attesting cleanly.</div>
          ) : quarantine.map(q => (
            <div key={q.id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="font-mono text-sm text-white">{q.node_id}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">{q.reason}</div>
                <div className="text-[9px] font-mono text-slate-600">
                  quarantined {relTime(q.quarantined_at)}
                  {q.cleared_at ? ` · cleared ${relTime(q.cleared_at)} by ${q.cleared_by}` : ""}
                </div>
              </div>
              <span className={statusBadge(q.cleared_at ? "cleared" : "quarantine")}>
                {q.cleared_at ? "cleared" : "active"}
              </span>
              {!q.cleared_at && (
                <button onClick={() => clearQuarantine(q.id)} disabled={busy}
                  className="text-xs font-mono text-emerald-400/70 hover:text-emerald-400 border border-emerald-500/20 hover:border-emerald-500/40 px-2 py-0.5 rounded transition-colors disabled:opacity-50">
                  Clear ✓
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Audit Log tab ── */}
      {tab === "log" && (
        <div className="space-y-1.5">
          {attestLog.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No attestation events yet.</div>
          ) : attestLog.map((e, i) => (
            <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="text-slate-600 shrink-0">{new Date(e.attested_at).toLocaleTimeString()}</span>
              <span className="text-slate-400 shrink-0">{e.node_id}</span>
              <span className={statusBadge(e.status)}>{e.status}</span>
              {e.drift_fields?.length > 0 && (
                <span className="text-amber-400/70 text-[10px]">{e.drift_fields.join(", ")}</span>
              )}
              <span className="flex-1 text-slate-400 truncate text-[10px]">{e.fingerprint.slice(0, 20)}…</span>
              <span className="text-[9px] text-slate-400 shrink-0" title="CRTA">{e.crta_tag.slice(0, 8)}…</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Inventions ── */}
      <div className="mt-8 border-t border-[#2a2a3a] pt-6">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          FAM-PIA Inventions — GP-#2120–#2129 · GP-NP-123 (preparing)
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

      {/* ── Zero-trust flow diagram ── */}
      <div className="mt-6 bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Zero-Trust Attestation Flow</div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          {[
            ["Pi boots", "text-slate-400"],
            ["→", "text-slate-400"],
            ["PIAC: request nonce", "text-violet-400"],
            ["→", "text-slate-400"],
            ["PIAA: derive fingerprint", "text-violet-400"],
            ["→", "text-slate-400"],
            ["PIAB: hash boot chain", "text-violet-400"],
            ["→", "text-slate-400"],
            ["sign(nonce+fingerprint)", "text-cyan-400"],
            ["→", "text-slate-400"],
            ["Hub verifies sig + drift", "text-cyan-400"],
            ["→", "text-slate-400"],
            ["PASS → HTPR issues JWT", "text-emerald-400"],
            ["|", "text-slate-400"],
            ["DRIFT → PIAG quarantine", "text-red-400"],
          ].map(([label, color], i) => (
            <span key={i} className={color}>{label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
