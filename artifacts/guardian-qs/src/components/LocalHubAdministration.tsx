import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { canSeeCommandMenu } from "@/lib/command-menu-access";

type LocalAccount = { id: string; name: string; email: string; role: string; active: boolean };

/** Local platform accounts only: never queries the hosted leads/session dashboard. */
export function LocalHubAdministration() {
  const auth = useAuth();
  const allowed = canSeeCommandMenu(auth, true);
  const users = useQuery<LocalAccount[]>({
    queryKey: ["local-hub-administration", auth.userId],
    enabled: allowed, staleTime: 0, refetchOnWindowFocus: true, retry: false,
    queryFn: async () => {
      const token = await auth.getApiToken?.();
      if (!token) throw new Error("Local administrator session is unavailable. Reopen the enrolled native owner launcher.");
      const response = await fetch(`${getApiBase()}/api/platform/users`, {
        credentials: "omit", headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error(`Local account readback was refused (${response.status}). Reverify your local owner access.`);
      const data = await response.json();
      if (!Array.isArray(data?.users) || !data.users.every((u: LocalAccount) =>
        typeof u?.id === "string" && typeof u.name === "string" && typeof u.email === "string" &&
        typeof u.role === "string" && typeof u.active === "boolean"))
        throw new Error("The local Hub returned an invalid account list.");
      return data.users;
    },
  });
  if (!allowed) return <main className="p-8" role="alert">
    <h1 className="text-2xl font-semibold">Local administrator access required</h1>
    <p>Open the enrolled native Mac owner launcher to restore administrator access.
      Ordinary installation-operator access does not grant administration.</p>
    <Link href="/local-account" className="underline">Check local account</Link>
    <button className="ml-4 underline" onClick={() => void auth.localHub?.refresh()}>Recheck owner session</button>
  </main>;
  return <main className="mx-auto max-w-5xl space-y-6 p-8">
    <h1 className="text-3xl font-semibold">Local Hub administration</h1>
    <p>Administrator: {auth.localHub?.user?.email}. Rights apply to this installation,
      not cloud recruiting records. Each privileged operation retains its server-side authorization.</p>
    <nav aria-label="Local administration" className="flex flex-wrap gap-5 underline">
      <Link href="/local-account">Local account</Link>
      <Link href="/pi-telemetry">Pi fleet</Link>
      <Link href="/hub-governance">Local Governor</Link>
      <Link href="/full-hub-install">Installation and recovery</Link>
    </nav>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Installation accounts</h2>
      <button className="rounded border px-3 py-2" onClick={() => void users.refetch()} disabled={users.isFetching}>
        Refresh local accounts
      </button>
      {users.isLoading && <p role="status">Reading local accounts…</p>}
      {users.isError && <p role="alert">{users.error.message}</p>}
      {!users.isError && users.data && <div className="overflow-x-auto">
        <table className="w-full text-left"><thead><tr>
          <th>Name</th><th>Email</th><th>Role</th><th>Status</th>
        </tr></thead><tbody>{users.data.map(user => <tr key={user.id}>
          <td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td>{user.active ? "Active" : "Inactive"}</td>
        </tr>)}</tbody></table>
        {!users.data.length && <p>No local accounts were returned. No replacement accounts have been created.</p>}
      </div>}
    </section>
    <p>Existing accounts, keys, records and Pi enrollment remain unchanged.
      This view does not silently promote accounts or infer cloud ownership from email.</p>
  </main>;
}
