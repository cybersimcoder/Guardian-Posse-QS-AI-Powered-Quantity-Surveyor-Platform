import { useState, useEffect, useRef } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const API = getApiBase();

interface RagDoc { id: number; title: string; chunk_count: number; created_at: string; }
interface Source { docId: number; title: string; excerpt: string; score: number; }
interface QueryResult { answer: string; sources: Source[]; }

export default function SpiderclawRag() {
  const auth = useAuth();
  const sessionReady = auth.apiSessionStatus === "ready";
  const [docs, setDocs] = useState<RagDoc[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [querying, setQuerying] = useState(false);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  async function loadDocs() {
    try {
      const r = await fetch(`${API}/api/spiderclaw/rag/docs`, { credentials: "include", headers: apiHeaders() });
      if (!r.ok) throw new Error("Corpus unavailable. Check this API session and retry.");
      setDocs(await r.json());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Corpus unavailable"); }
  }

  useEffect(() => {
    setDocs([]); setResult(null);
    if (sessionReady) void loadDocs();
  }, [sessionReady, auth.authSource, auth.userId]);

  async function handleIngest() {
    if (!title.trim() || !content.trim()) return;
    if (!sessionReady) { setError("Restore the API session before ingesting documents."); return; }
    setIngesting(true); setIngestResult(null); setError(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/rag/ingest`, {
        method: "POST",
        credentials: "include", headers: apiHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ title: title.trim(), content: content.trim() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const complete = d.stored === d.chunks && d.stored > 0 && !d.errors?.length;
      setIngestResult(`"${d.title}" — ${d.stored}/${d.chunks} chunks embedded${complete ? "" : "; input retained for recovery"}`);
      if (complete) { setTitle(""); setContent(""); }
      else setError((d.errors ?? ["No chunks retained"]).slice(0, 3).join(" · "));
      window.dispatchEvent(new Event("spiderclaw-audit-updated"));
      loadDocs();
    } catch (e) { setError((e as Error).message); }
    finally { setIngesting(false); }
  }

  function handleFile(f: File) {
    const reader = new FileReader();
    reader.onload = () => { setContent(reader.result as string); setTitle(f.name.replace(/\.[^.]+$/, "")); };
    reader.readAsText(f);
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Remove this corpus document and its chunks? Inference audit records are preserved.")) return;
    try {
      const response = await fetch(`${API}/api/spiderclaw/rag/docs/${id}`, { method: "DELETE", credentials: "include", headers: apiHeaders() });
      if (!response.ok) throw new Error("Document deletion was not confirmed; refresh before retrying.");
      void loadDocs();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Deletion unavailable"); }
  }

  async function handleQuery() {
    if (!query.trim()) return;
    if (!sessionReady) { setError("Restore the API session before querying the corpus."); return; }
    setQuerying(true); setResult(null); setError(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/rag/query`, {
        method: "POST",
        credentials: "include", headers: apiHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ query: query.trim(), topK: 5 }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResult(d);
    } catch (e) { setError((e as Error).message); }
    finally { setQuerying(false); }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-10">
      <div>
        <h1 className="text-2xl font-bold">SpiderClaw RAG</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Invention #10 — Offline retrieval-augmented generation. Paste or drop any document,
          then ask questions. Everything stays on-device.
        </p>
      </div>

      {error && (
        <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-4 py-3 rounded">
          {error}
        </div>
      )}

      {/* ── Ingest ───────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold border-b border-border pb-2">Ingest Document</h2>
        <div className="grid gap-3">
          <input
            className="bg-background border border-border rounded px-3 py-2 text-sm w-full"
            placeholder="Document title"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
          <div
            className="border-2 border-dashed border-border rounded p-4 text-center text-sm text-muted-foreground cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
          >
            <input ref={fileRef} type="file" accept=".txt,.md,.csv" className="hidden" onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
            Drop a .txt / .md / .csv file here or click to browse
          </div>
          <textarea
            className="bg-background border border-border rounded px-3 py-2 text-sm w-full h-36 resize-none font-mono"
            placeholder="…or paste document text here"
            value={content}
            onChange={e => setContent(e.target.value)}
          />
          <button
            className="self-start bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50"
            onClick={handleIngest}
            disabled={ingesting || !title.trim() || !content.trim()}
          >
            {ingesting ? "Embedding…" : "Embed & Ingest"}
          </button>
          {ingestResult && <p className="text-green-400 text-sm">{ingestResult}</p>}
        </div>
      </section>

      {/* ── Corpus ───────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold border-b border-border pb-2">
          Corpus <span className="text-muted-foreground font-normal text-sm">({docs.length} docs)</span>
        </h2>
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents ingested yet.</p>
        ) : (
          <ul className="space-y-2">
            {docs.map(d => (
              <li key={d.id} className="flex items-center justify-between border border-border rounded px-4 py-3">
                <div>
                  <span className="font-medium text-sm">{d.title}</span>
                  <span className="ml-3 text-xs text-muted-foreground">{d.chunk_count} chunks</span>
                </div>
                <button
                  className="text-xs text-red-400 hover:text-red-300"
                  onClick={() => handleDelete(d.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Query ────────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold border-b border-border pb-2">Ask the Corpus</h2>
        <div className="flex gap-2">
          <input
            className="bg-background border border-border rounded px-3 py-2 text-sm flex-1"
            placeholder="Ask a question about your documents…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") handleQuery(); }}
            disabled={querying}
          />
          <button
            className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50 whitespace-nowrap"
            onClick={handleQuery}
            disabled={querying || !query.trim()}
          >
            {querying ? "Searching…" : "Ask"}
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="bg-background border border-border rounded p-4 text-sm leading-relaxed whitespace-pre-wrap">
              {result.answer}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Sources</p>
              {result.sources.map((s, i) => (
                <div key={i} className="border border-border/60 rounded px-3 py-2 text-xs">
                  <span className="font-semibold text-primary/80">[{i + 1}] {s.title}</span>
                  <span className="ml-2 text-muted-foreground">score {s.score}</span>
                  <p className="text-muted-foreground mt-1 leading-relaxed">{s.excerpt}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
