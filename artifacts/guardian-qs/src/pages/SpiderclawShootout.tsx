import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

interface ShootoutResult {
  prompt: string;
  a: { model: string; ok: boolean; content?: string; ms?: number; totalTokens?: number; error?: string };
  b: { model: string; ok: boolean; content?: string; ms?: number; totalTokens?: number; error?: string };
}

interface VaultEntry { id: number; title: string; prompt: string; model: string | null; domain_tag: string | null; win_count: number; }

export default function SpiderclawShootout() {
  const [models, setModels] = useState<string[]>([]);
  const [modelA, setModelA] = useState("");
  const [modelB, setModelB] = useState("");
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ShootoutResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [vault, setVault] = useState<VaultEntry[]>([]);
  const [saveTitle, setSaveTitle] = useState("");
  const [saveTag, setSaveTag] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveWinner, setSaveWinner] = useState<"a" | "b" | null>(null);

  useEffect(() => {
    fetch(`${API}/api/spiderclaw/shootout/models`).then(r => r.json()).then((d: { models: string[] }) => {
      setModels(d.models ?? []);
      if (d.models?.[0]) setModelA(d.models[0]);
      if (d.models?.[1]) setModelB(d.models[1]);
    }).catch(() => {});
    loadVault();
  }, []);

  async function loadVault() {
    const r = await fetch(`${API}/api/spiderclaw/prompt-vault`);
    if (r.ok) setVault(await r.json());
  }

  async function run() {
    if (!prompt.trim() || !modelA || !modelB) return;
    setRunning(true); setResult(null); setError(null); setSaveWinner(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/shootout/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), modelA, modelB }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResult(d);
    } catch (e) { setError((e as Error).message); }
    finally { setRunning(false); }
  }

  async function pickWinner(side: "a" | "b") {
    if (!result) return;
    setSaveWinner(side);
    setSaveTitle(`${result[side].model} — ${prompt.slice(0, 40)}`);
  }

  async function saveToVault() {
    if (!saveTitle.trim() || !result || !saveWinner) return;
    setSaving(true);
    try {
      const winner = result[saveWinner];
      await fetch(`${API}/api/spiderclaw/prompt-vault`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: saveTitle.trim(), prompt: result.prompt, model: winner.model, domain_tag: saveTag || null }),
      });
      if (saveWinner) {
        await fetch(`${API}/api/spiderclaw/prompt-vault/${vault[0]?.id}/win`, { method: "PATCH" }).catch(() => {});
      }
      setSaveWinner(null); setSaveTitle(""); setSaveTag("");
      loadVault();
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }

  async function deleteVault(id: number) {
    await fetch(`${API}/api/spiderclaw/prompt-vault/${id}`, { method: "DELETE" });
    loadVault();
  }

  const modelOptions = models.length ? models : ["llama3.1", "mistral", "phi3", "gemma2"];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-10">
      <div>
        <h1 className="text-2xl font-bold">Model Shootout</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Invention #9 — Fire the same prompt at two local models simultaneously. Pick the winner — it goes straight to your Prompt Vault.
        </p>
      </div>

      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-4 py-3 rounded">{error}</div>}

      {/* ── Setup ── */}
      <section className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Model A</label>
            <select className="w-full bg-background border border-border rounded px-3 py-2 text-sm" value={modelA} onChange={e => setModelA(e.target.value)}>
              {modelOptions.map(m => <option key={m} value={m}>{m}</option>)}
              <option value="">— custom —</option>
            </select>
            {modelA === "" && <input className="mt-2 w-full bg-background border border-border rounded px-3 py-2 text-sm" placeholder="Enter model name" onChange={e => setModelA(e.target.value)} />}
          </div>
          <div>
            <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Model B</label>
            <select className="w-full bg-background border border-border rounded px-3 py-2 text-sm" value={modelB} onChange={e => setModelB(e.target.value)}>
              {modelOptions.map(m => <option key={m} value={m}>{m}</option>)}
              <option value="">— custom —</option>
            </select>
            {modelB === "" && <input className="mt-2 w-full bg-background border border-border rounded px-3 py-2 text-sm" placeholder="Enter model name" onChange={e => setModelB(e.target.value)} />}
          </div>
        </div>

        <textarea
          className="w-full bg-background border border-border rounded px-3 py-2 text-sm h-28 resize-none"
          placeholder="Enter your prompt here…"
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />

        <button
          className="bg-primary text-primary-foreground text-sm px-6 py-2 rounded disabled:opacity-50"
          onClick={run}
          disabled={running || !prompt.trim() || !modelA || !modelB}
        >
          {running ? "Running both models…" : "⚡ Run Shootout"}
        </button>
      </section>

      {/* ── Results ── */}
      {result && (
        <section className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {(["a", "b"] as const).map(side => {
              const r = result[side];
              const isWinner = saveWinner === side;
              return (
                <div key={side} className={`border rounded p-4 space-y-3 ${isWinner ? "border-primary bg-primary/5" : "border-border"}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{r.model}</span>
                    {r.ok && (
                      <div className="flex gap-3 text-xs text-muted-foreground">
                        <span>{r.ms}ms</span>
                        <span>{r.totalTokens} tok</span>
                      </div>
                    )}
                  </div>
                  {r.ok
                    ? <p className="text-sm leading-relaxed whitespace-pre-wrap">{r.content}</p>
                    : <p className="text-red-400 text-sm">{r.error}</p>
                  }
                  {r.ok && (
                    <button
                      className={`text-xs px-3 py-1 rounded border ${isWinner ? "border-primary text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
                      onClick={() => pickWinner(side)}
                    >
                      {isWinner ? "✓ Winner selected" : "Pick as winner →"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {saveWinner && (
            <div className="border border-primary/40 bg-primary/5 rounded p-4 space-y-3">
              <p className="text-sm font-medium">Save to Prompt Vault</p>
              <div className="flex gap-2">
                <input className="flex-1 bg-background border border-border rounded px-3 py-1.5 text-sm" placeholder="Title" value={saveTitle} onChange={e => setSaveTitle(e.target.value)} />
                <input className="w-36 bg-background border border-border rounded px-3 py-1.5 text-sm" placeholder="Tag (optional)" value={saveTag} onChange={e => setSaveTag(e.target.value)} />
                <button className="bg-primary text-primary-foreground text-sm px-4 py-1.5 rounded disabled:opacity-50" onClick={saveToVault} disabled={saving || !saveTitle.trim()}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Prompt Vault ── */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold border-b border-border pb-2">
          Prompt Vault <span className="text-muted-foreground font-normal text-sm">({vault.length})</span>
        </h2>
        {vault.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved prompts yet. Pick a winner above to save your first one.</p>
        ) : (
          <ul className="space-y-2">
            {vault.map(v => (
              <li key={v.id} className="border border-border rounded px-4 py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{v.title}</span>
                    {v.domain_tag && <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">{v.domain_tag}</span>}
                    {v.model && <span className="text-xs text-muted-foreground font-mono">{v.model}</span>}
                    <span className="text-xs text-muted-foreground">{v.win_count} win{v.win_count !== 1 ? "s" : ""}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 truncate">{v.prompt}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button className="text-xs text-primary hover:underline" onClick={() => setPrompt(v.prompt)}>Use</button>
                  <button className="text-xs text-red-400 hover:text-red-300" onClick={() => deleteVault(v.id)}>×</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
