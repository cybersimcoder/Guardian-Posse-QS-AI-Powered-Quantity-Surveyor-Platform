import { useMemo, useState } from "react";
import {
  useGetLocalNetworkInventory,
  getGetLocalNetworkInventoryQueryKey,
  type LocalNetworkInventory,
  type LocalNetworkSource,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { apiHeaders } from "@/lib/api";
import "./JillLocalNetworkInventory.css";

type Tab = "interfaces" | "vlans" | "routes";

const SOURCE_LABEL: Record<LocalNetworkSource["id"], string> = {
  interfaces: "Interfaces",
  vlans: "VLANs",
  "routes-v4": "IPv4 routes",
  "routes-v6": "IPv6 routes",
};

function timeLabel(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

function sourceOf(inv: LocalNetworkInventory, id: LocalNetworkSource["id"]) {
  return inv.sources.find((s) => s.id === id);
}

function SourceGap({ source, onRetry, busy }: { source: LocalNetworkSource | undefined; onRetry: () => void; busy: boolean }) {
  const label = source ? SOURCE_LABEL[source.id] : "Source";
  return (
    <div className="jlni-gap" role="status" data-testid={`status-source-unavailable-${source?.id ?? "unknown"}`}>
      <div>
        <strong>{label} not read in this capture</strong>
        <p>{source ? `${source.source}: ${source.detail}` : "The Hub did not report this source."} Other sources below are current.</p>
      </div>
      <button type="button" onClick={onRetry} disabled={busy} data-testid={`button-retry-source-${source?.id ?? "unknown"}`}>
        {busy ? "Reading…" : "Read again"}
      </button>
    </div>
  );
}

function EmptyRow({ text, testId }: { text: string; testId: string }) {
  return <p className="jlni-empty" data-testid={testId}>{text}</p>;
}

export type JillLocalNetworkInventoryTab = Tab;

export interface JillLocalNetworkInventoryViewProps {
  data: LocalNetworkInventory | undefined;
  ready: boolean;
  isError: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  initialTab?: JillLocalNetworkInventoryTab;
}

export default function JillLocalNetworkInventory() {
  const auth = useAuth();
  const ready = auth.isLoaded && auth.isSignedIn && auth.apiSessionStatus === "ready";
  const identity = JSON.stringify([auth.authSource ?? "unknown", auth.userId ?? "signed-out", auth.apiSessionIdentity ?? "none", auth.apiSessionEpoch ?? 0]);

  const query = useGetLocalNetworkInventory({
    query: {
      enabled: ready,
      queryKey: [...getGetLocalNetworkInventoryQueryKey(), identity],
      gcTime: 0,
      retry: false,
      refetchInterval: 15000,
    },
    request: { headers: apiHeaders(), cache: "no-store", credentials: "omit", redirect: "error" },
  });

  return (
    <JillLocalNetworkInventoryView
      data={query.data}
      ready={ready}
      isError={query.isError}
      isFetching={query.isFetching}
      onRefresh={() => { void query.refetch(); }}
    />
  );
}

export function JillLocalNetworkInventoryView({
  data, ready, isError, isFetching, onRefresh, initialTab = "interfaces",
}: JillLocalNetworkInventoryViewProps) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // Only show data that belongs to a ready session and a non-failed latest read.
  const inv = ready && !isError ? data : undefined;
  const busy = isFetching;
  const refresh = onRefresh;

  const v4 = inv ? sourceOf(inv, "routes-v4") : undefined;
  const v6 = inv ? sourceOf(inv, "routes-v6") : undefined;
  const ifSrc = inv ? sourceOf(inv, "interfaces") : undefined;
  const vlanSrc = inv ? sourceOf(inv, "vlans") : undefined;
  const routes = useMemo(() => {
    if (!inv) return [];
    return inv.routes.filter((r) => (r.family === "IPv4" ? v4 : v6)?.state === "available");
  }, [inv, v4, v6]);
  const defaults = routes.filter((r) => r.destination === "default" || r.destination === "0.0.0.0/0" || r.destination === "::/0");

  const counts = inv ? {
    interfaces: ifSrc?.state === "available" ? String(inv.interfaces.length) : "—",
    vlans: vlanSrc?.state === "available" ? String(inv.vlans.length) : "—",
    routes: v4?.state === "available" || v6?.state === "available" ? String(routes.length) : "—",
  } : null;

  return (
    <section className="jlni" aria-labelledby="jlni-title" data-testid="jill-local-network-inventory">
      <header className="jlni-head">
        <div>
          <p className="jlni-kicker">HUB / LOCAL NETWORK</p>
          <h3 id="jlni-title">Interfaces, VLANs and routes on this Hub</h3>
          <p className="jlni-sub">Read directly from this machine's operating system. Stays on the Hub; refreshes every 15s.</p>
        </div>
        <div className="jlni-actions">
          {inv && (
            <span className="jlni-captured" data-testid="text-inventory-captured">
              Captured {timeLabel(inv.capturedAt)}
            </span>
          )}
          <button type="button" className="jlni-refresh" onClick={refresh} disabled={!ready || busy} aria-busy={busy} data-testid="button-refresh-inventory">
            {busy ? "Reading…" : "Refresh"}
          </button>
        </div>
      </header>

      {!ready && (
        <div className="jlni-note" role="status" data-testid="status-inventory-session">
          <strong>Inventory opens with your local operator session</strong>
          <p>Sign in on this Hub and the interface, VLAN and route view loads here.</p>
        </div>
      )}

      {ready && !inv && !isError && (
        <div className="jlni-skeleton" aria-busy="true" aria-label="Reading local network inventory" data-testid="status-inventory-loading"><span /><span /><span /></div>
      )}

      {ready && isError && (
        <div className="jlni-error" role="alert" data-testid="error-inventory">
          <div><strong>Inventory read did not complete</strong><p>Earlier values are cleared so nothing outdated is shown. Read again to load the current state.</p></div>
          <button type="button" onClick={refresh} disabled={busy} data-testid="button-retry-inventory">{busy ? "Reading…" : "Retry"}</button>
        </div>
      )}

      {inv && counts && (
        <>
          <dl className="jlni-facts">
            <div><dt>Platform</dt><dd data-testid="text-inventory-platform">{inv.platform}</dd></div>
            <div><dt>Default routes</dt><dd data-testid="text-inventory-default-routes">{defaults.length ? defaults.map((r) => `${r.gateway ?? "direct"} via ${r.interface ?? "?"}`).join(" · ") : "None reported"}</dd></div>
            <div><dt>OS read time</dt><dd data-testid="text-inventory-duration">{inv.collectionDurationMs} ms</dd><small>Time to read local tables, not link latency</small></div>
          </dl>

          <ul className="jlni-sources" aria-label="Inventory sources">
            {inv.sources.map((s) => (
              <li key={s.id} className={`is-${s.state}`} title={`${s.source}: ${s.detail}`} data-testid={`status-source-${s.id}`}>
                <i aria-hidden="true" />{SOURCE_LABEL[s.id]}<span>{s.state === "available" ? "read" : "not read"}</span>
              </li>
            ))}
          </ul>

          {inv.truncated && <p className="jlni-trunc" data-testid="text-inventory-truncated">Large table: showing the first entries the Hub returned.</p>}

          <div className="jlni-tabs" role="tablist" aria-label="Inventory view">
            {(["interfaces", "vlans", "routes"] as Tab[]).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-testid={`tab-inventory-${t}`}>
                {t === "interfaces" ? "Interfaces" : t === "vlans" ? "VLANs" : "Routes"}<b>{counts[t]}</b>
              </button>
            ))}
          </div>

          <div className="jlni-panel" role="tabpanel">
            {tab === "interfaces" && (ifSrc?.state !== "available" ? <SourceGap source={ifSrc} onRetry={refresh} busy={busy} /> :
              inv.interfaces.length === 0 ? <EmptyRow testId="text-interfaces-empty" text="The OS reported zero configured interfaces." /> : (
                <ul className="jlni-ifaces" data-testid="list-interfaces">
                  {inv.interfaces.map((i) => (
                    <li key={i.name} data-testid={`row-interface-${i.name}`}>
                      <div className="jlni-ifname"><strong>{i.name}</strong><code>{i.mac ?? "no MAC"}</code></div>
                      <div className="jlni-addrs">
                        {i.addresses.length === 0 ? <span className="jlni-muted">No addresses assigned</span> : i.addresses.map((a, k) => (
                          <span key={k} className={a.internal ? "is-internal" : ""}><em>{a.family === "IPv4" ? "v4" : "v6"}</em><code>{a.cidr ?? `${a.address} / ${a.netmask}`}</code>{a.internal && <small>loopback</small>}</span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "vlans" && (vlanSrc?.state !== "available" ? <SourceGap source={vlanSrc} onRetry={refresh} busy={busy} /> :
              inv.vlans.length === 0 ? <EmptyRow testId="text-vlans-empty" text="Zero VLAN interfaces are configured on this Hub. Tagged subinterfaces appear here once created in the OS." /> : (
                <table className="jlni-table" data-testid="list-vlans">
                  <thead><tr><th>VLAN</th><th>Interface</th><th>Parent</th></tr></thead>
                  <tbody>{inv.vlans.map((v) => (
                    <tr key={v.name} data-testid={`row-vlan-${v.name}`}><td><b className="jlni-vid">{v.vlanId}</b></td><td><code>{v.name}</code></td><td><code>{v.parent ?? "not reported"}</code></td></tr>
                  ))}</tbody>
                </table>
              ))}

            {tab === "routes" && (
              <>
                {v4?.state !== "available" && <SourceGap source={v4} onRetry={refresh} busy={busy} />}
                {v6?.state !== "available" && <SourceGap source={v6} onRetry={refresh} busy={busy} />}
                {(v4?.state === "available" || v6?.state === "available") && (routes.length === 0
                  ? <EmptyRow testId="text-routes-empty" text="The OS reported zero routes in the sources that were read." />
                  : (
                    <div className="jlni-scroll">
                      <table className="jlni-table" data-testid="list-routes">
                        <thead><tr><th>Fam</th><th>Destination</th><th>Gateway</th><th>Interface</th><th>Table / type</th><th>Flags</th></tr></thead>
                        <tbody>{routes.map((r, k) => (
                          <tr key={k} data-testid={`row-route-${k}`}>
                            <td>{r.family === "IPv4" ? "v4" : "v6"}</td><td><code>{r.destination}</code></td><td><code>{r.gateway ?? "direct"}</code></td>
                            <td><code>{r.interface ?? "—"}</code></td><td>{[r.table, r.type].filter(Boolean).join(" / ") || "—"}</td><td><code>{r.flags ?? "—"}</code></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ))}
              </>
            )}
          </div>
          <p className="jlni-foot">Read-only view of configured state. Use it to check segmentation and paths against your SSP diagram.</p>
        </>
      )}
    </section>
  );
}
