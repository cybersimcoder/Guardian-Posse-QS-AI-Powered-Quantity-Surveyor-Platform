import { useState, useEffect, useCallback } from "react";
import { spiderclawRequest } from "@/lib/spiderclaw-request";
import { SpiderclawOperatorGuide } from "@/components/SpiderclawOperatorGuide";
import { isOfflineHub } from "@/lib/hubUrl";

interface Pack {
  id: string; name: string; description: string; category: string;
  version: string; docCount: number;
  status: "current" | "stale" | "not_ingested";
  ingestedAt: string | null; ingestedVersion: string | null;
}

const CAT_COLORS: Record<string, string> = {
  Compliance: "bg-sky-900 text-sky-300",
  Framework:  "bg-violet-900 text-violet-300",
  Technical:  "bg-amber-900 text-amber-300",
};

function StatusBadge({ status }: { status: Pack["status"] }) {
  if (status === "current")
    return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-900 text-emerald-300">Ingested ✓</span>;
  if (status === "stale")
    return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-900 text-amber-300">Stale — update available</span>;
  return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-700 text-slate-400">Not Ingested</span>;
}

export default function SpiderclawSkillPacks() {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [corpusDocs, setCorpusDocs] = useState(0);
  const [ingesting, setIngesting] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const local = isOfflineHub();

  const load = useCallback(async () => {
    if (!local) return;
    setError("");
    try {
      const [packsRes, corpusRes] = await Promise.all([
        spiderclawRequest<{ packs: Pack[] }>("/skill-packs"),
        spiderclawRequest<{ totalDocs: number }>("/skill-packs/corpus-status"),
      ]);
      setPacks(packsRes.packs ?? []);
      setCorpusDocs(corpusRes.totalDocs ?? 0);
    } catch (cause) { setPacks([]); setError(cause instanceof Error ? cause.message : "Could not load local skill packs."); }
  }, [local]);

  useEffect(() => { load(); }, [load]);

  async function ingest(packId: string) {
    setIngesting(packId);
    try {
      await spiderclawRequest(`/skill-packs/${encodeURIComponent(packId)}/ingest`, { method: "POST" });
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Ingestion failed."); }
    finally { setIngesting(null); }
  }

  async function remove(packId: string) {
    if (!window.confirm("Remove this skill pack from the local corpus? Existing job prompts are not changed.")) return;
    setRemoving(packId);
    try {
      await spiderclawRequest(`/skill-packs/${encodeURIComponent(packId)}`, { method: "DELETE" });
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Removal failed."); }
    finally { setRemoving(null); }
  }

  async function ask() {
    if (!question.trim()) return;
    setAsking(true); setAnswer("");
    try {
      const d = await spiderclawRequest<{ answer?: string; error?: string }>("/skill-packs/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      setAnswer(d.answer ?? d.error ?? "No response.");
    } catch { setAnswer("Request failed."); }
    finally { setAsking(false); }
  }

  return (
    <div className="min-h-screen bg-[#030810] text-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <SpiderclawOperatorGuide area="skills" />
        {!local && <div role="status" className="rounded border border-amber-600/50 p-4">Cloud instructions only. Open this page on your installed Hub to ingest skills or query its local model. No cloud corpus is treated as your device.</div>}
        {error && <div role="alert" className="rounded border border-red-500/40 p-4">{error}<button className="ml-3 underline" onClick={() => void load()}>Retry</button></div>}

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Skill Pack Ingestor</h1>
            <p className="text-slate-400 text-sm mt-1">Load curated compliance knowledge into your local RAG corpus before going offline.</p>
          </div>
          <div className="bg-slate-800 rounded-xl px-4 py-3 text-center">
            <div className="text-2xl font-bold text-emerald-400">{corpusDocs}</div>
            <div className="text-xs text-slate-400">Corpus Docs</div>
          </div>
        </div>

        {/* Pack Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {local && packs.map(pack => (
            <div key={pack.id} className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${CAT_COLORS[pack.category] ?? "bg-slate-700 text-slate-300"}`}>
                      {pack.category}
                    </span>
                    <span className="text-xs text-slate-500">v{pack.version}</span>
                  </div>
                  <h3 className="text-white font-semibold mt-1">{pack.name}</h3>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed">{pack.description}</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <StatusBadge status={pack.status} />
                  <div className="text-xs text-slate-500">{pack.docCount} documents</div>
                  {pack.ingestedAt && (
                    <div className="text-xs text-slate-500">Ingested {new Date(pack.ingestedAt).toLocaleDateString()}</div>
                  )}
                </div>
                <div className="flex gap-2">
                  {pack.status !== "not_ingested" && (
                    <button
                      onClick={() => remove(pack.id)}
                      disabled={removing === pack.id}
                      className="px-3 py-1.5 rounded-lg text-xs bg-red-900/40 text-red-400 hover:bg-red-900 transition disabled:opacity-50"
                    >
                      {removing === pack.id ? "Removing…" : "Remove"}
                    </button>
                  )}
                  <button
                    onClick={() => ingest(pack.id)}
                    disabled={ingesting === pack.id}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
                      pack.status === "current"
                        ? "bg-slate-700 text-slate-300 hover:bg-slate-600"
                        : "bg-sky-600 text-white hover:bg-sky-500"
                    }`}
                  >
                    {ingesting === pack.id ? "Ingesting…" : pack.status === "current" ? "Re-ingest" : pack.status === "stale" ? "Update" : "Ingest"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Ask the Corpus */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-3">
          <h2 className="text-white font-semibold">Ask the Corpus</h2>
          <p className="text-slate-400 text-xs">Query your ingested skill packs using local AI.</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => e.key === "Enter" && ask()}
              placeholder="e.g. What evidence is needed for PE.L1-3.10.1?"
              className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              onClick={ask}
              disabled={!local || asking || !question.trim()}
              className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-500 transition disabled:opacity-50"
            >
              {asking ? "…" : "Ask"}
            </button>
          </div>
          {answer && (
            <div className="bg-slate-800 rounded-lg p-4 text-sm text-slate-300 whitespace-pre-wrap leading-relaxed border border-slate-600">
              {answer}
            </div>
          )}
          {!packs.some(p => p.status !== "not_ingested") && (
            <div className="text-amber-400 text-xs">⚠ No packs ingested yet. Ingest at least one pack to enable corpus queries.</div>
          )}
        </div>

        {/* Offline Readiness */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-5">
          <h2 className="text-white font-semibold mb-3">Offline Readiness</h2>
          <div className="space-y-2">
            {[
              { label: "CMMC L1 Pack", req: true,  key: "cmmc-l1" },
              { label: "NIST CSF Pack", req: false, key: "nist-csf" },
              { label: "Firewall Hardening Pack", req: false, key: "firewall-hardening" },
            ].map(item => {
              const pack = packs.find(p => p.id === item.key);
              const ok = pack?.status === "current";
              return (
                <div key={item.key} className="flex items-center gap-3">
                  <span className={`w-4 h-4 rounded-full flex-shrink-0 ${ok ? "bg-emerald-500" : item.req ? "bg-red-500" : "bg-slate-600"}`} />
                  <span className="text-sm text-slate-300">{item.label}</span>
                  {item.req && !ok && <span className="text-xs text-red-400 font-semibold">Required for offline</span>}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
