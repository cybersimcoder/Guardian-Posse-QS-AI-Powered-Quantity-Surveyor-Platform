import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { authenticateLocalAccount, getVerifiedLocalOperatorToken, LOCAL_OPERATOR_CHANGED_EVENT } from '@workspace/api-client-react';
import { createLocalCompressionApi } from '@/lib/customer-api';
import { NucleusWorkspaceOperation } from './nucleus-workspace-operation';

export default function LocalCompression() {
  const api = useMemo(() => createLocalCompressionApi(() => getVerifiedLocalOperatorToken('/api')), []);
  const [revision, setRevision] = useState(0);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const changed = () => { setAuthorized(false); setRevision(v => v + 1); };
    const storageChanged = (e: StorageEvent) => { if (e.key === 'platform_token' || e.key === null) changed(); };
    window.addEventListener(LOCAL_OPERATOR_CHANGED_EVENT, changed);
    window.addEventListener('storage', storageChanged);
    return () => { window.removeEventListener(LOCAL_OPERATOR_CHANGED_EVENT, changed); window.removeEventListener('storage', storageChanged); };
  }, []);
  useEffect(() => {
    let open = true;
    void api.getCompression('installed-nucleus').then(() => { if (open) { setAuthorized(true); setError(''); } })
      .catch(err => { if (open) setError(err instanceof Error ? err.message : 'Local compression could not be reached.'); });
    return () => { open = false; };
  }, [api, revision]);
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setError('');
    try {
      await authenticateLocalAccount('/api', { email: String(fields.get('email')), password: String(fields.get('password')) });
      form.reset();
      await api.getCompression('installed-nucleus');
      setAuthorized(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Local sign-in failed.'); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-[#f4f3ef] p-4 text-slate-900 sm:p-8">
    <div className="mx-auto max-w-7xl">
      <a href="?native=1" className="mb-5 inline-block underline">Local operations</a>
      {authorized ? <NucleusWorkspaceOperation key={revision} api={api} slug="installed-nucleus" name="Installed Nucleus" />
        : <form onSubmit={e => void signIn(e)} className="grid max-w-lg gap-4 rounded-xl border bg-white p-5">
          <h1 className="text-2xl font-semibold">Local Nucleus operator sign-in</h1>
          <p className="text-sm">Use an active named account on this Hub. The automatic installation session does not grant file-processing authority. Files do not leave this installation.</p>
          <label className="grid gap-1">Email<input className="rounded border p-2" type="email" name="email" autoComplete="username" required /></label>
          <label className="grid gap-1">Password<input className="rounded border p-2" type="password" name="password" autoComplete="current-password" required /></label>
          <button className="rounded bg-emerald-900 p-2 text-white" disabled={busy}>{busy ? 'Checking…' : 'Sign in to this Hub'}</button>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        </form>}
    </div>
  </main>;
}
