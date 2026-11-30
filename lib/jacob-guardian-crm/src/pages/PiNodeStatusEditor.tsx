/**
 * PiNodeStatusEditor.tsx — GP Pi Node Availability Editor
 *
 * Admin panel that lets BFS / Guardian Posse operators flip a Pi node from
 * Preview → Available (or any other valid status) without touching code.
 *
 * Reads  GET  /api/pi-upgrades/node-status  (public)
 * Writes PUT  /api/pi-upgrades/node-status  (X-Admin-Key gated)
 */

import { useState, useEffect, useCallback } from "react";
import {
  Activity, Server, Network, Shield, BarChart3,
  CheckCircle2, AlertTriangle, Loader2, RefreshCw,
  Lock, Save, Eye,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ── API base resolution ───────────────────────────────────────────────────────
// Strips the artifact slug from BASE_URL so fetch calls reach the shared
// api-server at /api/… (works in both dev proxy and production routing).
function getApiBase(): string {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

// ── Types ─────────────────────────────────────────────────────────────────────

type StatusValue = "available" | "preview" | "coming-soon";

const STATUS_OPTIONS: { value: StatusValue; label: string }[] = [
  { value: "available",   label: "Available" },
  { value: "preview",     label: "Preview" },
  { value: "coming-soon", label: "Coming Soon" },
];

interface PiNode {
  id: string;
  name: string;
  gp: string;
  icon: React.ElementType;
  iconColor: string;
}

const PI_NODES: PiNode[] = [
  { id: "harvest", name: "GP-HARVEST-Pi™",    gp: "GP-#1847 · FPEH-CR",  icon: Activity,  iconColor: "hsl(38 95% 56%)"  },
  { id: "hub",     name: "GP-HUB-Pi Pro™",    gp: "GP-#1848 · GHUB-CR",  icon: Server,    iconColor: "hsl(38 95% 56%)"  },
  { id: "mint",    name: "MINT-Pi Industrial™",gp: "GP-#1849 · MNTX-CR",  icon: Network,   iconColor: "hsl(191 75% 48%)" },
  { id: "pentest", name: "PenTest-Pi Elite™",  gp: "GP-#1850 · PTEX-CR",  icon: Shield,    iconColor: "hsl(4 72% 55%)"   },
  { id: "signal",  name: "PCM-SIGNAL-Pi™",    gp: "GP-#1851 · PCMS-CR",  icon: BarChart3, iconColor: "hsl(265 55% 66%)" },
];

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: StatusValue }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
        status === "available"   && "bg-emerald-400/15 text-emerald-400 border border-emerald-700/30",
        status === "preview"     && "bg-primary/10 text-primary border border-primary/30",
        status === "coming-soon" && "bg-muted/60 text-muted-foreground border border-border/50"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "available"   && "animate-pulse bg-emerald-400",
          status === "preview"     && "bg-primary",
          status === "coming-soon" && "bg-muted-foreground"
        )}
      />
      {status === "available" ? "Available" : status === "preview" ? "Preview" : "Coming Soon"}
    </span>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function PiNodeStatusEditor() {
  const [currentStatuses, setCurrentStatuses] = useState<Record<string, StatusValue>>({});
  const [draftStatuses, setDraftStatuses]     = useState<Record<string, StatusValue>>({});
  const [adminKey, setAdminKey]               = useState<string>(() => {
    try { return localStorage.getItem("gp_admin_key") ?? ""; } catch { return ""; }
  });
  const [showKey, setShowKey]   = useState(false);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "error">("idle");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [saveError, setSaveError] = useState<string>("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  // ── Load current statuses ──────────────────────────────────────────────────
  const loadStatuses = useCallback(() => {
    setLoadState("loading");
    fetch(`${getApiBase()}/api/pi-upgrades/node-status`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.statusText)))
      .then((data: { ok: boolean; statuses?: Record<string, string>; generatedAt?: string }) => {
        if (!data?.ok || !data.statuses) throw new Error("Invalid response");
        const allowed: StatusValue[] = ["available", "preview", "coming-soon"];
        const parsed: Record<string, StatusValue> = {};
        for (const [id, val] of Object.entries(data.statuses)) {
          if (allowed.includes(val as StatusValue)) parsed[id] = val as StatusValue;
        }
        setCurrentStatuses(parsed);
        setDraftStatuses(parsed);
        setUpdatedAt(data.generatedAt ?? null);
        setLoadState("idle");
      })
      .catch(() => setLoadState("error"));
  }, []);

  useEffect(() => { loadStatuses(); }, [loadStatuses]);

  // ── Save overrides ─────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!adminKey.trim()) {
      setSaveError("Admin key is required.");
      setSaveState("error");
      return;
    }

    setSaveState("saving");
    setSaveError("");

    try {
      const res = await fetch(`${getApiBase()}/api/pi-upgrades/node-status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": adminKey.trim(),
        },
        body: JSON.stringify(draftStatuses),
      });

      const data = await res.json() as {
        ok: boolean;
        statuses?: Record<string, string>;
        updatedAt?: string;
        error?: string;
        errors?: string[];
      };

      if (!res.ok || !data.ok) {
        const msg = data.errors?.join("; ") ?? data.error ?? `HTTP ${res.status}`;
        throw new Error(msg);
      }

      // Persist key so the admin doesn't need to retype it in this session
      try { localStorage.setItem("gp_admin_key", adminKey.trim()); } catch { /* ignore */ }

      const allowed: StatusValue[] = ["available", "preview", "coming-soon"];
      const saved: Record<string, StatusValue> = {};
      for (const [id, val] of Object.entries(data.statuses ?? {})) {
        if (allowed.includes(val as StatusValue)) saved[id] = val as StatusValue;
      }
      setCurrentStatuses(saved);
      setDraftStatuses(saved);
      setUpdatedAt(data.updatedAt ?? new Date().toISOString());
      setSaveState("success");
      setTimeout(() => setSaveState("idle"), 3000);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaveState("error");
    }
  };

  // ── Derived state ──────────────────────────────────────────────────────────
  const hasDiff = PI_NODES.some((n) => draftStatuses[n.id] !== currentStatuses[n.id]);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" />
            Pi Node Status Editor
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Flip any Pi node from <span className="font-semibold text-foreground">Preview → Available</span> the
            moment hardware is ready — no code change required.
          </p>
          {updatedAt && (
            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/60">
              Last fetched: {new Date(updatedAt).toLocaleString()}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadStatuses}
          disabled={loadState === "loading"}
          className="shrink-0"
        >
          {loadState === "loading"
            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
            : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="ml-1.5 font-mono text-xs">Refresh</span>
        </Button>
      </div>

      {/* Load error */}
      {loadState === "error" && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Could not reach the API. Check that the api-server workflow is running.
        </div>
      )}

      {/* Admin key input */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-primary">
            <Lock className="h-4 w-4" />
            Admin Authentication
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? "text" : "password"}
                value={adminKey}
                onChange={(e) => { setAdminKey(e.target.value); setSaveState("idle"); }}
                placeholder="Paste your ADMIN_KEY secret here"
                className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="flex items-center gap-1 rounded border border-border px-2.5 py-2 text-xs text-muted-foreground hover:border-primary/30 hover:text-foreground transition-colors"
              title={showKey ? "Hide key" : "Show key"}
            >
              <Eye className="h-3.5 w-3.5" />
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            This is the <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">ADMIN_KEY</code> Replit
            secret configured on the API Server. It is sent as the{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">X-Admin-Key</code> header and is
            never logged or stored server-side.
          </p>
        </CardContent>
      </Card>

      {/* Node rows */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider">
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
            Node Availability
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {PI_NODES.map((node) => {
            const draft = draftStatuses[node.id];
            const live  = currentStatuses[node.id];
            const changed = draft !== undefined && live !== undefined && draft !== live;
            const Icon = node.icon;

            return (
              <div
                key={node.id}
                className={cn(
                  "flex items-center gap-4 rounded-lg border px-4 py-3 transition-colors",
                  changed ? "border-primary/30 bg-primary/5" : "border-border bg-card/60"
                )}
              >
                {/* Node icon */}
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border"
                  style={{
                    borderColor: `${node.iconColor}33`,
                    backgroundColor: `${node.iconColor}12`,
                  }}
                >
                  <Icon className="h-4 w-4" style={{ color: node.iconColor }} />
                </div>

                {/* Node info */}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm text-foreground">{node.name}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{node.gp}</div>
                </div>

                {/* Live status */}
                <div className="hidden sm:block shrink-0">
                  {live ? <StatusBadge status={live} /> : <span className="font-mono text-[10px] text-muted-foreground/50">loading…</span>}
                </div>

                {/* Arrow indicator when changed */}
                {changed && (
                  <span className="hidden sm:block font-mono text-[10px] text-primary">→</span>
                )}

                {/* Dropdown */}
                <select
                  value={draft ?? live ?? "preview"}
                  onChange={(e) =>
                    setDraftStatuses((prev) => ({
                      ...prev,
                      [node.id]: e.target.value as StatusValue,
                    }))
                  }
                  className={cn(
                    "shrink-0 rounded border px-2 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 transition-colors",
                    changed
                      ? "border-primary/50 bg-primary/10"
                      : "border-border bg-background"
                  )}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Save bar */}
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card/60 px-4 py-3">
        <div className="text-sm text-muted-foreground">
          {hasDiff ? (
            <span className="text-primary font-medium">
              {PI_NODES.filter((n) => draftStatuses[n.id] !== currentStatuses[n.id]).length} node
              {PI_NODES.filter((n) => draftStatuses[n.id] !== currentStatuses[n.id]).length !== 1 ? "s" : ""} changed
            </span>
          ) : (
            <span className="text-muted-foreground/60 font-mono text-xs">No pending changes</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {saveState === "success" && (
            <span className="flex items-center gap-1.5 font-mono text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved — Pi Upgrades page will reflect on next load
            </span>
          )}
          {saveState === "error" && saveError && (
            <span className="flex items-center gap-1.5 font-mono text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {saveError}
            </span>
          )}

          <Button
            onClick={handleSave}
            disabled={saveState === "saving" || !hasDiff}
            size="sm"
            className="font-mono text-xs uppercase tracking-wider"
          >
            {saveState === "saving" ? (
              <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />Saving…</>
            ) : (
              <><Save className="mr-1.5 h-3.5 w-3.5" />Save Status</>
            )}
          </Button>
        </div>
      </div>

      {/* Disclosure */}
      <div className="flex items-start gap-3 rounded-lg border border-border/50 bg-muted/20 px-4 py-3">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          Changes are persisted server-side in{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">data/pi-node-status-overrides.json</code>{" "}
          and merged over the built-in defaults at read time. The Pi Upgrades page at{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">/guardianposse-grid/pi-upgrades</code>{" "}
          reflects the change on its next page load.
        </p>
      </div>
    </div>
  );
}
