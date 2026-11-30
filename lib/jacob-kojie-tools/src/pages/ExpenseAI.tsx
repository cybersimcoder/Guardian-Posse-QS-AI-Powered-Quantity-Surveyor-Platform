import { useState, useCallback, useRef } from "react";
import {
  Upload, Receipt, Download, CheckCircle2, AlertTriangle,
  RefreshCw, Copy, Info, DollarSign, Tag, Building2,
  FileText, Sparkles, Zap, ChevronDown, ChevronUp,
} from "lucide-react";

interface ReceiptLineItem {
  description: string;
  quantity?:   number;
  unit_price?: number;
  amount:      number;
}

interface ExpenseRecord {
  expense_date:     string;
  vendor:           string;
  category:         string;
  subtotal:         number;
  tax:              number;
  total:            number;
  currency:         string;
  payment_method:   string;
  fieldglass_description:   string;
  fieldglass_work_order?:   string;
  fieldglass_cost_center?:  string;
  fieldglass_project_code?: string;
  fieldglass_expense_type:  string;
  line_items:    ReceiptLineItem[];
  receipt_ref:   string;
  notes:         string;
  confidence:    "high" | "medium" | "low";
  warnings:      string[];
  processed_at:  string;
}

interface ProcessResult {
  expense:     ExpenseRecord;
  csv_row:     string;
  csv_headers: string;
}

function getApiBase() {
  const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
  return base.replace(/\/[^/]+$/, "") + "/api";
}

const CONFIDENCE_STYLE = {
  high:   "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  medium: "text-amber-400 border-amber-500/40 bg-amber-500/10",
  low:    "text-rose-400 border-rose-500/40 bg-rose-500/10",
};

const FMT_USD = (n: number) => `$${n.toFixed(2)}`;

