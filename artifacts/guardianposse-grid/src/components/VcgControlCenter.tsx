import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle,
  CircleDollarSign,
  GitCompareArrows,
  LockKeyhole,
  Power,
  RefreshCw,
  ShieldCheck,
  WalletCards,
  XCircle,
} from "lucide-react";

type VcgMode = "demo" | "paper" | "live";

interface VcgControl {
  mode: VcgMode;
  killSwitch: boolean;
  killReason: string | null;
  updatedBy: string | null;
  updatedAt: string;
  acceptingSignals: boolean;
  blockers: string[];
  checks: Record<string, boolean>;
  policy: {
    allowedSymbols: string[] | null;
    allowedStrategies: string[] | null;
    maxQty: number | null;
    maxNotional: number | null;
    minConfidence: number;
    maxSignalAgeMs: number | null;
  };
  operator: { isAdmin: boolean };
}

interface Position {
  symbol: string;
  openQty: number;
  avgEntryPrice: number | null;
  realizedPnl: number;
  lossCount: number;
  lossCooldownUntil: number | null;
}

interface PositionResponse {
  positions: Position[];
  count: number;
}

interface ReceiptStats {
  total: number;
  approved: number;
  denied: number;
  last24h: number;
  keyed: boolean;
  positionDenials?: number;
}

interface Props {
  api: string;
  stats?: ReceiptStats;
}

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body;
}

function modeClasses(mode: VcgMode) {
  if (mode === "live") return "text-red-300 border-red-400/40 bg-red-500/10";
  if (mode === "paper") return "text-amber-300 border-amber-400/40 bg-amber-500/10";
  return "text-cyan-300 border-cyan-400/40 bg-cyan-500/10";
}

