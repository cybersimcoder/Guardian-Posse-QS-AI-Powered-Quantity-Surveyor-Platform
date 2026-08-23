import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Eye, Info, CheckCircle, AlertTriangle, XCircle, Copy, Check } from "lucide-react";

interface Header {
  name: string;
  weight: number;
  required: boolean;
  check: (v: string | undefined) => { ok: boolean; warn?: string };
  recommend: string;
  why: string;
}

const HEADERS: Header[] = [
  {
    name: "Strict-Transport-Security",
    weight: 20, required: true,
    check: v => {
      if (!v) return { ok: false };
      const hasMaxAge = /max-age=(\d+)/i.exec(v);
      if (!hasMaxAge) return { ok: false, warn: "max-age directive missing" };
      if (parseInt(hasMaxAge[1]) < 15552000) return { ok: true, warn: `max-age ${hasMaxAge[1]}s < 180 days (recommended: 31536000)` };
      return { ok: true };
    },
    recommend: "Strict-Transport-Security: max-age=31536000; includeSubDomains; preload",
    why: "Forces HTTPS for all connections. Without HSTS, browsers accept HTTP on first visit (TOFU attack window). preload registers domain in browser HSTS preload lists.",
  },
  {
    name: "Content-Security-Policy",
    weight: 25, required: true,
    check: v => {
      if (!v) return { ok: false };
      if (v.includes("unsafe-inline") && !v.includes("nonce-")) return { ok: true, warn: "unsafe-inline present without nonce — reduces XSS protection" };
      if (v.includes("unsafe-eval")) return { ok: true, warn: "unsafe-eval present — allows arbitrary JS execution" };
      if (v.includes("*") && !v.includes("data:")) return { ok: true, warn: "Wildcard source (*) detected — overly permissive" };
      return { ok: true };
    },
    recommend: "Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{random}'; style-src 'self' 'nonce-{random}'; img-src 'self' data: https:; frame-ancestors 'none';",
    why: "Primary defense against XSS. Restricts which resources the browser can load. Without CSP, any XSS vulnerability gives attackers full page control.",
  },
  {
    name: "X-Frame-Options",
    weight: 10, required: false,
    check: v => {
      if (!v) return { ok: false };
      const u = v.trim().toUpperCase();
      if (u !== "DENY" && u !== "SAMEORIGIN" && !u.startsWith("ALLOW-FROM")) return { ok: true, warn: `Unknown value: ${v}` };
      return { ok: true };
    },
    recommend: "X-Frame-Options: DENY",
    why: "Prevents clickjacking by disallowing the page from being embedded in an iframe. Superseded by CSP frame-ancestors but widely supported as a fallback.",
  },
  {
    name: "X-Content-Type-Options",
    weight: 10, required: false,
    check: v => {
      if (!v) return { ok: false };
      if (v.trim().toLowerCase() !== "nosniff") return { ok: true, warn: `Expected 'nosniff', got '${v}'` };
      return { ok: true };
    },
    recommend: "X-Content-Type-Options: nosniff",
    why: "Prevents MIME-type sniffing. Without this, browsers may interpret a .txt file as executable JavaScript, enabling drive-by download and content injection attacks.",
  },
  {
    name: "Referrer-Policy",
    weight: 10, required: false,
    check: v => {
      if (!v) return { ok: false };
      const safe = ["no-referrer", "strict-origin", "strict-origin-when-cross-origin", "same-origin", "origin", "no-referrer-when-downgrade"];
      const unsafe = ["unsafe-url", "origin-when-cross-origin"];
      if (unsafe.some(u => v.toLowerCase().includes(u))) return { ok: true, warn: `'${v}' leaks full URL to cross-origin requests` };
      if (!safe.some(s => v.toLowerCase().includes(s))) return { ok: true, warn: "Unrecognized value" };
      return { ok: true };
    },
    recommend: "Referrer-Policy: strict-origin-when-cross-origin",
    why: "Controls how much referrer information is sent with requests. unsafe-url leaks full URLs including query strings (e.g., auth tokens, user IDs) to third-party analytics.",
  },
  {
    name: "Permissions-Policy",
    weight: 10, required: false,
    check: v => v ? { ok: true } : { ok: false },
    recommend: "Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(self), interest-cohort=()",
    why: "Controls which browser APIs pages can use. Prevents third-party scripts from enabling camera, microphone, or geolocation without explicit permission. Disables FLoC tracking.",
  },
  {
    name: "Cross-Origin-Opener-Policy",
    weight: 5, required: false,
    check: v => {
      if (!v) return { ok: false };
      if (!["same-origin", "same-origin-allow-popups", "unsafe-none"].includes(v.trim().toLowerCase())) return { ok: true, warn: "Unrecognized value" };
      if (v.trim().toLowerCase() === "unsafe-none") return { ok: true, warn: "'unsafe-none' provides no protection" };
      return { ok: true };
    },
    recommend: "Cross-Origin-Opener-Policy: same-origin",
    why: "Enables cross-origin isolation, which is required for SharedArrayBuffer and high-resolution timers. Prevents Spectre-style side-channel attacks by isolating the browsing context.",
  },
  {
    name: "Cross-Origin-Resource-Policy",
    weight: 5, required: false,
    check: v => {
      if (!v) return { ok: false };
      if (!["same-site", "same-origin", "cross-origin"].includes(v.trim().toLowerCase())) return { ok: true, warn: "Unrecognized value" };
      if (v.trim().toLowerCase() === "cross-origin") return { ok: true, warn: "'cross-origin' allows any origin to read resources — typically overly permissive" };
      return { ok: true };
    },
    recommend: "Cross-Origin-Resource-Policy: same-origin",
    why: "Prevents cross-origin reads of sensitive resources (images, fonts, scripts). Mitigates CORP-based data exfiltration attacks.",
  },
  {
    name: "X-XSS-Protection",
    weight: 5, required: false,
    check: v => {
      if (!v) return { ok: false };
      if (v.trim() === "0") return { ok: true, warn: "Set to '0' (explicitly disabled) — correct for modern browsers since the XSS auditor was removed" };
      if (v.trim().startsWith("1")) return { ok: true, warn: "XSS Auditor deprecated in Chrome 78+ — use CSP instead; setting to '0' recommended" };
      return { ok: true };
    },
    recommend: "X-XSS-Protection: 0  (disable — legacy, use CSP instead)",
    why: "The browser XSS Auditor was removed from Chrome (v78+) and never implemented in Firefox. Setting to 0 explicitly disables it; CSP is the modern replacement.",
  },
];

