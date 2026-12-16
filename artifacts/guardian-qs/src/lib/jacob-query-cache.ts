import type { QueryClient } from "@tanstack/react-query";

const clients = new Set<WeakRef<QueryClient>>();
const registered = new WeakSet<QueryClient>();
const owners = new WeakMap<QueryClient, string>();

/** Cache partitioning, never authentication or an ownership grant. */
export function admitJacobQueryClient(client: QueryClient, identityKey: string) {
  if (!registered.has(client)) {
    registered.add(client);
    clients.add(new WeakRef(client));
  }
  if (owners.get(client) !== identityKey) {
    void client.cancelQueries();
    client.clear();
    owners.set(client, identityKey);
  }
}

export function clearJacobModuleCaches() {
  for (const reference of clients) {
    const client = reference.deref();
    if (!client) { clients.delete(reference); continue; }
    void client.cancelQueries();
    client.clear();
    owners.delete(client);
  }
}
