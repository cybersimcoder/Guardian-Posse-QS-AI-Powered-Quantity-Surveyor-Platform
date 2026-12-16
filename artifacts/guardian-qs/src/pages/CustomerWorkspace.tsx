import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { ClerkProvider, SignIn, useAuth, useClerk, useUser } from "@clerk/react";
import { Link, Route, Router, Switch } from "wouter";
import HostedEmailAccount from "./HostedEmailAccount";

type Project = { id: string; name: string; address: string | null; clientName: string | null; createdAt: string };
type Snapshot = { subject: string; projects: Project[]; selected: Project | null; error: string; busy: boolean };
const empty = (subject = ""): Snapshot => ({ subject, projects: [], selected: null, error: "", busy: false });
function validProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return typeof p.id === "string" && /^[a-f0-9-]{36}$/.test(p.id) &&
    typeof p.name === "string" && p.name.length > 0 && p.name.length <= 160 &&
    typeof p.createdAt === "string" && Number.isFinite(Date.parse(p.createdAt)) &&
    ["address", "clientName"].every(key => p[key] === null || typeof p[key] === "string");
}
const message = (status: number) => status === 403
  ? "Workspace access is not provisioned or the required subscription is unavailable. Contact support."
  : status === 401 ? "Your session is unavailable. Sign out and sign in again."
    : "The workspace service is unavailable. No successful save has been confirmed.";

class CustomerErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <main className="min-h-dvh w-full p-6" role="alert">
      <h1>Hosted workspace is unavailable</h1>
      <p>No local account fallback or application permission has been granted.</p>
    </main> : this.props.children;
  }
}

