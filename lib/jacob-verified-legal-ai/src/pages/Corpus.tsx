import { useEffect, useState } from "react";
import {
  Database,
  UploadCloud,
  Trash2,
  Loader2,
  FileText,
  AlertTriangle,
  CheckCircle2,
  History,
  Fingerprint,
  Gauge,
  Quote,
  ListTree,
} from "lucide-react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import {
  listCorpus,
  uploadCorpusDoc,
  deleteCorpusDoc,
  type CorpusDoc,
  type CorpusUploadInput,
  type IngestionReceipt,
} from "@/lib/api";

function qualityTone(score: number | null | undefined): string {
  if (score == null) return "bg-muted text-muted-foreground";
  if (score >= 75) return "bg-emerald-100 text-emerald-700";
  if (score >= 50) return "bg-amber-100 text-amber-700";
  return "bg-red-100 text-red-700";
}

const AUTHORITY_TYPES = ["statute", "case", "regulation", "secondary"];
const GOOD_LAW = ["good", "questioned", "bad"] as const;

const EMPTY_FORM: CorpusUploadInput = {
  title: "",
  body: "",
  citation: "",
  authorityType: "",
  jurisdiction: "",
  court: "",
  effectiveDate: "",
  goodLawStatus: "good",
  sourceUrl: "",
};

