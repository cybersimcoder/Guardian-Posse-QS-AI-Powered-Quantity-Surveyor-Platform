import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Download, Send, RefreshCw, Copy, CheckCircle,
  Users, Monitor, Apple, Terminal, AlertTriangle, Eye, EyeOff,
  ExternalLink, FileText, Loader2,
} from 'lucide-react';

// ── helpers ───────────────────────────────────────────────────────────────────

const API = import.meta.env.PROD ? '/api' : '/api-server/api';

function apiHeaders(key: string) {
  return { 'Content-Type': 'application/json', 'x-admin-key': key };
}

interface Signup {
  id: number;
  name: string;
  email: string;
  os: 'windows' | 'macos' | 'linux' | 'unknown';
  uses_ollama: boolean;
  notes: string | null;
  installer_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

const OS_ICON: Record<string, React.ReactNode> = {
  windows: <Monitor className="w-3.5 h-3.5 text-sky-400" />,
  macos:   <Apple   className="w-3.5 h-3.5 text-purple-400" />,
  linux:   <Terminal className="w-3.5 h-3.5 text-emerald-400" />,
  unknown: <Shield  className="w-3.5 h-3.5 text-white/30" />,
};

const OS_LABEL: Record<string, string> = {
  windows: 'Windows',
  macos:   'macOS',
  linux:   'Linux',
  unknown: '?',
};

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {});
}

function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }); }
  catch { return iso; }
}

// ── Admin login gate ──────────────────────────────────────────────────────────

