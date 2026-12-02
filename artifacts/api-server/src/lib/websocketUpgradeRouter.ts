import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";

type Handler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;
type Route = { matches: (req: IncomingMessage) => boolean; handle: Handler };
type Registry = { routes: Set<Route>; dispatch: Handler; close: () => void };
const registries = new WeakMap<Server, Registry>();
export function webSocketUpgradePath(url: string | undefined): string {
  try { return new URL(url || "", "http://upgrade.local").pathname.replace(/^\/api-server(?=\/|$)/, ""); }
  catch { return ""; }
}
/**
 * Exactly one terminal dispatcher: a path may be claimed once, or rejected once.
 * In particular, voice's fail-closed fallback must not reject meeting upgrades.
 * The independently admitted sovereign relay retains first claim.
 */
export function registerWebSocketUpgrade(server: Server, matches: Route["matches"], handle: Handler): () => void {
  let registry = registries.get(server);
  if (!registry) {
    const routes = new Set<Route>();
    const dispatch: Handler = (req, socket, head) => {
      if ((socket as Duplex & { __sovereignRelayed?: boolean }).__sovereignRelayed) return;
      try {
        for (const route of routes) if (route.matches(req)) { route.handle(req, socket, head); return; }
        socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      } catch { socket.destroy(); }
    };
    const close = () => { server.off("upgrade", dispatch); registries.delete(server); };
    registry = { routes, dispatch, close };
    registries.set(server, registry);
    server.on("upgrade", dispatch); server.once("close", close);
  }
  const current = registry, route = { matches, handle };
  current.routes.add(route);
  return () => {
    current.routes.delete(route);
    if (!current.routes.size) { server.off("close", current.close); current.close(); }
  };
}