const PLACEHOLDER = `HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Strict-Transport-Security: max-age=31536000; includeSubDomains
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-abc123'
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=()`;

export default function HTTPSecurityHeaders() {
  const [raw, setRaw] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const lines = raw.split(/\r?\n/).filter(l => l.includes(":") && !l.startsWith("HTTP/"));
    const map: Record<string, string> = {};
    for (const line of lines) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const val = line.slice(idx + 1).trim();
      map[key] = val;
    }
    return map;
  }, [raw]);

  const results = useMemo(() => HEADERS.map(h => {
    const v = parsed[h.name.toLowerCase()];
    const { ok, warn } = h.check(v);
    return { ...h, value: v, ok, warn };
  }), [parsed]);

  const score = useMemo(() => {
    if (!raw.trim()) return null;
    let total = 0; let earned = 0;
    results.forEach(r => { total += r.weight; if (r.ok) earned += r.weight; });
    return { pct: Math.round((earned / total) * 100), earned, total };
  }, [results, raw]);

  const grade = score
    ? score.pct >= 90 ? { g: "A+", color: "text-green-400", bg: "bg-green-400" }
    : score.pct >= 80 ? { g: "A",  color: "text-green-400", bg: "bg-green-400" }
    : score.pct >= 70 ? { g: "B",  color: "text-primary",   bg: "bg-primary" }
    : score.pct >= 60 ? { g: "C",  color: "text-yellow-400", bg: "bg-yellow-400" }
    : score.pct >= 40 ? { g: "D",  color: "text-orange-400", bg: "bg-orange-400" }
    : { g: "F", color: "text-red-400", bg: "bg-red-400" }
    : null;

  const copy = (str: string, key: string) => { navigator.clipboard.writeText(str); setCopied(key); setTimeout(() => setCopied(null), 2000); };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="HTTP Security Headers Analyzer — OWASP Score & Missing Headers | Kojie Tools"
        description="Paste HTTP response headers and get an OWASP security score, detect missing headers (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy), and get recommended values. Free, client-side."
        keywords="http security headers checker, owasp security headers, csp checker, hsts checker, http headers analyzer, security headers grade, x-frame-options checker, content security policy"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Eye className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">HTTP Security Headers Analyzer</h1>
              <p className="text-sm text-muted-foreground">OWASP score · Missing header detection · CSP analysis · Recommended values</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span className="flex-1">
              Paste raw HTTP response headers from browser DevTools → Network tab → response headers. Or grab them with curl:
              <button
                onClick={() => { navigator.clipboard.writeText('curl -I https://yoursite.com').catch(() => {}); }}
                className="inline-flex items-center gap-1 ml-2 px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/30 rounded text-emerald-400 font-mono hover:bg-emerald-900/60 transition-colors"
                title="Copy curl command"
              >
                <code>curl -I https://yoursite.com</code>
                <Copy className="w-2.5 h-2.5 opacity-60" />
              </button>
              Scored against OWASP Security Headers Project and NIST 800-53 SI-10/SC-8. All analysis is client-side.
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Paste HTTP response headers</label>
            <button onClick={() => setRaw(PLACEHOLDER)} className="text-xs text-emerald-400 hover:text-emerald-300 font-mono transition-colors">Load example</button>
          </div>
          <textarea value={raw} onChange={e => setRaw(e.target.value)} rows={8} placeholder={PLACEHOLDER}
            className="w-full bg-card border border-border rounded-xl px-3 py-3 text-xs font-mono text-foreground focus:border-emerald-500 focus:outline-none resize-none" />
        </div>

        {score && grade && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2 bg-card border border-border rounded-xl p-4">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">OWASP Security Grade</p>
              <div className="flex items-baseline gap-3">
                <span className={`text-5xl font-mono font-black ${grade.color}`}>{grade.g}</span>
                <div>
                  <p className={`text-lg font-mono ${grade.color}`}>{score.pct}%</p>
                  <p className="text-xs text-muted-foreground">{score.earned}/{score.total} points</p>
                </div>
              </div>
              <div className="mt-2 h-2 bg-border rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${grade.bg}`} style={{ width: `${score.pct}%` }} />
              </div>
            </div>
            {[
              { label: "Present", val: results.filter(r => r.value !== undefined && r.ok).length, color: "text-green-400" },
              { label: "Warnings", val: results.filter(r => r.ok && r.warn).length, color: "text-yellow-400" },
              { label: "Missing / Failing", val: results.filter(r => !r.ok).length, color: "text-red-400" },
            ].map(k => (
              <div key={k.label} className="bg-card border border-border rounded-xl p-4">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                <p className={`text-3xl font-mono font-bold ${k.color}`}>{k.val}</p>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {results.map(r => (
            <div key={r.name} className={`bg-card border rounded-xl overflow-hidden ${r.ok && !r.warn ? "border-green-500/20" : r.ok && r.warn ? "border-yellow-500/20" : !raw.trim() ? "border-border" : "border-red-500/20"}`}>
              <div className="px-4 py-3 flex items-start gap-3">
                <div className="shrink-0 mt-0.5">
                  {!raw.trim() ? <div className="w-4 h-4 rounded-full bg-muted" /> :
                   r.ok && !r.warn ? <CheckCircle className="w-4 h-4 text-green-400" /> :
                   r.ok && r.warn ? <AlertTriangle className="w-4 h-4 text-yellow-400" /> :
                   <XCircle className="w-4 h-4 text-red-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-mono font-semibold text-foreground">{r.name}</p>
                    {r.required && <span className="text-[13px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono">critical</span>}
                    <span className="text-[13px] text-muted-foreground">{r.weight} pts</span>
                  </div>
                  {r.value ? (
                    <p className="text-xs font-mono text-foreground/60 mt-0.5 break-all">{r.value}</p>
                  ) : raw.trim() ? (
                    <p className="text-xs text-red-400 mt-0.5">Not present in headers</p>
                  ) : null}
                  {r.warn && <p className="text-xs text-yellow-400 mt-0.5">⚠ {r.warn}</p>}
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{r.why}</p>
                  {(!r.ok || r.warn) && (
                    <div className="mt-2 flex items-center gap-2 bg-black/20 rounded-lg px-2 py-1.5">
                      <code className="text-[13px] font-mono text-emerald-300/80 flex-1 break-all">{r.recommend}</code>
                      <button onClick={() => copy(r.recommend, r.name)} className="text-muted-foreground hover:text-foreground shrink-0">
                        {copied === r.name ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
