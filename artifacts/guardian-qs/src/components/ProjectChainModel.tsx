/**
 * ProjectChainModel — animated node-graph for the Guardian QS dashboard.
 * Shows the live projects chain flowing INTO the GP™ Dashboard hub, then
 * outbound to the full GP platform (SpiderClaw, PQC Enclave, VeriGate, CMMC)
 * and external apps (Kojie Tools, AutoSpec, CRM, PCM^RTOS Grid).
 *
 * Pattern adapted from SpiderWebSvg in SpiderclawV2.tsx — pulse dots travel
 * along the connection lines at 80 ms intervals via setInterval.
 */

import { useState, useEffect, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import { useLocation } from "wouter";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PulseItem {
  id: number;
  fromX: number; fromY: number;
  toX: number;   toY: number;
  t: number;
  color: string;
}

// ── Layout constants ──────────────────────────────────────────────────────────

// SVG viewBox "0 0 300 160"
const CX = 150; const CY = 80;

/** Right-side GP Platform nodes — always visible */
const RIGHT_NODES = [
  { key: "sc2",     label: "SpiderClaw V2",  sub: "FAM-SC2",        x: 245, y: 38,  color: "#00E5FF", href: "/spiderclaw-v2",          ext: false },
  { key: "pqe",     label: "PQC Enclave",    sub: "ML-KEM-768",     x: 245, y: 68,  color: "#8B5CF6", href: "/projects",               ext: false },
  { key: "verigate",label: "VeriGate",       sub: "Evidence",       x: 245, y: 98,  color: "#34D399", href: "/verified-legal-ai/",     ext: true  },
  { key: "cmmc",    label: "CMMC L2",        sub: "Evidence Hub",   x: 245, y: 128, color: "#F97316", href: "/cmmc-evidence",          ext: false },
] as const;

/** Corner external-app nodes */
const CORNER_NODES = [
  { key: "kojie",    label: "Kojie Tools",    sub: "263 calcs",   x: 92,  y: 16,  color: "#FB7185", href: "/kojie-tools/",   ext: true  },
  { key: "autospec", label: "AutoSpec",       sub: "28+ calcs",   x: 208, y: 16,  color: "#F59E0B", href: "/kojie-tools/",   ext: true  },
  { key: "crm",      label: "Guardian CRM",   sub: "Provable BD", x: 92,  y: 148, color: "#60A5FA", href: "/guardian-crm/",  ext: true  },
  { key: "grid",     label: "PCM^RTOS Grid",  sub: "GP-NP-63",    x: 208, y: 148, color: "#A78BFA", href: "/guardianposse-grid/", ext: true  },
] as const;

// ── Component ─────────────────────────────────────────────────────────────────

export function ProjectChainModel({
  projects,
}: {
  projects: { id: number; name: string }[];
}) {
  const [, navigate] = useLocation();
  const [pulses, setPulses] = useState<PulseItem[]>([]);
  const pidRef = useRef(0);

  // Compute project node positions (up to 5 visible)
  const projNodes = useMemo(() => {
    const visible = projects.slice(0, 5);
    if (visible.length === 0) {
      return [{ id: 0, name: "New Project", x: 38, y: CY, color: "#4B5563", phantom: true }];
    }
    const total = visible.length;
    const spacing = Math.min(30, 90 / total);
    const yStart = CY - ((total - 1) * spacing) / 2;
    return visible.map((p, i) => ({
      id: p.id,
      name: p.name,
      x: 38,
      y: yStart + i * spacing,
      color: "#A78BFA",
      phantom: false,
    }));
  }, [projects]);

  // Keep refs fresh so the interval closure never goes stale
  const projNodesRef = useRef(projNodes);
  projNodesRef.current = projNodes;

  const allTargets = useMemo(
    () => [
      ...RIGHT_NODES.map(n => ({ x: n.x, y: n.y, color: n.color })),
      ...CORNER_NODES.map(n => ({ x: n.x, y: n.y, color: n.color })),
    ],
    [],
  );
  const allTargetsRef = useRef(allTargets);
  allTargetsRef.current = allTargets;

  useEffect(() => {
    const iv = setInterval(() => { // eslint-disable-line
      setPulses(prev => {
        let next = prev
          .map(p => ({ ...p, t: p.t + 0.038 }))
          .filter(p => p.t < 1);

        const pn = projNodesRef.current;
        const tn = allTargetsRef.current;

        // Inbound: project → hub
        if (Math.random() > 0.48 && pn.length > 0) {
          const src = pn[Math.floor(Math.random() * pn.length)];
          next = [...next, {
            id: ++pidRef.current,
            fromX: src.x, fromY: src.y,
            toX: CX, toY: CY,
            t: 0, color: src.color,
          }];
        }
        // Outbound: hub → platform/external
        if (Math.random() > 0.42 && tn.length > 0) {
          const dst = tn[Math.floor(Math.random() * tn.length)];
          next = [...next, {
            id: ++pidRef.current,
            fromX: CX, fromY: CY,
            toX: dst.x, toY: dst.y,
            t: 0, color: dst.color,
          }];
        }
        return next;
      });
    }, 450);
    return () => clearInterval(iv);
  }, []);

  function open(href: string, ext: boolean) {
    if (ext) window.open(href, "_blank", "noopener,noreferrer");
    else navigate(href);
  }

  const abbrev = (s: string, max = 10) => s.length > max ? s.slice(0, max - 1) + "…" : s;

  return (
    <div className="rounded-2xl border border-border/40 bg-black/20 overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border/30 bg-black/10">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-amber-400">
            GP Platform Chain · Live
          </span>
        </div>
        <span className="text-[10px] font-mono text-muted-foreground/50">
          {projects.length} project{projects.length !== 1 ? "s" : ""} &middot;{" "}
          {RIGHT_NODES.length + CORNER_NODES.length} platform connections
        </span>
      </div>

      {/* ── SVG Canvas ─────────────────────────────────────────────────────── */}
      <svg
        viewBox="0 0 300 160"
        className="w-full select-none"
        style={{ maxHeight: 340 }}
        aria-label="Guardian QS platform connection diagram"
      >
        {/* Grid hint */}
        <defs>
          <pattern id="pcm-grid" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.4" />
          </pattern>
        </defs>
        <rect width="300" height="160" fill="url(#pcm-grid)" />

        {/* ── Connection lines: projects → hub ─────────────────────────────── */}
        {projNodes.map(p => (
          <line
            key={`pl-${p.id}`}
            x1={p.x} y1={p.y} x2={CX} y2={CY}
            stroke={p.color} strokeWidth="0.35" opacity="0.22"
            strokeDasharray="2 2"
          />
        ))}

        {/* ── Connection lines: hub → right-platform ───────────────────────── */}
        {RIGHT_NODES.map(n => (
          <line
            key={`rl-${n.key}`}
            x1={CX} y1={CY} x2={n.x} y2={n.y}
            stroke={n.color} strokeWidth="0.35" opacity="0.22"
            strokeDasharray="2 2"
          />
        ))}

        {/* ── Connection lines: hub → corner-external ──────────────────────── */}
        {CORNER_NODES.map(n => (
          <line
            key={`cc-${n.key}`}
            x1={CX} y1={CY} x2={n.x} y2={n.y}
            stroke={n.color} strokeWidth="0.25" opacity="0.14"
            strokeDasharray="3 3"
          />
        ))}

        {/* ── Orbit rings ──────────────────────────────────────────────────── */}
        <circle cx={CX} cy={CY} r="18" stroke="#F59E0B" strokeWidth="0.3" fill="none" opacity="0.18" />
        <circle cx={CX} cy={CY} r="38" stroke="#F59E0B" strokeWidth="0.2" fill="none" opacity="0.07" />

        {/* ── Pulse dots ───────────────────────────────────────────────────── */}
        {pulses.map(p => (
          <circle
            key={p.id}
            cx={p.fromX + (p.toX - p.fromX) * p.t}
            cy={p.fromY + (p.toY - p.fromY) * p.t}
            r="1.4"
            fill={p.color}
            opacity={Math.max(0, 0.95 - p.t * 0.4)}
          />
        ))}

        {/* ── Center: GP™ Dashboard hub ────────────────────────────────────── */}
        <rect
          x={CX - 24} y={CY - 13}
          width="48" height="26" rx="3.5"
          fill="#F59E0B18" stroke="#F59E0B" strokeWidth="0.8"
        />
        {/* Breathing ring */}
        <motion.rect
          x={CX - 24} y={CY - 13}
          width="48" height="26" rx="3.5"
          fill="none" stroke="#F59E0B" strokeWidth="0.5"
          animate={{ opacity: [0.35, 0.08, 0.35] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        <text x={CX} y={CY - 1.5} textAnchor="middle" fontSize="6" fill="#F59E0B" fontWeight="bold">
          GP™ QS
        </text>
        <text x={CX} y={CY + 6} textAnchor="middle" fontSize="3.5" fill="#F59E0B" opacity="0.65">
          Dashboard Hub
        </text>

        {/* ── Project nodes (left) ─────────────────────────────────────────── */}
        {projNodes.map(p => (
          <g
            key={`pn-${p.id}`}
            onClick={() => !p.phantom && navigate(`/projects/${p.id}`)}
            style={{ cursor: p.phantom ? "default" : "pointer" }}
          >
            <rect
              x={p.x - 20} y={p.y - 9}
              width="40" height="18" rx="2.5"
              fill={`${p.color}14`} stroke={p.color}
              strokeWidth={p.phantom ? "0.3" : "0.55"}
              opacity={p.phantom ? 0.4 : 1}
            />
            <text
              x={p.x} y={p.y + 2.8}
              textAnchor="middle" fontSize="4.5"
              fill={p.color} fontWeight="bold"
              opacity={p.phantom ? 0.4 : 1}
            >
              {abbrev(p.name, 9)}
            </text>
          </g>
        ))}

        {/* ── Right platform nodes ──────────────────────────────────────────── */}
        {RIGHT_NODES.map(n => (
          <g
            key={n.key}
            onClick={() => open(n.href, n.ext)}
            style={{ cursor: "pointer" }}
          >
            <rect
              x={n.x - 23} y={n.y - 10}
              width="46" height="20" rx="2.5"
              fill={`${n.color}12`} stroke={n.color} strokeWidth="0.55"
            />
            <text x={n.x} y={n.y - 1.5} textAnchor="middle" fontSize="4.8" fill={n.color} fontWeight="bold">
              {n.label}
            </text>
            <text x={n.x} y={n.y + 5.5} textAnchor="middle" fontSize="3" fill={n.color} opacity="0.55">
              {n.sub}
            </text>
          </g>
        ))}

        {/* ── Corner external-app nodes ─────────────────────────────────────── */}
        {CORNER_NODES.map(n => (
          <g
            key={n.key}
            onClick={() => open(n.href, true)}
            style={{ cursor: "pointer" }}
          >
            <rect
              x={n.x - 22} y={n.y - 9}
              width="44" height="18" rx="2.5"
              fill={`${n.color}0e`} stroke={n.color}
              strokeWidth="0.4" opacity="0.85"
            />
            <text x={n.x} y={n.y - 0.5} textAnchor="middle" fontSize="4.2" fill={n.color} fontWeight="bold">
              {n.label}
            </text>
            <text x={n.x} y={n.y + 5.5} textAnchor="middle" fontSize="3" fill={n.color} opacity="0.5">
              {n.sub}
            </text>
          </g>
        ))}

        {/* ── Section labels ────────────────────────────────────────────────── */}
        <text x="8" y="10" fontSize="3" fill="#A78BFA" opacity="0.45" fontWeight="bold" letterSpacing="0.5">
          ACTIVE PROJECTS
        </text>
        <text x="218" y="10" fontSize="3" fill="#00E5FF" opacity="0.45" fontWeight="bold" letterSpacing="0.5">
          GP PLATFORM
        </text>
      </svg>

      {/* ── Legend ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 py-2.5 border-t border-border/30 bg-black/10">
        <span className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/60">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
          Projects → Hub
        </span>
        <span className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/60">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
          Hub → Platform
        </span>
        <span className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/60">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
          GP™ Dashboard
        </span>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground/40 hidden sm:block">
          Click any node to open
        </span>
      </div>
    </div>
  );
}
