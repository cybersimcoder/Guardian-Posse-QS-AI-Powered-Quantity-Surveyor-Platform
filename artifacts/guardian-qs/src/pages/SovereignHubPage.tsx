/**
 * Sovereign Hub — Deployment Package Landing Page
 *
 * The "start here" page for the full Hub→Pi sovereignty chain deployment.
 * Shows the 5-layer chain with live status, quick-nav to every panel,
 * and the complete regulatory coverage map.
 */

import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Chain definition ──────────────────────────────────────────────────────────

const CHAIN = [
  {
    step: 1, family: "FAM-PIA", id: "PQRA", gp: "GP-#2120–#2129",
    title: "Pi Identity Attestation",
    subtitle: "Confirm your Pi is who it claims to be — before trusting it with anything",
    path: "/pi-identity-attestation",
    regs: ["NIST IA-3", "NIST IA-9", "CMMC IA.L2-3.5.3", "FIPS 140-3"],
    description:
      "Your Pi proves its identity via a hardware challenge. If the fingerprint doesn't match — tampered device, hardware swap, or unexpected boot change — it's automatically quarantined before it can affect the rest of your fleet.",
    statusEndpoint: null, // checked via tab health
    color: "indigo",
  },
  {
    step: 2, family: "FAM-HTA", id: "HTKA", gp: "GP-#2110–#2119",
    title: "Hub Token Authority",
    subtitle: "Issue secure access passes to Pi devices that passed identity check",
    path: "/hub-token-authority",
    regs: ["NIST AC-2", "NIST IA-5", "CMMC AC.L2-3.1.5", "FIPS 140-3"],
    description:
      "Like a building access badge — the Hub issues a signed, scoped pass to each Pi that proved its identity. You can see each Pi's health grade (A–D), revoke access instantly if something looks wrong, or rotate keys on demand without touching the devices.",
    statusEndpoint: null,
    color: "blue",
  },
  {
    step: 3, family: "FAM-FCC", id: "FCCA", gp: "GP-#2130–#2139",
    title: "Fleet Command Crypto",
    subtitle: "Every command sent to your Pi fleet is encrypted — no one can intercept or replay it",
    path: "/fleet-command-crypto",
    regs: ["NIST SC-8", "NIST SC-28", "CMMC SC.L2-3.13.8", "FIPS 197", "CNSA 2.0"],
    description:
      "Commands travel fully encrypted end-to-end. Each session key is destroyed the moment it's received, so even if someone captures a command in transit they can't replay it later. Every command is Hub-signed so Pi devices reject anything that didn't come from your Hub.",
    statusEndpoint: null,
    color: "cyan",
  },
  {
    step: 4, family: "FAM-HNC", id: "HNCA", gp: "GP-#2140–#2149",
    title: "Hub Network Control",
    subtitle: "Isolate, firewall, and auto-quarantine any Pi that behaves unexpectedly",
    path: "/hub-network-control",
    regs: ["NIST SC-7", "NIST SC-20", "IEC 62443 SR5.1", "NERC CIP-005", "EO 14028 §3"],
    description:
      "Each Pi gets its own isolated network segment. If a Pi starts sending unusual traffic, makes unexpected DNS lookups, or trips a firewall rule, the Hub locks it down automatically — before you even see the alert. You control the firewall profiles and can isolate any node in one click.",
    statusEndpoint: null,
    color: "teal",
  },
  {
    step: 5, family: "FAM-PQR", id: "PQRB", gp: "GP-#2150–#2159",
    title: "PQ Key Rotation",
    subtitle: "Stay ahead of quantum threats by rotating encryption keys across your whole fleet",
    path: "/pq-key-rotation",
    regs: ["NIST SP 800-208", "FIPS 203", "NSA CNSA 2.0", "CMMC SC.L2-3.13.10", "EO 14028 §4"],
    description:
      "Quantum computers will eventually break today's encryption. This runs a key ceremony that generates new quantum-resistant keys, pushes them to every Pi, and confirms every device adopted the new key before the old one is sealed and archived. Run this on a schedule — your auditors will ask for it.",
    statusEndpoint: "api/pqr/current-epoch",
    color: "violet",
  },
];