function CheckRow({ label, passed }: { label: string; passed: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <span className="text-white/60">{label}</span>
      <span className={`inline-flex items-center gap-1 font-mono ${passed ? "text-green-300" : "text-red-300"}`}>
        {passed ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
        {passed ? "READY" : "MISSING"}
      </span>
    </div>
  );
}

export default function VcgControlCenter({ api, stats }: Props) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const controlQuery = useQuery<VcgControl>({
    queryKey: ["vcg-control"],
    queryFn: async () => readJson(await fetch(`${api}/vcg/control`, { credentials: "include" })),
    refetchInterval: 10_000,
  });

  const positionsQuery = useQuery<PositionResponse>({
    queryKey: ["vcg-positions"],
    queryFn: async () => readJson(await fetch(`${api}/vcg/positions`, { credentials: "include" })),
    refetchInterval: 10_000,
  });

  const action = useMutation({
    mutationFn: async (input: { kind: "mode" | "kill"; mode?: VcgMode; engaged?: boolean; reason?: string }) => {
      const path = input.kind === "mode" ? "/vcg/control/mode" : "/vcg/control/kill-switch";
      return readJson(await fetch(`${api}${path}`, {
        method: input.kind === "mode" ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.kind === "mode"
          ? { mode: input.mode }
          : { engaged: input.engaged, reason: input.reason }),
      }));
    },
    onSuccess: () => {
      setActionError(null);
      setReason("");
      queryClient.invalidateQueries({ queryKey: ["vcg-control"] });
    },
    onError: (error: Error) => setActionError(error.message),
  });

  const control = controlQuery.data;
  const positions = positionsQuery.data?.positions ?? [];
  const openUnits = positions.reduce((total, position) => total + Number(position.openQty || 0), 0);
  const realizedPnl = positions.reduce((total, position) => total + Number(position.realizedPnl || 0), 0);
  const isBusy = action.isPending;

  function engageKillSwitch() {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setActionError("Enter a reason before engaging the emergency stop.");
      return;
    }
    if (!window.confirm("Engage the VCG emergency stop? New signal evaluations will be blocked.")) return;
    action.mutate({ kind: "kill", engaged: true, reason: trimmed });
  }

  function clearKillSwitch() {
    if (!window.confirm("Clear the VCG emergency stop and resume signal admission?")) return;
    action.mutate({ kind: "kill", engaged: false });
  }

  return (
    <section className="mb-10 rounded-xl border border-primary/25 bg-primary/[0.035] p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <p className="text-[13px] uppercase tracking-[0.3em] text-primary/80 font-mono">Operations</p>
          </div>
          <h2 className="text-2xl font-black text-white">Financial Control Center</h2>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl mt-2">
            A source-bound operating view for trade admission, exposure, and receipt integrity.
            Cash and broker reconciliation remain visibly unconnected until a real source is enrolled.
          </p>
        </div>
        {control && (
          <div className={`inline-flex items-center gap-2 self-start rounded border px-3 py-2 text-xs font-mono uppercase tracking-widest ${modeClasses(control.mode)}`}>
            <span className={`w-2 h-2 rounded-full ${control.acceptingSignals ? "bg-green-400" : "bg-red-400"}`} />
            {control.mode} · {control.acceptingSignals ? "admitting" : "blocked"}
          </div>
        )}
      </div>

      {controlQuery.isLoading && (
        <div className="mt-5 rounded border border-white/10 bg-black/20 p-4 text-sm text-white/50">
          Loading durable control state…
        </div>
      )}
      {controlQuery.error && (
        <div className="mt-5 rounded border border-red-400/25 bg-red-500/5 p-4 text-sm text-red-300">
          Control state unavailable. No live admission status can be asserted.
        </div>
      )}

      {control && (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-5">
            {[
              {
                icon: WalletCards,
                label: "Liquidity",
                value: "NOT CONNECTED",
                detail: "No bank or cash source enrolled",
                color: "text-amber-300",
              },
              {
                icon: BarChart3,
                label: "Open exposure",
                value: openUnits.toLocaleString(),
                detail: `${positions.length} tracked symbol${positions.length === 1 ? "" : "s"} · units only`,
                color: "text-cyan-300",
              },
              {
                icon: CircleDollarSign,
                label: "Realized P&L",
                value: `$${realizedPnl.toFixed(2)}`,
                detail: "Position tracker only; fees not included",
                color: realizedPnl < 0 ? "text-red-300" : "text-green-300",
              },
              {
                icon: GitCompareArrows,
                label: "Reconciliation",
                value: "NOT CONNECTED",
                detail: "Broker execution feed required",
                color: "text-amber-300",
              },
            ].map(card => (
              <div key={card.label} className="rounded-lg border border-white/10 bg-black/20 p-4">
                <card.icon className={`w-4 h-4 ${card.color} mb-3`} />
                <p className={`text-sm font-black font-mono ${card.color}`}>{card.value}</p>
                <p className="text-[13px] text-white/60 uppercase tracking-wider mt-1">{card.label}</p>
                <p className="text-xs text-white/35 mt-2 leading-relaxed">{card.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-4 mt-4">
            <div className="rounded-lg border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <LockKeyhole className="w-4 h-4 text-primary" />
                  <p className="text-sm font-bold text-white/90">Live admission checklist</p>
                </div>
                <button
                  onClick={() => { void controlQuery.refetch(); void positionsQuery.refetch(); }}
                  className="p-1.5 rounded border border-white/10 text-white/45 hover:text-white/80"
                  title="Refresh control state"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <CheckRow label="Keyed receipt chain" passed={control.checks.receiptKey ?? false} />
              <CheckRow label="Symbol allowlist" passed={control.checks.symbolAllowlist ?? false} />
              <CheckRow label="Strategy allowlist" passed={control.checks.strategyAllowlist ?? false} />
              <CheckRow label="Quantity limit" passed={control.checks.quantityLimit ?? false} />
              <CheckRow label="Notional limit" passed={control.checks.notionalLimit ?? false} />
              <CheckRow label="Confidence floor" passed={control.checks.confidenceFloor ?? false} />
              <CheckRow label="Signal age limit" passed={control.checks.signalAgeLimit ?? false} />
              {control.blockers.length > 0 && (
                <div className="mt-3 rounded border border-red-400/20 bg-red-500/5 p-3">
                  <p className="text-xs font-bold text-red-300 mb-1">Admission blockers</p>
                  <ul className="space-y-1 text-xs text-red-200/75">
                    {control.blockers.map(blocker => <li key={blocker}>• {blocker}</li>)}
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-black/20 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Power className="w-4 h-4 text-red-300" />
                <p className="text-sm font-bold text-white/90">Operator controls</p>
              </div>
              <div className="flex flex-wrap gap-2 mb-4">
                {(["demo", "paper", "live"] as VcgMode[]).map(mode => (
                  <button
                    key={mode}
                    disabled={!control.operator.isAdmin || isBusy || control.mode === mode}
                    onClick={() => action.mutate({ kind: "mode", mode })}
                    className={`rounded border px-2.5 py-1.5 text-xs font-mono uppercase transition-colors ${control.mode === mode ? modeClasses(mode) : "border-white/10 text-white/45 hover:text-white/80"} disabled:opacity-40`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <label className="block text-xs text-white/50 mb-1.5" htmlFor="vcg-kill-reason">Emergency-stop reason</label>
              <textarea
                id="vcg-kill-reason"
                value={reason}
                onChange={event => setReason(event.target.value)}
                rows={2}
                placeholder="Required when engaging the stop"
                className="w-full resize-none rounded border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-primary/50"
              />
              <button
                disabled={!control.operator.isAdmin || isBusy}
                onClick={control.killSwitch ? clearKillSwitch : engageKillSwitch}
                className={`mt-2 w-full rounded border px-3 py-2 text-xs font-bold transition-colors disabled:opacity-40 ${control.killSwitch ? "border-green-400/30 text-green-300 hover:bg-green-500/10" : "border-red-400/30 text-red-300 hover:bg-red-500/10"}`}
              >
                {control.killSwitch ? "Clear emergency stop" : "Engage emergency stop"}
              </button>
              {!control.operator.isAdmin && (
                <p className="text-[13px] text-white/35 mt-2">Admin authorization is required for mode and stop controls.</p>
              )}
              {control.killSwitch && (
                <p className="text-xs text-red-200/75 mt-3">
                  <AlertTriangle className="w-3 h-3 inline mr-1" />
                  {control.killReason ?? "No reason recorded"}
                </p>
              )}
              {control.updatedBy && (
                <p className="text-[13px] text-white/30 mt-3 font-mono">
                  Last changed by {control.updatedBy} · {new Date(control.updatedAt).toLocaleString()}
                </p>
              )}
              {actionError && <p className="text-xs text-red-300 mt-2">{actionError}</p>}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/45 font-mono">
            <span>receipts: {stats?.total ?? "—"}</span>
            <span>approved: {stats?.approved ?? "—"}</span>
            <span>denied: {stats?.denied ?? "—"}</span>
            <span>keyed: {stats ? String(stats.keyed) : "—"}</span>
            <span>position denials: {stats?.positionDenials ?? "—"}</span>
          </div>
        </>
      )}
    </section>
  );
}