export function CustomerProjectWorkspace() {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const [state, setState] = useState<Snapshot>(() => empty());
  const [name, setName] = useState("");
  const generation = useRef(0);
  const subject = user?.id ?? "";

  async function request(path: string, method = "GET", body?: object) {
    const started = generation.current;
    let token;
    try { token = await getToken(); } catch { throw new Error(message(503)); }
    if (!token) throw new Error(message(401));
    if (started !== generation.current) throw new Error(message(401));
    let response;
    try {
      response = await fetch(`/api/customer/${path}`, {
        method, credentials: "omit", cache: "no-store",
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw new Error(message(503)); }
    if (!response.ok) throw new Error(message(response.status));
    try { return await response.json(); } catch { throw new Error(message(503)); }
  }
  async function load(current: number) {
    setState({ ...empty(subject), busy: true });
    try {
      await request("session", "POST");
      const data = await request("projects");
      if (!Array.isArray(data?.projects) || data.projects.length > 100 ||
          !data.projects.every(validProject)) throw new Error(message(503));
      if (current === generation.current) setState({ ...empty(subject), projects: data.projects });
    } catch (error) {
      if (current === generation.current) setState({ ...empty(subject),
        error: error instanceof Error ? error.message : message(503) });
    }
  }
  useEffect(() => {
    const current = ++generation.current;
    setName("");
    if (isLoaded && subject) void load(current);
    else setState(empty());
    return () => { generation.current++; };
    // Identity changes invalidate every in-flight result; no localStorage token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, subject]);

  if (!isLoaded) return <p role="status">Checking hosted sign-in…</p>;
  if (!user) return <p>Sign in to open your workspace.</p>;
  if (state.subject !== subject) return <p role="status">Loading your workspace…</p>;

  async function create() {
    const current = generation.current;
    setState(previous => ({ ...previous, busy: true, error: "" }));
    try {
      const data = await request("projects", "POST", { name: name.trim() });
      if (!validProject(data?.project)) throw new Error(message(503));
      if (current !== generation.current) return;
      setName("");
      setState(previous => ({ ...previous, busy: false, selected: data.project,
        projects: [data.project, ...previous.projects].slice(0, 100) }));
    } catch (error) {
      if (current === generation.current) setState(previous => ({ ...previous, busy: false,
        error: error instanceof Error ? error.message : message(503) }));
    }
  }
  async function open(id: string) {
    const current = generation.current;
    setState(previous => ({ ...previous, selected: null, busy: true, error: "" }));
    try {
      const data = await request(`projects/${encodeURIComponent(id)}`);
      if (!validProject(data?.project)) throw new Error(message(503));
      if (current === generation.current) setState(previous =>
        ({ ...previous, busy: false, selected: data.project }));
    } catch (error) {
      if (current === generation.current) setState(previous => ({ ...previous, busy: false,
        error: error instanceof Error ? error.message : message(503) }));
    }
  }
  return <section className="space-y-4" aria-label="Customer projects">
    <h1 className="text-2xl font-semibold">Your project workspace</h1>
    <p>This release supports project metadata only. AI, uploads, billing checkout,
      governance execution and native tools are unavailable.</p>
    {state.error && <p role="alert">{state.error}</p>}
    {state.busy && <p role="status">Waiting for the workspace service…</p>}
    <button type="button" disabled={state.busy} onClick={() => void load(++generation.current)}>Reload projects</button>
    <form onSubmit={event => { event.preventDefault(); if (!state.busy && name.trim()) void create(); }}>
      <label htmlFor="customer-project-name">Project name</label>
      <input id="customer-project-name" value={name} maxLength={160} required
        onChange={event => setName(event.target.value)} className="block w-full max-w-xl rounded border p-2" />
      <button type="submit" disabled={state.busy || !name.trim()}>Create project</button>
    </form>
    <p>Showing up to 100 most recent projects. Legacy Hub records are not automatically transferred.</p>
    <ul>{state.projects.map(project => <li key={project.id}>
      <button type="button" disabled={state.busy} onClick={() => void open(project.id)}>{project.name}</button>
    </li>)}</ul>
    {state.selected && <article aria-label="Selected project">
      <h2>{state.selected.name}</h2><p>Created: {state.selected.createdAt}</p>
      {state.selected.address && <p>{state.selected.address}</p>}
      {state.selected.clientName && <p>{state.selected.clientName}</p>}
    </article>}
  </section>;
}

function CustomerNavigation() {
  const { signOut } = useClerk();
  const { user, isLoaded } = useUser();
  return <nav className="flex flex-wrap gap-4 border-b p-4" aria-label="Customer navigation">
    <Link href="/">Home</Link><Link href="/workspace">Projects</Link>
    <Link href="/account/email">Email settings</Link>
    {isLoaded && user ? <button onClick={() => void signOut({ redirectUrl: "/" })}>Sign out</button>
      : <Link href="/sign-in">Sign in</Link>}
  </nav>;
}

export default function CustomerReleaseApp({ publishableKey, origin }: { publishableKey: string; origin: string }) {
  // Reject an alias/preview origin instead of presenting production auth there.
  if (window.location.origin !== origin) return <main className="p-6" role="alert">
    <h1>Production site origin is not configured for this address</h1>
  </main>;
  return <CustomerErrorBoundary><Router>
    <ClerkProvider publishableKey={publishableKey} signInUrl="/sign-in" signUpUrl="/sign-in">
      <div className="min-h-dvh w-full min-w-0"><CustomerNavigation />
        <main className="mx-auto w-full max-w-6xl p-4 sm:p-6">
          <Switch>
            <Route path="/"><h1 className="text-2xl">Guardian Posse customer workspace</h1>
              <p>Secure project metadata workspace. Additional platform services are not enabled.</p>
              <Link href="/workspace">Open your projects</Link></Route>
            <Route path="/workspace" component={CustomerProjectWorkspace} />
            <Route path="/account/email" component={HostedEmailAccount} />
            <Route path="/sign-in"><SignIn routing="hash" forceRedirectUrl="/workspace" /></Route>
            <Route><h1>Not available in this customer release</h1><Link href="/">Return home</Link></Route>
          </Switch>
        </main>
      </div>
    </ClerkProvider>
  </Router></CustomerErrorBoundary>;
}