const HUB_SETUP = [
  { title: "Hub Provision Panel",  path: "/hub-provision-panel",     desc: "First time setting up? Start here to configure your Hub hardware and push the initial software bundle." },
  { title: "Mac Hub Readiness",    path: "/mac-hub-readiness",        desc: "Work through the pre-flight checklist to confirm your Mac Hub is fully ready before going live." },
  { title: "Sovereign Installer",  path: "/sovereign-package-install", desc: "Configure and generate a governed offline or online deployment package with verifiable receipts." },
  { title: "Scripts Directory",    path: "/scripts-directory",          desc: "Follow the field manual before running pnpm or deployment scripts; see prerequisites, privileges, network impact, and expected receipts." },
  { title: "Mission Ops Center",   path: "/mac-hub-moc",              desc: "Active mission control — start missions, respond to incidents, and file after-action reports with a sealed record." },
  { title: "C2 Edge Hub",          path: "/c2edge-hub",               desc: "Configure a remote edge node to extend Hub command coverage to disconnected or forward-deployed sites." },
  { title: "Gather Logs",          path: "/log-agg",                  desc: "Search, filter, and download logs from every Pi in your fleet. Start here when something goes wrong." },
  { title: "Downloads",            path: "/downloads",                desc: "Download offline installer bundles, Pi OS images, and setup scripts for air-gapped deployments." },
];

const PI_FLEET = [
  { title: "Fleet Live",           path: "/fleet-live",               desc: "Real-time cluster control — see every Pi's health, version, and ARCS status live. Issue commands directly from the Hub." },
  { title: "Pi Direct Provision",  path: "/pi-crossover-provision",   desc: "Adding a new Pi? Connect via crossover cable and provision it directly — no network required." },
  { title: "Fleet Sovereign Ops",  path: "/fleet-ops-panel",          desc: "Send commands to your entire Pi fleet at once, check every node's status, and verify the integrity chain." },
  { title: "Pi Telemetry Mesh",    path: "/pi-telemetry",             desc: "Live view of every Pi's heartbeat, signal strength, and performance — spot a problem before it becomes an outage." },
  { title: "Offline Ops",          path: "/spiderclaw-offline-ops",   desc: "Running on a classified or disconnected network? Manage your fleet with no internet connection required." },
  { title: "Live Demo Dashboard",  path: "/demo-live",                desc: "Walk your team or leadership through the full system running live — all sovereign services in one view." },
];

const COLOR_MAP: Record<string, { border: string; bg: string; text: string; dot: string; num: string }> = {
  indigo: { border: "border-indigo-500/30",  bg: "bg-indigo-500/5",  text: "text-indigo-400",  dot: "bg-indigo-500",  num: "bg-indigo-500/20 border-indigo-500/40 text-indigo-300" },
  blue:   { border: "border-blue-500/30",    bg: "bg-blue-500/5",    text: "text-blue-400",    dot: "bg-blue-500",    num: "bg-blue-500/20 border-blue-500/40 text-blue-300"   },
  cyan:   { border: "border-cyan-500/30",    bg: "bg-cyan-500/5",    text: "text-cyan-400",    dot: "bg-cyan-500",    num: "bg-cyan-500/20 border-cyan-500/40 text-cyan-300"   },
  teal:   { border: "border-teal-500/30",    bg: "bg-teal-500/5",    text: "text-teal-400",    dot: "bg-teal-500",    num: "bg-teal-500/20 border-teal-500/40 text-teal-300"   },
  violet: { border: "border-violet-500/30",  bg: "bg-violet-500/5",  text: "text-violet-400",  dot: "bg-violet-500",  num: "bg-violet-500/20 border-violet-500/40 text-violet-300" },
};

type EpochStatus = { epoch: number; pk_fingerprint: string; status: string } | null;

