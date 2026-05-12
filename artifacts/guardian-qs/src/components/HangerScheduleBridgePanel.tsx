import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Wrench, ExternalLink, RefreshCw, Download, X, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE_URL    = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const KOJIE_BASE  = "/kojie-tools";
const BRIDGE_KEY  = "kojie_bridge_hanger_schedule";
const STALE_MS    = 4 * 60 * 60 * 1000;
const TTL_MS      = 24 * 60 * 60 * 1000;

interface HangerData {
  pipeNps: number;
  schedule: string;
  runLengthFt: number;
  numHangers: number;
  actualSpacingFt: number;
  perHangerLoadLb: number;
  rodSize: string;
  rodCapLb: number;
  rodUtilPct: number;
  anchorSize?: string | null;
  seismicBracingRequired: boolean;
  _ts: number;
}

function readHanger(): HangerData | null {
  try {
    const raw = localStorage.getItem(BRIDGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as HangerData;
    if (!d._ts || Date.now() - d._ts > TTL_MS) {
      localStorage.removeItem(BRIDGE_KEY);
      return null;
    }
    const numericFields: (keyof HangerData)[] = [
      "pipeNps", "runLengthFt", "numHangers", "actualSpacingFt",
      "perHangerLoadLb", "rodCapLb", "rodUtilPct",
    ];
    for (const f of numericFields) {
      if (typeof d[f] !== "number" || !Number.isFinite(d[f] as number)) return null;
    }
    if (typeof d.schedule !== "string" || typeof d.rodSize !== "string") return null;
    if (d.numHangers < 1 || d.actualSpacingFt <= 0) return null;
    return d;
  } catch { return null; }
}

export default function HangerScheduleBridgePanel() {
  const { t } = useTranslation();
  const [data, setData] = useState<HangerData | null>(() => readHanger());
  const [dismissed, setDismissed] = useState(false);

  const refresh = useCallback(() => setData(readHanger()), []);

  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  if (!data || dismissed) return null;

  const isStale = Date.now() - data._ts > STALE_MS;
  const ageMin  = Math.round((Date.now() - data._ts) / 60000);
  const lopUrl  = `${BASE_URL}${KOJIE_BASE}/lead-on-pipe`;

  const utilPalette = data.rodUtilPct >= 90 ? "text-red-400 border-red-500/30 bg-red-500/5"
                    : data.rodUtilPct >= 70 ? "text-yellow-400 border-yellow-500/30 bg-yellow-500/5"
                    : "text-emerald-400 border-emerald-500/30 bg-emerald-500/5";

  const downloadCsv = () => {
    const rows = [
      ["Hanger #", "Station (ft)", "Pipe NPS", "Schedule", "Per-Hanger Load (lb)", "Rod Size", "Rod Cap (lb)", "Rod Util (%)", "Anchor Size", "Seismic Bracing"],
      // Stations: H-001 at 0.0 ft (matches Lead-on-Pipe source generator: i * spacing)
      ...Array.from({ length: data.numHangers }, (_, i) => [
        `H-${(i + 1).toString().padStart(3, "0")}`,
        (i * data.actualSpacingFt).toFixed(2),
        data.pipeNps,
        data.schedule,
        data.perHangerLoadLb,
        data.rodSize,
        data.rodCapLb,
        data.rodUtilPct.toFixed(1),
        data.anchorSize ?? "—",
        data.seismicBracingRequired ? "Required" : "Not required",
      ]),
    ].map(r => r.join(",")).join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hanger-schedule-${data.pipeNps}in-Sch${data.schedule}.csv`;
    a.click();
  };

  return (
    <div className="rounded-2xl border border-secondary/25 bg-secondary/5 p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-secondary" />
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">
            {t("bridges.hanger.title")}
          </h2>
          {isStale && (
            <span className="inline-flex items-center gap-1 text-[9px] font-mono text-yellow-400">
              <AlertTriangle className="w-3 h-3" /> {t("bridges.hanger.stale", { min: ageMin })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={refresh} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground" title={t("bridges.hanger.refresh")}>
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setDismissed(true)} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{t("bridges.hanger.body")}</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label={t("bridges.hanger.pipe")} value={`${data.pipeNps}″ Sch ${data.schedule}`} />
        <Stat label={t("bridges.hanger.runLength")} value={`${data.runLengthFt.toFixed(1)} ft`} />
        <Stat label={t("bridges.hanger.numHangers")} value={data.numHangers.toString()} accent />
        <Stat label={t("bridges.hanger.spacing")} value={`${data.actualSpacingFt.toFixed(2)} ft`} />
        <Stat label={t("bridges.hanger.loadPerHanger")} value={`${data.perHangerLoadLb.toLocaleString()} lb`} />
        <Stat label={t("bridges.hanger.rod")} value={`${data.rodSize} (${data.rodCapLb.toLocaleString()} lb cap)`} />
        <div className={cn("p-3 rounded-xl border", utilPalette)}>
          <p className="text-[10px] font-mono uppercase tracking-wider opacity-70">{t("bridges.hanger.rodUtilisation")}</p>
          <p className="text-lg font-mono font-black">{data.rodUtilPct.toFixed(1)}%</p>
        </div>
        <Stat label={t("bridges.hanger.anchor")}
              value={data.anchorSize ?? "—"}
              sub={data.seismicBracingRequired ? t("bridges.hanger.seismicReq") : t("bridges.hanger.seismicNo")} />
      </div>

      <div className="flex items-center justify-between pt-1 border-t border-border/20">
        <span className="text-[10px] font-mono text-muted-foreground">
          {t("bridges.hanger.updated")} {ageMin < 1 ? t("bridges.hanger.justNow") : t("bridges.hanger.minutesAgo", { min: ageMin })}
        </span>
        <div className="flex items-center gap-2">
          <button onClick={downloadCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-[10px] font-mono font-bold hover:bg-secondary/15 transition-colors">
            <Download className="w-3 h-3" /> {t("bridges.hanger.exportCsv")}
          </button>
          <a href={lopUrl} target="_blank" rel="noopener noreferrer"
             className="inline-flex items-center gap-1 text-[10px] font-mono text-secondary hover:underline">
            {t("bridges.hanger.openLeadOnPipe")} <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="p-3 rounded-xl border border-border bg-card/50">
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className={cn("text-lg font-mono font-black", accent ? "text-secondary" : "text-foreground")}>{value}</p>
      {sub ? <p className="text-[9px] text-muted-foreground mt-0.5 leading-tight">{sub}</p> : null}
    </div>
  );
}
