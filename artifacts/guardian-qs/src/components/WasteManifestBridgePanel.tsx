import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Trash2, ExternalLink, RefreshCw, Download, X, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE_URL    = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const KOJIE_BASE  = "/kojie-tools";
const BRIDGE_KEY  = "kojie_bridge_waste_manifest";
const STALE_MS    = 4 * 60 * 60 * 1000;
const TTL_MS      = 24 * 60 * 60 * 1000;

interface IsotopeEntry { symbol: string; conc_Ci_m3: number; material: string }
interface ManifestData {
  containerId: string;
  classification: string;
  sumFracA: number;
  sumFracC: number;
  isotopes: IsotopeEntry[];
  totalIsotopes: number;
  _ts: number;
}

function readManifest(): ManifestData | null {
  try {
    const raw = localStorage.getItem(BRIDGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as ManifestData;
    if (!d._ts || Date.now() - d._ts > TTL_MS) {
      localStorage.removeItem(BRIDGE_KEY);
      return null;
    }
    if (typeof d.classification !== "string" || typeof d.containerId !== "string") return null;
    if (typeof d.sumFracA !== "number" || !Number.isFinite(d.sumFracA)) return null;
    if (typeof d.sumFracC !== "number" || !Number.isFinite(d.sumFracC)) return null;
    if (!Array.isArray(d.isotopes)) return null;
    // Per-isotope schema validation — corrupt entries must not crash render or CSV export
    for (const iso of d.isotopes) {
      if (!iso || typeof iso.symbol !== "string") return null;
      if (typeof iso.conc_Ci_m3 !== "number" || !Number.isFinite(iso.conc_Ci_m3)) return null;
      if (typeof iso.material !== "string") return null;
    }
    if (typeof d.totalIsotopes !== "number" || !Number.isFinite(d.totalIsotopes)) return null;
    return d;
  } catch { return null; }
}

const CLASS_PALETTE: Record<string, string> = {
  "Class A":  "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
  "Class B":  "text-yellow-400 border-yellow-500/30 bg-yellow-500/5",
  "Class C":  "text-orange-400 border-orange-500/30 bg-orange-500/5",
  "GTCC":     "text-red-400 border-red-500/30 bg-red-500/10",
  "Exempt":   "text-muted-foreground border-border bg-card/50",
};

export default function WasteManifestBridgePanel() {
  const { t } = useTranslation();
  const [data, setData] = useState<ManifestData | null>(() => readManifest());
  const [dismissed, setDismissed] = useState(false);

  const refresh = useCallback(() => setData(readManifest()), []);

  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  if (!data || dismissed) return null;

  const isStale = Date.now() - data._ts > STALE_MS;
  const ageMin  = Math.round((Date.now() - data._ts) / 60000);
  const wcUrl   = `${BASE_URL}${KOJIE_BASE}/waste-classification`;
  const palette = CLASS_PALETTE[data.classification] ?? CLASS_PALETTE.Exempt;

  const downloadCsv = () => {
    const rows = [
      ["Container", "Classification", "SumFrac A", "SumFrac C", "Isotope", "Concentration (Ci/m³)", "Material"],
      ...data.isotopes.map(iso => [
        data.containerId,
        data.classification,
        data.sumFracA.toExponential(3),
        data.sumFracC.toExponential(3),
        iso.symbol,
        iso.conc_Ci_m3.toExponential(3),
        iso.material,
      ]),
    ].map(r => r.join(",")).join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `llrw-manifest-${(data.containerId || "container").replace(/[^A-Za-z0-9_-]/g, "_")}.csv`;
    a.click();
  };

  return (
    <div className="rounded-2xl border border-secondary/25 bg-secondary/5 p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-secondary" />
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">
            {t("bridges.manifest.title")}
          </h2>
          {isStale && (
            <span className="inline-flex items-center gap-1 text-[9px] font-mono text-yellow-400">
              <AlertTriangle className="w-3 h-3" /> {t("bridges.manifest.stale", { min: ageMin })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={refresh} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground" title={t("common.refresh")}>
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setDismissed(true)} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{t("bridges.manifest.body")}</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label={t("bridges.manifest.container")} value={data.containerId || "—"} />
        <div className={cn("p-3 rounded-xl border", palette)}>
          <p className="text-[10px] font-mono uppercase tracking-wider opacity-70">{t("bridges.manifest.classification")}</p>
          <p className="text-lg font-mono font-black">{data.classification}</p>
        </div>
        <Stat label={t("bridges.manifest.sumFracA")} value={data.sumFracA.toExponential(2)} />
        <Stat label={t("bridges.manifest.sumFracC")} value={data.sumFracC.toExponential(2)} />
      </div>

      {data.isotopes.length > 0 && (
        <div className="rounded-xl border border-border bg-card/50 p-3">
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
            {t("bridges.manifest.isotopes")} · {data.totalIsotopes}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs font-mono">
            {data.isotopes.slice(0, 12).map((iso, i) => (
              <div key={i} className="flex justify-between gap-2 px-2 py-1 rounded bg-black/20">
                <span className="text-foreground">{iso.symbol}</span>
                <span className="text-muted-foreground">{iso.conc_Ci_m3.toExponential(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1 border-t border-border/20">
        <span className="text-[10px] font-mono text-muted-foreground">
          {t("bridges.hanger.updated")} {ageMin < 1 ? t("bridges.hanger.justNow") : t("bridges.hanger.minutesAgo", { min: ageMin })}
        </span>
        <div className="flex items-center gap-2">
          <button onClick={downloadCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-[10px] font-mono font-bold hover:bg-secondary/15 transition-colors">
            <Download className="w-3 h-3" /> {t("bridges.manifest.exportCsv")}
          </button>
          <a href={wcUrl} target="_blank" rel="noopener noreferrer"
             className="inline-flex items-center gap-1 text-[10px] font-mono text-secondary hover:underline">
            {t("bridges.manifest.openWasteClass")} <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl border border-border bg-card/50">
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className="text-lg font-mono font-black text-foreground">{value}</p>
    </div>
  );
}