export default function SovereignHubPage() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [pqrEpoch, setPqrEpoch] = useState<EpochStatus>(null);
  const [hubConnectedState, setHubConnectedState] = useState<boolean | null>(null);
  const [lnaReconcile, setLnaReconcile] = useState<Record<string, unknown> | null>(null);

  const doFetch = useCallback(
    (url: string) => hubFetch(url, {}, clerkUserId),
    [clerkUserId],
  );

  useEffect(() => {
    doFetch(`${API}api/pqr/current-epoch`).then(async r => {
      if (r.ok) {
        const d = await r.json() as Record<string, unknown>;
        if (d["epoch"]) setPqrEpoch(d as unknown as EpochStatus);
      }
    }).catch(() => {});
    // Basic hub connectivity check
    doFetch(`${API}api/hub-ta/status`).then(r => setHubConnectedState(r.ok)).catch(() => setHubConnectedState(false));
    // FAM-LNA: Cross-View Reconciler — latest scan summary
    doFetch(`${API}api/lna/reconcile`).then(async r => {
      if (r.ok) { const d = await r.json(); if (!d.noData) setLnaReconcile(d); }
    }).catch(() => {});
  }, [doFetch]);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Sovereign Hub"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Sovereign Hub Status", rows: [
            { label: "PQ Epoch", value: pqrEpoch != null ? String(pqrEpoch) : "—" },
            { label: "Hub Connected", value: hubConnectedState },
          ]},
        ]}
      />

      {/* Mac strip */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse — Sovereign Deploy Package — Start Here
        </span>
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${hubConnectedState === true ? "bg-emerald-500" : hubConnectedState === false ? "bg-red-500" : "bg-slate-600"} animate-pulse`} />
          <span className="text-slate-500">{hubConnectedState === true ? "Hub online" : hubConnectedState === false ? "Hub offline" : "checking…"}</span>
        </div>
      </div>

      {/* Hero */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-mono text-emerald-500 tracking-widest uppercase">
            Sovereign Deploy Package · 5-Layer Chain · GP-NP-122 through GP-NP-126
          </span>
        </div>
        <h1 className="text-4xl font-bold text-white mb-2">Cluster Control Center</h1>
        <p className="text-slate-400 text-sm max-w-3xl leading-relaxed mb-4">
          This is your command center once a Pi is connected. Work through the five security steps
          in order — each one builds on the last. After setup, use Hub Management to monitor your
          fleet, gather logs, respond to threats, and keep your compliance posture current.
          Every action is cryptographically sealed so you always have proof of what happened and when.
        </p>
        <div className="flex flex-wrap gap-2">
          {["NIST SP 800-53","CMMC L2","IEC 62443","NERC CIP-005","FIPS 140-3 / 197 / 203","NSA CNSA 2.0","EO 14028"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400/80 border border-emerald-500/20">{b}</span>
          ))}
        </div>
      </div>

      {/* ── 5-Layer Chain ─────────────────────────────────────────────────────── */}
      <div className="mb-8">
        <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          Step-by-step security setup — complete these in order when connecting a Pi
        </h2>
        <div className="space-y-3">
          {CHAIN.map((c, i) => {
            const cl = COLOR_MAP[c.color];
            const isLast = i === CHAIN.length - 1;
            return (
              <div key={c.step} className="relative">
                {/* Connector line */}
                {!isLast && (
                  <div className="absolute left-[19px] top-full h-3 w-0.5 bg-[#2a2a3a] z-10" />
                )}
                <Link href={c.path}>
                  <div className={`group rounded-xl border ${cl.border} ${cl.bg} px-5 py-4 cursor-pointer hover:brightness-125 transition-all duration-200`}>
                    <div className="flex items-start gap-4">
                      {/* Step number */}
                      <div className={`shrink-0 w-9 h-9 rounded-full border flex items-center justify-center text-sm font-bold font-mono ${cl.num}`}>
                        {c.step}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-0.5">
                          <span className={`text-base font-semibold ${cl.text}`}>{c.title}</span>
                          <span className="text-[10px] font-mono text-slate-600">{c.family}</span>
                          <span className="text-[10px] font-mono text-slate-400">{c.gp}</span>
                          {/* Live status for PQR */}
                          {c.statusEndpoint && pqrEpoch && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-400">
                              Epoch {(pqrEpoch as { epoch: number }).epoch} active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mb-2 leading-relaxed">{c.description}</p>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {c.regs.map(r => (
                            <span key={r} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#0e0e18] border border-[#2a2a3a] text-slate-600">{r}</span>
                          ))}
                          <span className={`ml-auto text-[10px] font-mono ${cl.text} group-hover:translate-x-1 transition-transform`}>
                            Open panel →
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Hub Setup + Pi Fleet ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">

        {/* Hub Setup */}
        <div>
          <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
            Hub Setup · Pre-deployment
          </h2>
          <div className="space-y-2">
            {HUB_SETUP.map(item => (
              <Link href={item.path} key={item.path}>
                <div className="group bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 cursor-pointer hover:border-slate-600/50 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-300 font-medium group-hover:text-white transition-colors">{item.title}</span>
                    <span className="text-slate-400 group-hover:text-slate-400 transition-colors text-xs font-mono">→</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Pi Fleet */}
        <div>
          <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
            Pi Fleet · Operations
          </h2>
          <div className="space-y-2">
            {PI_FLEET.map(item => (
              <Link href={item.path} key={item.path}>
                <div className="group bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 cursor-pointer hover:border-slate-600/50 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-300 font-medium group-hover:text-white transition-colors">{item.title}</span>
                    <span className="text-slate-400 group-hover:text-slate-400 transition-colors text-xs font-mono">→</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ── Network Visibility — Two Perspectives ────────────────────────────── */}
      <div className="mb-6">
        <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-1">
          Network Visibility · Cloud outside view + Desktop Agent inside view
        </h2>
        <p className="text-xs text-slate-700 mb-3 leading-relaxed">
          A compromised Pi can look healthy from the cloud while behaving abnormally on the LAN. Cross-referencing both perspectives closes that gap.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cloud Hub — Outside View */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-mono text-emerald-500 tracking-widest uppercase">Cloud Hub — Outside View</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed mb-3">
              The Hub watches your Pi devices from the internet — it sees what each Pi exposes outward: which ports are open, what responses they serve, how they respond to cloud requests.
            </p>
            <div className="space-y-1.5">
              {["External port & service fingerprint", "Cloud-reachability probe per Pi", "Cert validity + TLS version check", "Response-time anomaly detection"].map(item => (
                <div key={item} className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="text-emerald-500 font-bold">✓</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Agent — Inside View (FAM-LNA live data) */}
          <div className={`bg-[#0f1316] rounded-xl p-5 border transition-colors ${
            lnaReconcile
              ? (lnaReconcile.posture === "CRITICAL" ? "border-red-500/30" : lnaReconcile.posture === "WARNING" ? "border-amber-500/25" : "border-emerald-500/20")
              : "border-emerald-500/15"
          }`}>
            <div className="flex items-center gap-2 mb-3">
              <div className={`h-2 w-2 rounded-full ${lnaReconcile ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
              <span className={`text-xs font-mono tracking-widest uppercase ${lnaReconcile ? "text-emerald-500" : "text-amber-500/80"}`}>
                Desktop Agent — Inside View
              </span>
              <span className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                lnaReconcile
                  ? lnaReconcile.posture === "CRITICAL"
                    ? "bg-red-500/10 border-red-500/30 text-red-400"
                    : lnaReconcile.posture === "WARNING"
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                  : "bg-amber-500/10 border-amber-500/20 text-amber-400/70"
              }`}>
                {lnaReconcile ? (lnaReconcile.posture as string) : "Not connected"}
              </span>
            </div>

            {lnaReconcile ? (
              <>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  {[
                    { label: "Devices",     value: lnaReconcile.totalDevices, color: "text-slate-200" },
                    { label: "Pi Nodes",    value: lnaReconcile.piCount,      color: "text-emerald-400" },
                    { label: "LAN-Only Pi", value: lnaReconcile.lanOnlyPis,   color: "text-amber-400" },
                    { label: "Rogues",      value: lnaReconcile.rogueCount,   color: (lnaReconcile.rogueCount as number) > 0 ? "text-red-400" : "text-slate-500" },
                  ].map(s => (
                    <div key={s.label} className="bg-[#0a0d10] rounded-lg px-3 py-2">
                      <div className={`text-base font-mono font-bold ${s.color}`}>{s.value as number}</div>
                      <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">{s.label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex-1 h-1.5 bg-[#161620] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (lnaReconcile.discrepancyScore as number) === 0 ? "bg-emerald-500"
                        : (lnaReconcile.discrepancyScore as number) < 25 ? "bg-blue-500"
                        : (lnaReconcile.discrepancyScore as number) < 50 ? "bg-amber-500"
                        : "bg-red-500"
                      }`}
                      style={{ width: `${lnaReconcile.discrepancyScore}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-600">
                    discrepancy {lnaReconcile.discrepancyScore as number}/100
                  </span>
                </div>
                <Link href="/lan-network-analyst" className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-500 hover:text-emerald-400 transition-colors">
                  Open LAN Network Analyst →
                </Link>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-500 leading-relaxed mb-3">
                  The Desktop Agent scans your LAN from inside the subnet — ARP discovery, mDNS, inside-facing ports, and rogue device flagging. Cross-referencing with the cloud Hub view closes the visibility gap.
                </p>
                <div className="space-y-1.5 mb-4">
                  {["LAN-side ARP discovery + mDNS", "Inside-facing port fingerprint", "Rogue device flagging", "Cross-view discrepancy score"].map(item => (
                    <div key={item} className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="text-amber-500/60 font-bold">–</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <a href="/sovereign-desktop-agent" className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-500 hover:text-emerald-400 transition-colors">
                  Install the Sovereign Desktop Agent to enable →
                </a>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Regulatory Coverage Map ───────────────────────────────────────────── */}
      <div className="mb-6">
        <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          Regulatory Coverage · Every layer mapped
        </h2>
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-[#2a2a3a]">
                <th className="text-left px-4 py-2.5 text-slate-600 font-medium">Regulation</th>
                {CHAIN.map(c => (
                  <th key={c.step} className={`text-center px-2 py-2.5 ${COLOR_MAP[c.color].text} font-medium`}>
                    {c.family.replace("FAM-", "")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "NIST SP 800-53 IA",   cover: [true,  true,  false, false, false] },
                { label: "NIST SP 800-53 AC",   cover: [true,  true,  false, true,  false] },
                { label: "NIST SP 800-53 SC",   cover: [false, false, true,  true,  true ] },
                { label: "NIST SP 800-53 AU",   cover: [true,  true,  true,  true,  true ] },
                { label: "NIST SP 800-53 SI",   cover: [true,  false, false, true,  true ] },
                { label: "CMMC L2 IA",          cover: [true,  true,  false, false, false] },
                { label: "CMMC L2 SC",          cover: [false, false, true,  true,  true ] },
                { label: "CMMC L2 AC",          cover: [true,  true,  false, true,  false] },
                { label: "FIPS 140-3 / 197",    cover: [true,  true,  true,  false, false] },
                { label: "FIPS 203 (ML-KEM)",   cover: [false, false, false, false, true ] },
                { label: "NSA CNSA 2.0",        cover: [false, false, true,  false, true ] },
                { label: "IEC 62443",           cover: [false, false, false, true,  false] },
                { label: "NERC CIP-005",        cover: [false, false, false, true,  false] },
                { label: "EO 14028",            cover: [false, false, false, true,  true ] },
                { label: "NIST SP 800-208",     cover: [false, false, false, false, true ] },
              ].map((row, ri) => (
                <tr key={row.label} className={`border-b border-[#1a1a28] ${ri % 2 === 0 ? "" : "bg-[#0e0e18]/40"}`}>
                  <td className="px-4 py-2 text-slate-500">{row.label}</td>
                  {row.cover.map((yes, ci) => {
                    const cl = COLOR_MAP[CHAIN[ci]!.color];
                    return (
                      <td key={ci} className="text-center px-2 py-2">
                        {yes ? <span className={`${cl.text} font-bold`}>✓</span> : <span className="text-slate-400">–</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Deployment Checklist ─────────────────────────────────────────────── */}
      <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
        <h2 className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-4">
          Deployment Checklist · Run in order
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs font-mono text-slate-500">
          {[
            "1. Install Hub bundle on MacBook Pro (Downloads)",
            "2. Run Hub Provision Panel — push Pi bundles",
            "3. Mac Hub Readiness — pre-flight checklist",
            "4. Pi Identity Attestation — enroll each Pi node",
            "5. Hub Token Authority — confirm scoped JWTs issuing",
            "6. Fleet Command Crypto — send test command to fleet",
            "7. Hub Network Control — assign VLANs and DNS records",
            "8. PQ Key Rotation — run first epoch key ceremony",
            "9. Mission Ops Center — start first mission",
            "10. Fleet Sovereign Ops — confirm all nodes green",
            "11. Pi Telemetry Mesh — validate heartbeat mesh",
            "12. Export compliance evidence from each chain panel",
          ].map(step => (
            <div key={step} className="flex items-start gap-2 py-1">
              <span className="text-slate-400 mt-0.5">☐</span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
