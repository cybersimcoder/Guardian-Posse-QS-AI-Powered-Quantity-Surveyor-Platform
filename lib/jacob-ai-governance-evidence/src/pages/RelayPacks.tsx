/**
 * FAM-EPK — Evidence Pack Keeper
 * GP-#1473–#1482
 *
 * Generate sealed audit packs (JSON + OSCAL) · Download · Relay-push · Chain of custody
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const API_BASE = import.meta.env.BASE_URL?.replace(/\/$/, "")
                   .replace("/ai-governance-evidence", "/api-server") ?? "/api-server";

function getApi(): string { return API_BASE; }

// ── helpers ───────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60)    return `${s}s ago`;
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function expired(ttl: string): boolean {
  return new Date(ttl) < new Date();
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── types ─────────────────────────────────────────────────────────────────────

interface EvidencePackMeta {
  packId:       string;
  createdAt:    string;
  format:       string;
  captureCount: number;
  controlCount: number;
  hash:         string;
  epkgTag:      string;
  epksTag:      string;
  ttlExpiry:    string;
  relayPushed?: boolean;
  deltaFrom?:   string;
  formats:      string[];
  custodyLog:   { custodyId: string; event: string; by: string; ts: string }[];
}

interface GenerateResult {
  meta:    EvidencePackMeta;
  json:    object;
  oscal:   object;
  verifier: object;
}

// ── components ────────────────────────────────────────────────────────────────

function PackCard({ pack, onRelayPush, onDownload }: {
  pack:        EvidencePackMeta;
  onRelayPush: (packId: string) => void;
  onDownload:  (packId: string, fmt: "json" | "oscal" | "verifier") => void;
}) {
  const [showCustody, setShowCustody] = useState(false);
  const isExpired = expired(pack.ttlExpiry);

  return (
    <div className={`border rounded-xl p-4 space-y-3 ${isExpired ? "border-red-500/20 bg-red-500/5" : "border-white/10 bg-white/[0.02]"}`}>
      {/* header */}
      <div className="flex items-start gap-2 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-white/60">{pack.packId.slice(0, 20)}…</span>
            {pack.relayPushed && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                ↑ Relayed
              </span>
            )}
            {pack.deltaFrom && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20">
                Δ delta
              </span>
            )}
            {isExpired && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-red-500/10 text-red-400 border border-red-500/20">
                Expired
              </span>
            )}
          </div>
          <div className="flex gap-3 mt-1 text-[11px] text-white/40 flex-wrap">
            <span>Captures: <span className="text-white/70">{pack.captureCount}</span></span>
            <span>Controls: <span className="text-white/70">{pack.controlCount}</span></span>
            <span>Formats: <span className="text-white/70">{pack.formats.join(", ")}</span></span>
            <span>Created: <span className="text-white/70">{timeAgo(pack.createdAt)}</span></span>
            <span>Expires: <span className={isExpired ? "text-red-400" : "text-white/70"}>
              {new Date(pack.ttlExpiry).toLocaleDateString()}
            </span></span>
          </div>
        </div>
      </div>

      {/* hash seal */}
      <div className="bg-black/20 rounded p-2 text-[10px] font-mono space-y-0.5">
        <div className="text-white/30">EPKS-CR (GP-#1474) · SHA-256 seal</div>
        <div className="text-white/50 truncate">{pack.hash}</div>
        <div className="text-white/20 truncate">EPKG: {pack.epkgTag.slice(0, 36)}…</div>
      </div>

      {/* actions */}
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => onDownload(pack.packId, "json")}
          className="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-xs rounded transition-colors"
        >
          ↓ JSON
        </button>
        <button
          onClick={() => onDownload(pack.packId, "oscal")}
          className="px-3 py-1.5 bg-green-700 hover:bg-green-600 text-white text-xs rounded transition-colors"
        >
          ↓ OSCAL
        </button>
        <button
          onClick={() => onDownload(pack.packId, "verifier")}
          className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white text-xs rounded transition-colors"
        >
          ↓ Verifier
        </button>
        {!pack.relayPushed && (
          <button
            onClick={() => onRelayPush(pack.packId)}
            className="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-600 text-white text-xs rounded transition-colors"
          >
            Retain Relay Reference
          </button>
        )}
        <button
          onClick={() => setShowCustody(v => !v)}
          className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-white/60 text-xs rounded transition-colors"
        >
          {showCustody ? "Hide" : "Custody"} ({pack.custodyLog?.length ?? 0})
        </button>
      </div>

      {/* custody log */}
      {showCustody && (
        <div className="space-y-1 border-t border-white/5 pt-2">
          <div className="text-[10px] text-white/30 font-mono mb-1">EPKC-CR (GP-#1475) Chain of Custody</div>
          {(pack.custodyLog ?? []).map(e => (
            <div key={e.custodyId} className="flex items-center gap-2 text-[11px] text-white/40">
              <span className={`w-16 ${e.event === "downloaded" ? "text-blue-400" : e.event === "relayed" ? "text-cyan-400" : "text-white/50"}`}>
                {e.event}
              </span>
              <span>{e.by}</span>
              <span className="ml-auto">{timeAgo(e.ts)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── page ──────────────────────────────────────────────────────────────────────

export default function RelayPacks() {
  const qc = useQueryClient();
  const [format,    setFormat]    = useState<"all" | "json" | "oscal">("all");
  const [deltaFrom, setDeltaFrom] = useState("");
  const [latestResult, setLatestResult] = useState<GenerateResult | null>(null);
  const [relayNotice, setRelayNotice] = useState('');
  const [packCache,    setPackCache]    = useState<Record<string, GenerateResult>>({});

  // Pack list
  const { data: packList, isLoading } = useQuery({
    queryKey: ["evidence-packs"],
    queryFn:  async () => {
      const r = await fetch(`${getApi()}/api/otcomply/intelligence/evidence/pack/list`);
      return r.json() as Promise<{ packs: EvidencePackMeta[] }>;
    },
    refetchInterval: 20_000,
  });

  // Generate pack
  const { mutate: doGenerate, isPending: generating } = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = { format };
      if (deltaFrom.trim()) body.deltaFrom = deltaFrom.trim();
      const r = await fetch(`${getApi()}/api/otcomply/intelligence/evidence/pack/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return r.json() as Promise<GenerateResult>;
    },
    onSuccess: (d) => {
      setLatestResult(d);
      setPackCache(prev => ({ ...prev, [d.meta.packId]: d }));
      void qc.invalidateQueries({ queryKey: ["evidence-packs"] });
    },
  });

  // Relay push existing pack
  const { mutate: doRelayPush } = useMutation({
    mutationFn: async (packId: string) => {
      const r = await fetch(`${getApi()}/api/otcomply/intelligence/evidence/pack/relay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Relay reference retention failed');
      return result;
    },
    onSuccess: (result) => {
      setRelayNotice(result.relayPushed
        ? 'Sender reported delivery; retained receiver custody must be verified separately.'
        : 'Reference retained locally. Receiver contract is not qualified; no bundle or snapshot was transmitted.');
      void qc.invalidateQueries({ queryKey: ["evidence-packs"] });
    },
    onError: (error) => setRelayNotice(error instanceof Error ? error.message : 'Relay reference retention failed'),
  });

  // Download — re-generate from server or use cache
  const handleDownload = async (packId: string, fmt: "json" | "oscal" | "verifier") => {
    let result = packCache[packId];
    if (!result) {
      const r = await fetch(
        `${getApi()}/api/otcomply/intelligence/evidence/pack/download/${packId}`,
      );
      result = await r.json() as GenerateResult;
      setPackCache(prev => ({ ...prev, [packId]: result }));
    }

    if (fmt === "json") {
      downloadBlob(JSON.stringify(result.json, null, 2), `evidence-pack-${packId.slice(0, 8)}.json`, "application/json");
    } else if (fmt === "oscal") {
      downloadBlob(JSON.stringify(result.oscal, null, 2), `evidence-pack-${packId.slice(0, 8)}.oscal.json`, "application/json");
    } else {
      downloadBlob(JSON.stringify(result.verifier, null, 2), `verifier-${packId.slice(0, 8)}.json`, "application/json");
    }

    // Record custody event
    await fetch(`${getApi()}/api/otcomply/intelligence/evidence/pack/custody/${packId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "downloaded", by: "browser" }),
    });
    void qc.invalidateQueries({ queryKey: ["evidence-packs"] });
  };

  const packs = (packList?.packs ?? []).slice().reverse();

  const inventionStrip = [
    "EPKG-CR #1473", "EPKS-CR #1474", "EPKC-CR #1475", "EPKT-CR #1476",
    "EPKD-CR #1477", "EPKR-CR #1478", "EPKV-CR #1479", "EPKA-CR #1480",
    "EPKM-CR #1481", "EPKSD-CR #1482",
  ];

  return (
    <div className="min-h-screen bg-[#0d1117] text-white p-6 max-w-5xl mx-auto space-y-6">
      {/* header */}
      <div className="space-y-1">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-bold text-white/90">Evidence Pack Keeper</h1>
          <p className="text-xs text-amber-300">Bundle relay is local-reference-only until protected receiver custody is qualified. Historical sender marks do not establish GP acceptance.</p>
          {relayNotice && <p role="status" className="text-sm text-amber-300">{relayNotice}</p>}
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
            FAM-EPK · GP-#1473–#1482
          </span>
        </div>
        <p className="text-sm text-white/40">
          Generate cryptographically sealed audit packs in JSON + OSCAL format.
          Download directly or relay-deliver to auditors via the GP relay.
        </p>
      </div>

      {/* generate panel */}
      <div className="p-5 bg-white/[0.03] border border-white/10 rounded-xl space-y-4">
        <div className="text-sm font-medium text-white/80">Generate New Pack</div>

        <div className="flex gap-3 flex-wrap items-end">
          {/* format selector */}
          <div className="space-y-1">
            <label className="text-xs text-white/40">Format (EPKM-CR)</label>
            <div className="flex gap-1.5">
              {(["all", "json", "oscal"] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`px-3 py-1.5 text-xs rounded border transition-colors ${
                    format === f
                      ? "bg-blue-600 border-blue-500 text-white"
                      : "bg-white/[0.03] border-white/10 text-white/50 hover:text-white/80"
                  }`}
                >
                  {f === "all" ? "JSON + OSCAL" : f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* delta from */}
          <div className="space-y-1 flex-1 min-w-[200px]">
            <label className="text-xs text-white/40">Delta from pack ID (EPKD-CR, optional)</label>
            <input
              value={deltaFrom}
              onChange={e => setDeltaFrom(e.target.value)}
              placeholder="Leave blank for full pack"
              className="w-full bg-white/[0.05] border border-white/10 rounded px-3 py-1.5 text-xs text-white/80 placeholder-white/25 focus:outline-none focus:border-blue-500/50"
            />
          </div>

          <button
            onClick={() => doGenerate()}
            disabled={generating}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded transition-colors"
          >
            {generating ? "Generating…" : "Generate Pack"}
          </button>
        </div>

        {/* latest result */}
        {latestResult && (
          <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-green-400">✓</span>
              <span className="text-white/80">Pack generated and sealed</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono">
              <span className="text-white/40">Pack ID:</span>
              <span className="text-white/70">{latestResult.meta.packId.slice(0, 24)}…</span>
              <span className="text-white/40">Captures:</span>
              <span className="text-white/70">{latestResult.meta.captureCount}</span>
              <span className="text-white/40">SHA-256:</span>
              <span className="text-white/70 truncate">{latestResult.meta.hash.slice(0, 28)}…</span>
              <span className="text-white/40">EPKG-CR:</span>
              <span className="text-white/70 truncate">{latestResult.meta.epkgTag.slice(0, 28)}…</span>
              <span className="text-white/40">Expires:</span>
              <span className="text-white/70">{new Date(latestResult.meta.ttlExpiry).toLocaleDateString()}</span>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => downloadBlob(JSON.stringify(latestResult.json, null, 2), `evidence-pack-${latestResult.meta.packId.slice(0,8)}.json`, "application/json")}
                className="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-xs rounded">
                ↓ JSON
              </button>
              <button onClick={() => downloadBlob(JSON.stringify(latestResult.oscal, null, 2), `evidence-pack-${latestResult.meta.packId.slice(0,8)}.oscal.json`, "application/json")}
                className="px-3 py-1.5 bg-green-700 hover:bg-green-600 text-white text-xs rounded">
                ↓ OSCAL
              </button>
              <button onClick={() => downloadBlob(JSON.stringify(latestResult.verifier, null, 2), `verifier-${latestResult.meta.packId.slice(0,8)}.json`, "application/json")}
                className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white text-xs rounded">
                ↓ Verifier
              </button>
            </div>
          </div>
        )}
      </div>

      {/* pack list */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-white/70">Generated Packs</span>
          <span className="text-xs text-white/30">{packs.length} total</span>
        </div>
        {isLoading && <div className="text-xs text-white/30 py-4">Loading packs…</div>}
        {!isLoading && packs.length === 0 && (
          <div className="text-xs text-white/30 py-6 text-center border border-dashed border-white/10 rounded-xl">
            No packs yet. Generate your first pack above.
          </div>
        )}
        {packs.map(p => (
          <PackCard
            key={p.packId}
            pack={p}
            onRelayPush={doRelayPush}
            onDownload={handleDownload}
          />
        ))}
      </div>

      {/* invention strip */}
      <div className="border-t border-white/5 pt-4">
        <p className="text-[10px] text-white/20 font-mono mb-2">FAM-EPK — Guardian Posse Inventions</p>
        <div className="flex flex-wrap gap-1.5">
          {inventionStrip.map(i => (
            <span key={i} className="px-2 py-0.5 rounded text-[9px] font-mono bg-white/[0.03] text-white/30 border border-white/5">
              {i}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