export default function Corpus() {
  const [docs, setDocs] = useState<CorpusDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<CorpusUploadInput>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);
  const [receipt, setReceipt] = useState<IngestionReceipt | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function refresh() {
    setLoading(true);
    setLoadError(null);
    try {
      setDocs(await listCorpus());
    } catch (e: any) {
      setLoadError(e?.message ?? "Failed to load knowledgebase.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function set<K extends keyof CorpusUploadInput>(key: K, value: CorpusUploadInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setReceipt(null);
    if (!form.title.trim() || !form.body.trim()) {
      setNotice({ kind: "err", msg: "Title and document text are required." });
      return;
    }
    setSubmitting(true);
    try {
      const payload: CorpusUploadInput = {
        title: form.title.trim(),
        body: form.body,
        citation: form.citation?.trim() || undefined,
        authorityType: form.authorityType || undefined,
        jurisdiction: form.jurisdiction?.trim() || undefined,
        court: form.court?.trim() || undefined,
        effectiveDate: form.effectiveDate?.trim() || undefined,
        goodLawStatus: form.goodLawStatus,
        sourceUrl: form.sourceUrl?.trim() || undefined,
      };
      const res = await uploadCorpusDoc(payload);
      setReceipt(res);
      setNotice({ kind: "ok", msg: `Ingested "${form.title.trim()}" — ${res.sections} section${res.sections === 1 ? "" : "s"} indexed.` });
      setForm(EMPTY_FORM);
      await refresh();
    } catch (e: any) {
      setNotice({ kind: "err", msg: e?.message ?? "Upload failed." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(doc: CorpusDoc) {
    if (!confirm(`Remove "${doc.title}" from the knowledgebase? This cannot be undone.`)) return;
    setDeletingId(doc.id);
    setNotice(null);
    try {
      await deleteCorpusDoc(doc.id);
      await refresh();
    } catch (e: any) {
      setNotice({ kind: "err", msg: e?.message ?? "Delete failed." });
    } finally {
      setDeletingId(null);
    }
  }

  const inputCls =
    "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-10">
        <div className="flex items-start justify-between gap-4 mb-1.5">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-primary" />
            <h1 className="font-serif text-2xl text-foreground">Knowledgebase</h1>
          </div>
          <Link
            href="/replay"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
            data-testid="link-replay"
          >
            <History className="w-3.5 h-3.5" /> Run ledger
          </Link>
        </div>
        <p className="text-sm text-muted-foreground mb-8 max-w-2xl leading-relaxed">
          Upload the legal authority the verification engine grounds against. Each document is chunked and full-text indexed; the verification pass retrieves the most relevant excerpts and checks every cited authority against this corpus instead of model memory.
        </p>

        {notice && (
          <div
            className={`mb-6 flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm ${
              notice.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {notice.kind === "ok" ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
            <span>{notice.msg}</span>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {/* Upload form */}
          <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-5 space-y-3.5 h-fit">
            <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
              <UploadCloud className="w-3.5 h-3.5" /> Add authority
            </p>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Title *</label>
              <input className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Cal. Bus. & Prof. Code § 16600 — Restraint of trade" data-testid="input-title" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Citation</label>
                <input className={inputCls} value={form.citation} onChange={(e) => set("citation", e.target.value)} placeholder="Cal. Bus. & Prof. Code § 16600" data-testid="input-citation" />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Authority type</label>
                <select className={inputCls} value={form.authorityType} onChange={(e) => set("authorityType", e.target.value)} data-testid="select-authority-type">
                  <option value="">—</option>
                  {AUTHORITY_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Jurisdiction</label>
                <input className={inputCls} value={form.jurisdiction} onChange={(e) => set("jurisdiction", e.target.value)} placeholder="California" data-testid="input-jurisdiction" />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Court</label>
                <input className={inputCls} value={form.court} onChange={(e) => set("court", e.target.value)} placeholder="(for cases)" data-testid="input-court" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Effective date</label>
                <input type="date" className={inputCls} value={form.effectiveDate} onChange={(e) => set("effectiveDate", e.target.value)} data-testid="input-effective-date" />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Good-law status</label>
                <select className={inputCls} value={form.goodLawStatus} onChange={(e) => set("goodLawStatus", e.target.value as CorpusUploadInput["goodLawStatus"])} data-testid="select-good-law">
                  {GOOD_LAW.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Source URL</label>
              <input className={inputCls} value={form.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="https://…" data-testid="input-source-url" />
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Document text *</label>
              <textarea
                className={`${inputCls} min-h-[200px] font-mono text-xs leading-relaxed resize-y`}
                value={form.body}
                onChange={(e) => set("body", e.target.value)}
                placeholder="Paste the full text of the statute, opinion, or regulation. Use blank lines between sections; § / Section / ¶ markers are detected for pinpoint chunking."
                data-testid="input-body"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">{form.body.length.toLocaleString()} characters</p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              data-testid="button-upload"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
              {submitting ? "Ingesting…" : "Ingest into knowledgebase"}
            </button>
            <p className="text-[11px] text-muted-foreground">Re-uploading a document with the same title (slug) replaces its existing sections.</p>

            {receipt && (
              <div className="rounded-lg border border-primary/30 bg-primary/[0.04] p-4 space-y-3" data-testid="ingestion-receipt">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono uppercase tracking-wide text-primary flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ingestion receipt
                  </p>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${qualityTone(receipt.signals.qualityScore)}`} data-testid="receipt-quality">
                    quality {receipt.signals.qualityScore}/100
                  </span>
                </div>

                <div className="flex items-start gap-1.5 text-[11px] text-muted-foreground font-mono break-all">
                  <Fingerprint className="w-3.5 h-3.5 mt-px shrink-0 text-foreground/60" />
                  <span data-testid="receipt-hash">sha256:{receipt.contentHash.slice(0, 16)}…</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md border border-border bg-card px-2 py-1.5">
                    <p className="text-sm font-semibold text-foreground">{receipt.signals.structureCoverage}%</p>
                    <p className="text-[10px] text-muted-foreground">structure</p>
                  </div>
                  <div className="rounded-md border border-border bg-card px-2 py-1.5">
                    <p className="text-sm font-semibold text-foreground">{receipt.signals.chunkSizeHealth}%</p>
                    <p className="text-[10px] text-muted-foreground">size health</p>
                  </div>
                  <div className="rounded-md border border-border bg-card px-2 py-1.5">
                    <p className="text-sm font-semibold text-foreground">{receipt.signals.retrievability}%</p>
                    <p className="text-[10px] text-muted-foreground">retrievability</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><ListTree className="w-3 h-3" /> {receipt.sections} section{receipt.sections === 1 ? "" : "s"}</span>
                  <span className="inline-flex items-center gap-1"><Quote className="w-3 h-3" /> {receipt.signals.citationCount} citation{receipt.signals.citationCount === 1 ? "" : "s"}</span>
                  <span>{receipt.charCount.toLocaleString()} chars</span>
                </div>

                {receipt.signals.treatmentFlag && (
                  <div className="flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800" data-testid="receipt-treatment-flag">
                    <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
                    <span>
                      Treatment language detected ({receipt.signals.treatmentTerms.slice(0, 4).join(", ")}). Flagged for human review — good-law status is never changed automatically.
                    </span>
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Document list */}
          <div>
            <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Corpus ({docs.length})
            </p>

            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading…
              </div>
            ) : loadError ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{loadError}</span>
              </div>
            ) : docs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                No authorities yet. Upload one to start grounding the verification engine.
              </div>
            ) : (
              <ul className="space-y-2">
                {docs.map((d) => (
                  <li key={d.id} className="rounded-lg border border-border bg-card px-4 py-3" data-testid={`corpus-doc-${d.id}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{d.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          {d.citation && <span>{d.citation}</span>}
                          {d.authorityType && <span>· {d.authorityType}</span>}
                          {d.jurisdiction && <span>· {d.jurisdiction}</span>}
                          <span>· {d.sectionCount} section{d.sectionCount === 1 ? "" : "s"}</span>
                          {d.goodLawStatus !== "good" && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">{d.goodLawStatus} law</span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {d.qualityScore != null && (
                            <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${qualityTone(d.qualityScore)}`} data-testid={`badge-quality-${d.id}`}>
                              <Gauge className="w-3 h-3" /> {d.qualityScore}
                            </span>
                          )}
                          {d.structureCoverage != null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              <ListTree className="w-3 h-3" /> {d.structureCoverage}%
                            </span>
                          )}
                          {d.citationCount != null && d.citationCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              <Quote className="w-3 h-3" /> {d.citationCount}
                            </span>
                          )}
                          {d.contentHash && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground" title={`sha256:${d.contentHash}`}>
                              <Fingerprint className="w-3 h-3" /> {d.contentHash.slice(0, 8)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDelete(d)}
                        disabled={deletingId === d.id}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                        title="Remove"
                        data-testid={`button-delete-${d.id}`}
                      >
                        {deletingId === d.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