function LoginGate({ onLogin }: { onLogin: (key: string) => void }) {
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function tryLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API}/lsoa/early-access`, {
        headers: { 'x-admin-key': key.trim() },
      });
      if (res.ok) {
        sessionStorage.setItem('lsoa_admin_key', key.trim());
        onLogin(key.trim());
      } else {
        setErr('Invalid admin key.');
      }
    } catch {
      setErr('Could not reach API.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070a0d] text-white flex items-center justify-center px-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="mb-8 text-center">
          <div className="inline-flex w-14 h-14 rounded-full border border-emerald-500/30 bg-emerald-500/10 items-center justify-center mb-4">
            <Shield className="w-7 h-7 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold">LSOA Admin</h1>
          <p className="text-white/40 text-sm mt-1">Signup management &amp; installer distribution</p>
        </div>
        <form onSubmit={tryLogin} className="space-y-4">
          <div>
            <label className="block text-xs text-white/50 mb-1.5">Admin key</label>
            <div className="relative">
              <input
                type={show ? 'text' : 'password'}
                value={key}
                onChange={e => setKey(e.target.value)}
                placeholder="Enter ADMIN_KEY…"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-sm font-mono text-white placeholder:text-white/25 focus:outline-none focus:ring-1 focus:ring-emerald-500/50 pr-10"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShow(s => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60"
              >
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {err && (
            <p className="text-red-400 text-xs flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> {err}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !key.trim()}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold rounded-lg text-sm transition-colors flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {busy ? 'Verifying…' : 'Open Admin Panel'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main admin panel ──────────────────────────────────────────────────────────

export default function Admin() {
  const [adminKey, setAdminKey] = useState<string>(() => sessionStorage.getItem('lsoa_admin_key') ?? '');
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);
  // installer_sent_at now comes from the server — no longer localStorage
  const [localSent, setLocalSent] = useState<Set<string>>(new Set()); // tracks sends made this session before re-fetch
  const [osFilter, setOsFilter] = useState<'all' | 'windows' | 'macos' | 'linux'>('all');

  const baseUrl = window.location.origin;
  const shUrl   = `${baseUrl}${API}/lsoa/install.sh`;
  const ps1Url  = `${baseUrl}${API}/lsoa/install.ps1`;

  const load = useCallback(async (key: string) => {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`${API}/lsoa/early-access`, { headers: apiHeaders(key) });
      if (!res.ok) { setErr('Auth failed — check admin key.'); setAdminKey(''); sessionStorage.removeItem('lsoa_admin_key'); return; }
      const data = await res.json();
      setSignups((data.signups ?? []) as Signup[]);
    } catch {
      setErr('Failed to load signups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminKey) load(adminKey);
  }, [adminKey, load]);

  function markLocalSent(email: string) {
    setLocalSent(prev => new Set([...prev, email]));
  }

  async function sendInstaller(email: string) {
    setSendingEmail(email);
    try {
      const res = await fetch(
        `${API}/lsoa/early-access/${encodeURIComponent(email)}/send-installer`,
        { method: 'POST', headers: apiHeaders(adminKey) },
      );
      if (res.ok) {
        const { sent } = await res.json();
        markLocalSent(email);
        if (!sent) alert(`API returned ok but email may not have sent — check GMAIL_EMAIL secret is configured.`);
        // Reload to pick up server-side installer_sent_at
        await load(adminKey);
      } else {
        alert(`Failed: ${res.status} ${res.statusText}`);
      }
    } catch (e) {
      alert(`Error: ${(e as Error).message}`);
    } finally {
      setSendingEmail(null);
    }
  }

  function handleCopy(email: string) {
    copyToClipboard(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 1500);
  }

  if (!adminKey) return <LoginGate onLogin={k => { setAdminKey(k); sessionStorage.setItem('lsoa_admin_key', k); }} />;

  const filtered = osFilter === 'all' ? signups : signups.filter(s => s.os === osFilter);
  const total     = signups.length;
  const byOs = { windows: 0, macos: 0, linux: 0, unknown: 0 } as Record<string, number>;
  signups.forEach(s => { byOs[s.os] = (byOs[s.os] ?? 0) + 1; });
  const sentCount = signups.filter(s => s.installer_sent_at || localSent.has(s.email)).length;

  return (
    <div className="min-h-screen bg-[#070a0d] text-white">
      {/* ── Header ── */}
      <div className="border-b border-white/8 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center">
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-bold text-sm">LSOA Admin</h1>
            <p className="text-[10px] text-white/40 font-mono">Early Access Management</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a href="/lsoa-desktop-agent/" className="text-xs text-white/40 hover:text-white/60 flex items-center gap-1 transition-colors">
            <ExternalLink className="w-3 h-3" /> Product page
          </a>
          <button
            onClick={() => load(adminKey)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/10 rounded-lg text-white/50 hover:text-white hover:border-white/20 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => { setAdminKey(''); sessionStorage.removeItem('lsoa_admin_key'); }}
            className="text-xs text-white/30 hover:text-white/60 transition-colors px-2"
          >
            Log out
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">

        {/* ── Stats row ── */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Total signups', value: total, color: 'text-white' },
            { label: 'Windows', value: byOs.windows, color: 'text-sky-400', os: 'windows' },
            { label: 'macOS', value: byOs.macos, color: 'text-purple-400', os: 'macos' },
            { label: 'Linux', value: byOs.linux, color: 'text-emerald-400', os: 'linux' },
            { label: 'Installer sent', value: sentCount, color: 'text-amber-400' },
          ].map(stat => (
            <div
              key={stat.label}
              onClick={() => stat.os ? setOsFilter(f => f === stat.os ? 'all' : stat.os as typeof osFilter) : setOsFilter('all')}
              className={`bg-white/3 border rounded-xl p-4 text-center cursor-pointer transition-all hover:bg-white/5 ${
                osFilter === (stat.os ?? 'none') ? 'border-emerald-500/40 bg-emerald-500/8' : 'border-white/8'
              }`}
            >
              <div className={`text-2xl font-bold font-mono ${stat.color} mb-1`}>{stat.value}</div>
              <div className="text-[10px] text-white/40 uppercase tracking-wider font-mono">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* ── Installer Downloads ── */}
        <div className="border border-white/10 bg-white/3 rounded-xl p-6">
          <p className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4">Installer Scripts</p>
          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            {/* Bash */}
            <div className="border border-white/10 bg-black/20 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-semibold">install.sh</span>
                <span className="text-[10px] font-mono text-white/30">macOS · Linux</span>
              </div>
              <p className="text-xs text-white/40 mb-3 font-mono">curl -fsSL {shUrl} | bash</p>
              <div className="flex gap-2">
                <a
                  href={shUrl}
                  download="install.sh"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 rounded-lg hover:bg-emerald-500/25 transition-all"
                >
                  <Download className="w-3 h-3" /> Download
                </a>
                <button
                  onClick={() => copyToClipboard(`curl -fsSL ${shUrl} | bash`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/10 text-white/50 rounded-lg hover:text-white hover:border-white/20 transition-all"
                >
                  <Copy className="w-3 h-3" /> Copy curl
                </button>
              </div>
            </div>
            {/* PowerShell */}
            <div className="border border-white/10 bg-black/20 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Monitor className="w-4 h-4 text-sky-400" />
                <span className="text-sm font-semibold">lsoa-install.ps1</span>
                <span className="text-[10px] font-mono text-white/30">Windows</span>
              </div>
              <p className="text-xs text-white/40 mb-3 font-mono">Invoke-WebRequest + run</p>
              <div className="flex gap-2">
                <a
                  href={ps1Url}
                  download="lsoa-install.ps1"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-sky-500/15 border border-sky-500/30 text-sky-400 rounded-lg hover:bg-sky-500/25 transition-all"
                >
                  <Download className="w-3 h-3" /> Download
                </a>
                <button
                  onClick={() => copyToClipboard(`Invoke-WebRequest -Uri "${ps1Url}" -OutFile lsoa-install.ps1; .\\lsoa-install.ps1`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/10 text-white/50 rounded-lg hover:text-white hover:border-white/20 transition-all"
                >
                  <Copy className="w-3 h-3" /> Copy PS1
                </button>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-white/30 font-mono">
            Both scripts detect OS/arch, create ~/.lsoa/ directory structure, write default config, optionally register with Hub (LSOA_KEY env var), and update shell profile.
          </p>
        </div>

        {/* ── Signups table ── */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-xs font-mono text-white/40 uppercase tracking-widest">Early Access Signups</p>
              <p className="text-sm text-white/60 mt-0.5">{filtered.length} of {total} shown</p>
            </div>
            <div className="flex gap-1.5">
              {(['all', 'windows', 'macos', 'linux'] as const).map(o => (
                <button
                  key={o}
                  onClick={() => setOsFilter(o)}
                  className={`px-2.5 py-1 text-xs rounded-lg border transition-all capitalize ${
                    osFilter === o
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : 'border-white/10 text-white/40 hover:text-white/60'
                  }`}
                >
                  {o === 'all' ? `All (${total})` : `${o === 'macos' ? 'macOS' : o.charAt(0).toUpperCase() + o.slice(1)} (${byOs[o] ?? 0})`}
                </button>
              ))}
            </div>
          </div>

          {err && (
            <div className="flex items-center gap-2 text-red-400 text-sm border border-red-500/20 bg-red-500/8 rounded-lg px-4 py-3 mb-4">
              <AlertTriangle className="w-4 h-4" /> {err}
            </div>
          )}

          {loading ? (
            <div className="text-center py-16 text-white/30">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
              <p className="text-sm">Loading signups…</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 border border-white/8 rounded-xl">
              <Users className="w-8 h-8 text-white/20 mx-auto mb-3" />
              <p className="text-white/40 text-sm">No signups yet</p>
            </div>
          ) : (
            <div className="border border-white/8 rounded-xl overflow-hidden">
              {/* Table header */}
              <div className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
                <span>OS</span>
                <span>Name / Email</span>
                <span>Signed up</span>
                <span>Status</span>
                <span>Actions</span>
              </div>

              <AnimatePresence>
                {filtered.map((s, i) => {
                  const sent = Boolean(s.installer_sent_at) || localSent.has(s.email);
                  const sending = sendingEmail === s.email;
                  return (
                    <motion.div
                      key={s.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.03 }}
                      className={`grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 px-4 py-3.5 items-center border-b border-white/5 last:border-0 hover:bg-white/2 transition-colors ${
                        sent ? 'opacity-60' : ''
                      }`}
                    >
                      {/* OS icon */}
                      <div title={OS_LABEL[s.os] ?? s.os}>
                        {OS_ICON[s.os] ?? OS_ICON.unknown}
                      </div>

                      {/* Name / email */}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{s.name}</p>
                        <p className="text-xs text-white/40 font-mono truncate">{s.email}</p>
                        {s.notes && (
                          <p className="text-[11px] text-amber-400/70 mt-0.5 truncate">{s.notes}</p>
                        )}
                      </div>

                      {/* Date */}
                      <div className="text-right">
                        <p className="text-xs text-white/40 font-mono whitespace-nowrap">{fmt(s.created_at)}</p>
                        <p className="text-[10px] text-white/20 font-mono">{OS_LABEL[s.os]}</p>
                      </div>

                      {/* Status */}
                      <div className="text-right">
                        {sent ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-2 py-0.5">
                            <CheckCircle className="w-2.5 h-2.5" /> SENT
                          </span>
                        ) : (
                          <span className="inline-flex text-[10px] font-mono text-white/25 border border-white/10 rounded px-2 py-0.5">
                            PENDING
                          </span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5">
                        {/* Copy email */}
                        <button
                          onClick={() => handleCopy(s.email)}
                          title="Copy email"
                          className="p-1.5 rounded-lg border border-white/10 text-white/30 hover:text-white hover:border-white/20 transition-all"
                        >
                          {copiedEmail === s.email
                            ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                            : <Copy className="w-3.5 h-3.5" />}
                        </button>

                        {/* Send installer email */}
                        <button
                          onClick={() => sendInstaller(s.email)}
                          disabled={sending}
                          title={sent ? 'Re-send installer email' : 'Send installer email to this person'}
                          className={`flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-all disabled:opacity-50 ${
                            sent
                              ? 'border-white/10 text-white/30 hover:text-white hover:border-white/20'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                          }`}
                        >
                          {sending
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Send className="w-3 h-3" />}
                          {sending ? '…' : sent ? 'Resend' : 'Send'}
                        </button>

                        {/* Script download link for this user's OS */}
                        <a
                          href={s.os === 'windows' ? ps1Url : shUrl}
                          download
                          title={`Download ${s.os === 'windows' ? 'PS1' : 'bash'} script`}
                          className="p-1.5 rounded-lg border border-white/10 text-white/30 hover:text-white hover:border-white/20 transition-all"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <p className="text-center text-[10px] font-mono text-white/20 pb-4">
          LSOA Admin · Guardian Posse, LLC · Russellville, AR 72802
        </p>
      </div>
    </div>
  );
}