export default function ExpenseAI() {
  const [dragOver, setDragOver]       = useState(false);
  const [file, setFile]               = useState<File | null>(null);
  const [preview, setPreview]         = useState<string | null>(null);
  const [isPdf, setIsPdf]             = useState(false);
  const [loading, setLoading]         = useState(false);
  const [result, setResult]           = useState<ProcessResult | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [copied, setCopied]           = useState(false);
  const [descCopied, setDescCopied]   = useState(false);
  const [showLineItems, setShowLineItems] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Override fields
  const [sheetId,      setSheetId]      = useState("");
  const [workOrder,    setWorkOrder]    = useState("");
  const [costCenter,   setCostCenter]   = useState("");
  const [projectCode,  setProjectCode]  = useState("");

  const loadFile = useCallback((f: File) => {
    const valid = f.type.startsWith("image/") || f.type === "application/pdf";
    if (!valid) { setError("Please upload an image (PNG/JPG/WEBP) or PDF"); return; }
    setFile(f);
    setError(null);
    setResult(null);
    setIsPdf(f.type === "application/pdf");
    if (f.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = e => setPreview(e.target?.result as string);
      reader.readAsDataURL(f);
    } else {
      setPreview(null);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  }, [loadFile]);

  const process = useCallback(async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload  = e => resolve((e.target?.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const body: Record<string, string> = {
        image_base64: base64,
        mime_type:    file.type,
      };
      if (sheetId.trim())     body.sheet_id     = sheetId.trim();
      if (workOrder.trim())   body.work_order   = workOrder.trim();
      if (costCenter.trim())  body.cost_center  = costCenter.trim();
      if (projectCode.trim()) body.project_code = projectCode.trim();

      const res = await fetch(`${getApiBase()}/expense/process`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Processing failed");
      setResult(data as ProcessResult);
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [file, sheetId, workOrder, costCenter, projectCode]);

  const downloadCsv = useCallback(() => {
    if (!result) return;
    const csv = `${result.csv_headers}\n${result.csv_row}`;
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `expense-fieldglass-${result.expense.receipt_ref}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [result]);

  const copyCsv = useCallback(() => {
    if (!result) return;
    const csv = `${result.csv_headers}\n${result.csv_row}`;
    navigator.clipboard.writeText(csv).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [result]);

  const copyDesc = useCallback(() => {
    if (!result) return;
    navigator.clipboard.writeText(result.expense.fieldglass_description).then(() => {
      setDescCopied(true);
      setTimeout(() => setDescCopied(false), 2000);
    });
  }, [result]);

  const reset = useCallback(() => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setIsPdf(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const exp = result?.expense;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border/40 px-6 py-5">
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Receipt className="w-5 h-5 text-primary" />
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70">
                Business Operations · Expense Management
              </span>
            </div>
            <h1 className="text-2xl font-black text-foreground">Expense Report AI</h1>
            <p className="text-sm text-muted-foreground/80 mt-0.5">
              Receipt screenshot or PDF → AI extracts data → description written → Fieldglass-ready CSV.
            </p>
          </div>
          <div className="flex flex-col gap-1.5 text-right shrink-0">
            <div className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border text-emerald-400 border-emerald-500/30 bg-emerald-500/8">
              <Zap className="w-3 h-3" /> GPT-4 Vision
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border text-primary border-primary/30 bg-primary/8">
              <FileText className="w-3 h-3" /> Fieldglass Format
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {/* Pipeline */}
        <div className="rounded-lg border border-border/40 bg-muted/5 px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <Info className="w-4 h-4 text-primary/70 shrink-0" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/65">Pipeline</span>
          </div>
          <div className="flex flex-wrap gap-1.5 items-center text-sm">
            {["📎 Upload receipt", "→", "🤖 AI reads it", "→", "📝 Description written", "→", "📊 Sheet logged", "→", "📄 Fieldglass CSV"].map((s, i) => (
              <span key={i} className={s === "→" ? "text-muted-foreground/40 text-xs" : "font-medium text-foreground/85"}>{s}</span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground/60 mt-2">
            Supports hotel folios, restaurant receipts, airline tickets, gas receipts, invoices, and any business expense document.
            Output is a Fieldglass-compatible CSV row with a properly formatted description — paste it directly into the import tool.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left: Upload + fields */}
          <div className="space-y-4">
            {/* Drop zone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              className={`relative rounded-lg border-2 border-dashed cursor-pointer transition-all ${
                dragOver ? "border-primary bg-primary/8"
                : file ? "border-emerald-500/50 bg-emerald-500/5"
                : "border-border/50 bg-muted/5 hover:border-primary/50 hover:bg-primary/5"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) loadFile(f); }}
              />
              {file ? (
                <div className="p-4">
                  {preview && !isPdf ? (
                    <img src={preview} alt="Receipt" className="w-full rounded-md object-contain max-h-56" />
                  ) : (
                    <div className="flex items-center justify-center py-8 gap-3">
                      <FileText className="w-10 h-10 text-primary/60" />
                      <div>
                        <p className="font-medium text-foreground/90 text-sm">PDF loaded</p>
                        <p className="text-xs text-muted-foreground/60">{file.name}</p>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {file.name}
                    </span>
                    <button onClick={e => { e.stopPropagation(); reset(); }} className="text-xs text-muted-foreground/60 hover:text-foreground transition-colors">
                      Change
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
                  <Upload className="w-8 h-8 text-muted-foreground/40 mb-3" />
                  <p className="text-sm font-medium text-foreground/80">Drop receipt here</p>
                  <p className="text-xs text-muted-foreground/55 mt-1">PNG, JPG, WEBP or PDF</p>
                </div>
              )}
            </div>

            {/* Override fields */}
            <div className="rounded-lg border border-border/30 bg-muted/5 p-4 space-y-3">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">
                Fieldglass Override Fields <span className="normal-case">(optional — AI fills from receipt when possible)</span>
              </p>
              {[
                { label: "Work Order / PO #",  value: workOrder,   set: setWorkOrder,   ph: "W-2026-0042" },
                { label: "Cost Center",        value: costCenter,  set: setCostCenter,  ph: "CC-1200" },
                { label: "Project Code",       value: projectCode, set: setProjectCode, ph: "PROJ-NUKE-24" },
                { label: "Google Sheet ID",    value: sheetId,     set: setSheetId,     ph: "1BxiMVs0XRA5nFM…" },
              ].map(f => (
                <div key={f.label} className="flex gap-3 items-center">
                  <label className="text-xs text-muted-foreground/70 w-32 shrink-0">{f.label}</label>
                  <input
                    type="text"
                    value={f.value}
                    onChange={e => f.set(e.target.value)}
                    placeholder={f.ph}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-muted/20 border border-border/40 rounded text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/50"
                  />
                </div>
              ))}
            </div>

            <button
              onClick={process}
              disabled={!file || loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded font-bold text-sm bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Extracting receipt data…</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Process Receipt</>
              )}
            </button>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/8 px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="text-sm text-rose-300">{error}</p>
              </div>
            )}
          </div>

          {/* Right: Results */}
          <div>
            {!result && !loading && (
              <div className="rounded-lg border border-border/30 bg-muted/5 flex flex-col items-center justify-center py-20 px-6 text-center h-full">
                <Receipt className="w-10 h-10 text-muted-foreground/45 mb-3" />
                <p className="text-sm text-muted-foreground/50">Extracted expense details appear here</p>
                <p className="text-xs text-muted-foreground/35 mt-1">Upload a receipt and click Process</p>
              </div>
            )}

            {exp && (
              <div className="space-y-4">
                {/* Confidence + ref */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-mono px-2 py-0.5 rounded border ${CONFIDENCE_STYLE[exp.confidence]}`}>
                      {exp.confidence.toUpperCase()} confidence
                    </span>
                    <span className="text-xs text-muted-foreground/50 font-mono">{exp.receipt_ref}</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>

                {/* Warnings */}
                {exp.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3 space-y-1">
                    {exp.warnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {w}
                      </div>
                    ))}
                  </div>
                )}

                {/* Core fields */}
                <div className="rounded-lg border border-border/40 divide-y divide-border/20">
                  {[
                    { icon: <Building2 className="w-3.5 h-3.5" />, label: "Vendor",         value: exp.vendor },
                    { icon: <Tag className="w-3.5 h-3.5" />,       label: "Category",       value: exp.category },
                    { icon: <Receipt className="w-3.5 h-3.5" />,   label: "Date",           value: exp.expense_date },
                    { icon: <DollarSign className="w-3.5 h-3.5" />,label: "Amount",         value: `${FMT_USD(exp.subtotal)} + ${FMT_USD(exp.tax)} tax = ${FMT_USD(exp.total)} ${exp.currency}` },
                    { icon: <Tag className="w-3.5 h-3.5" />,       label: "Payment",        value: exp.payment_method },
                    { icon: <FileText className="w-3.5 h-3.5" />,  label: "FG Type",        value: exp.fieldglass_expense_type },
                    { icon: <FileText className="w-3.5 h-3.5" />,  label: "Work Order",     value: exp.fieldglass_work_order   || "—" },
                    { icon: <FileText className="w-3.5 h-3.5" />,  label: "Cost Center",    value: exp.fieldglass_cost_center  || "—" },
                    { icon: <FileText className="w-3.5 h-3.5" />,  label: "Project Code",   value: exp.fieldglass_project_code || "—" },
                  ].map(row => (
                    <div key={row.label} className="flex items-center gap-3 px-3 py-2">
                      <span className="text-muted-foreground/50 shrink-0">{row.icon}</span>
                      <span className="text-xs text-muted-foreground/60 w-24 shrink-0">{row.label}</span>
                      <span className="text-xs font-medium text-foreground/90 truncate">{row.value}</span>
                    </div>
                  ))}
                </div>

                {/* Fieldglass Description */}
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono uppercase tracking-widest text-primary/80">
                      Fieldglass Description
                    </span>
                    <button
                      onClick={copyDesc}
                      className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors"
                    >
                      {descCopied ? <><CheckCircle2 className="w-3 h-3" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed">{exp.fieldglass_description}</p>
                  <p className="text-xs text-muted-foreground/50 mt-2">{exp.fieldglass_description.length}/250 characters</p>
                </div>

                {/* Line items toggle */}
                {exp.line_items?.length > 0 && (
                  <div>
                    <button
                      onClick={() => setShowLineItems(v => !v)}
                      className="w-full flex items-center justify-between text-xs text-muted-foreground/60 hover:text-foreground/80 transition-colors px-1 py-1"
                    >
                      <span>{exp.line_items.length} line item{exp.line_items.length !== 1 ? "s" : ""} extracted</span>
                      {showLineItems ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                    {showLineItems && (
                      <div className="rounded-lg border border-border/40 overflow-hidden mt-1">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/40 bg-muted/10">
                              <th className="text-left px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Item</th>
                              <th className="text-right px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Qty</th>
                              <th className="text-right px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {exp.line_items.map((li, i) => (
                              <tr key={i} className="border-b border-border/20 last:border-0">
                                <td className="px-3 py-2 text-foreground/85">{li.description}</td>
                                <td className="px-3 py-2 text-right text-muted-foreground/70">{li.quantity ?? 1}</td>
                                <td className="px-3 py-2 text-right tabular-nums font-bold">{FMT_USD(li.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Export actions */}
                <div className="flex gap-2">
                  <button
                    onClick={downloadCsv}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded border border-primary/50 bg-primary/10 text-primary text-sm font-bold hover:bg-primary/20 transition-colors"
                  >
                    <Download className="w-4 h-4" /> Download Fieldglass CSV
                  </button>
                  <button
                    onClick={copyCsv}
                    className="flex items-center gap-2 px-3 py-2.5 rounded border border-border/40 bg-muted/10 text-sm text-foreground/80 hover:bg-muted/20 transition-colors"
                  >
                    {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    {copied ? "Copied!" : "Copy"}
                  </button>
                </div>

                {exp.notes && (
                  <p className="text-xs text-muted-foreground/60 border-t border-border/20 pt-3 leading-relaxed">
                    <span className="font-semibold">AI notes:</span> {exp.notes}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Fieldglass import guide */}
        <div className="rounded-lg border border-border/30 bg-muted/5 px-5 py-4">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground/60 mb-3">
            Fieldglass Import Workflow
          </p>
          <div className="grid md:grid-cols-4 gap-4">
            {[
              { step: "1", title: "Process receipts here", desc: "Upload each receipt — screenshot from email or scanned PDF. AI extracts all fields and writes the Fieldglass description." },
              { step: "2", title: "Review & adjust", desc: "Check the extracted data. Add Work Order, Cost Center, or Project Code if not printed on the receipt." },
              { step: "3", title: "Download CSV", desc: "Each receipt generates one Fieldglass-formatted CSV row. Download individually or use the sheet export to batch all receipts at once." },
              { step: "4", title: "Import to Fieldglass", desc: "In SAP Fieldglass: Expense Reports → Import → Upload CSV. The column order matches Fieldglass's standard import template." },
            ].map(s => (
              <div key={s.step} className="flex gap-3">
                <div className="w-6 h-6 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0 mt-0.5">
                  {s.step}
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground/90 mb-0.5">{s.title}</p>
                  <p className="text-xs text-muted-foreground/65 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Category reference */}
        <div className="rounded-lg border border-border/30 bg-muted/5 px-5 py-4">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground/60 mb-3">
            Fieldglass Expense Type Mapping
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1.5">
            {[
              ["Travel - Air",            "AIR_TRAVEL"],
              ["Travel - Ground",         "GROUND_TRAVEL"],
              ["Travel - Hotel",          "LODGING"],
              ["Travel - Parking",        "PARKING"],
              ["Meals & Entertainment",   "MEALS_ENTERTAINMENT"],
              ["Office Supplies",         "OFFICE_SUPPLIES"],
              ["Software / Subscriptions","SOFTWARE"],
              ["Equipment / Hardware",    "EQUIPMENT"],
              ["Professional Services",   "PROFESSIONAL_SERVICES"],
              ["Utilities",               "UTILITIES"],
              ["Communications",          "COMMUNICATIONS"],
              ["Training / Education",    "TRAINING"],
              ["Medical",                 "MEDICAL"],
              ["Other",                   "OTHER"],
            ].map(([cat, fg]) => (
              <div key={cat} className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground/70 truncate">{cat}</span>
                <span className="text-primary/60 font-mono shrink-0">→ {fg}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
